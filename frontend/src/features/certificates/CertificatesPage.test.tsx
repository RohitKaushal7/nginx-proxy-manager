import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import type { Certificate, User } from "src/api/backend";
import { pick } from "src/components/ui/select.testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CertificatesPage from "./CertificatesPage";
import { makeKey, makePem } from "./lib/pem.testing";

const api = vi.hoisted(() => ({
	getUser: vi.fn(),
	getCertificates: vi.fn(),
	getCertificateDNSProviders: vi.fn(),
	createCertificate: vi.fn(),
	uploadCertificate: vi.fn(),
	validateCertificate: vi.fn(),
	deleteCertificate: vi.fn(),
	downloadCertificate: vi.fn(),
	renewCertificate: vi.fn(),
	testHttpCertificate: vi.fn(),
}));

vi.mock("src/api/backend", async (original) => ({ ...(await original<object>()), ...api }));

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const certificate = (data: object) =>
	({
		id: 1,
		provider: "letsencrypt",
		niceName: "",
		domainNames: ["a.example.com"],
		expiresOn: inDays(80),
		createdOn: inDays(-10),
		meta: {},
		...data,
	}) as unknown as Certificate;

const used = certificate({
	id: 1,
	proxyHosts: [{ id: 5, domainNames: ["a.example.com"], forwardHost: "app" }],
	streams: [{ id: 6, incomingPort: 8443, forwardingHost: "db" }],
});
const late = certificate({ id: 2, domainNames: ["late.example.com"], expiresOn: inDays(12) });

let router: ReturnType<typeof createMemoryRouter>;
let client: QueryClient;
const show = async (path = "/certificates") => {
	client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	router = createMemoryRouter(
		[
			{ path: "/", element: <h1>Start</h1> },
			{ path: "/certificates/:id?", element: <CertificatesPage /> },
		],
		{ initialEntries: ["/", path], initialIndex: 1 },
	);
	render(
		<QueryClientProvider client={client}>
			<RouterProvider router={router} />
		</QueryClientProvider>,
	);
	await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull(), { timeout: 3000 });
	await waitFor(() => expect(client.isFetching()).toBe(0));
};
const panel = () => within(screen.getByRole("heading", { level: 1 }).closest("section") as HTMLElement);
const button = (name: string | RegExp) => panel().getByRole("button", { name });
const at = () => router.state.location.pathname;
const drop = async (...files: [name: string, text: string][]) => {
	const input = panel().getByTestId("certificate-files");
	await act(async () => {
		fireEvent.change(input, { target: { files: files.map(([name, text]) => new File([text], name)) } });
		await new Promise((resolve) => setTimeout(resolve, 20));
	});
};

describe("CertificatesPage", () => {
	beforeEach(() => {
		api.getUser.mockResolvedValue({ id: 1, roles: ["admin"], permissions: {} } as unknown as User);
		api.getCertificates.mockResolvedValue([used, late]);
		api.getCertificateDNSProviders.mockResolvedValue([{ id: "cf", name: "Cloudflare", credentials: "token = x" }]);
	});

	afterEach(() => {
		cleanup();
		vi.resetAllMocks();
	});

	it("puts what needs a fix first, and says when the others renew", async () => {
		await show();
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("1 of 2 certificates needs a fix");
		const rows = screen.getAllByRole("listitem");
		expect(rows[0]).toHaveTextContent("late.example.com");
		expect(rows[0]).toHaveTextContent("Should have renewed on");
		expect(rows[1]).toHaveTextContent("Renews by itself around");
		expect(rows[1]).toHaveTextContent("Used by 2 hosts");
	});

	it("finds certificates by the hosts that use them", async () => {
		await show();
		fireEvent.change(screen.getByRole("textbox"), { target: { value: "8443" } });
		expect(screen.getAllByRole("listitem")).toHaveLength(1);
		fireEvent.change(screen.getByRole("textbox"), { target: { value: "nothing" } });
		expect(screen.getByText("No certificates match that search.")).toBeVisible();
	});

	it("shows which hosts use it, and doesn't offer to delete it then", async () => {
		await show("/certificates/1");
		expect(panel().getByRole("link", { name: "a.example.com" })).toHaveAttribute("href", "/hosts/proxy/5");
		expect(panel().getByRole("link", { name: /Port 8443/ })).toHaveAttribute("href", "/hosts/stream/6");
		expect(button("Delete")).toBeDisabled();
	});

	it("deletes one after asking", async () => {
		await show("/certificates/2");
		fireEvent.click(button("Delete"));
		expect(api.deleteCertificate).not.toHaveBeenCalled();
		fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }));
		await waitFor(() => expect(at()).toBe("/certificates"));
		expect(api.deleteCertificate).toHaveBeenCalledWith(2);
	});

	it("renews while the panel is closed, and keeps what went wrong", async () => {
		let fail: (error: Error) => void = () => {};
		api.renewCertificate.mockReturnValue(
			new Promise((_, reject) => {
				fail = reject;
			}),
		);
		await show("/certificates/2");
		fireEvent.click(button("Renew"));
		fireEvent.click(button("Back"));
		expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("Renewing…");
		await act(async () => fail(new Error("Port 80 is closed")));
		fireEvent.click(screen.getByRole("link", { name: /^late/ }));
		expect(panel().getByRole("alert")).toHaveTextContent("Port 80 is closed");
	});

	it("only shows the certificates to those who can't change them", async () => {
		api.getUser.mockResolvedValue({ id: 2, roles: [], permissions: { certificates: "view" } });
		await show("/certificates/2");
		expect(panel().queryByRole("button", { name: "Renew" })).toBeNull();
		expect(panel().queryByRole("button", { name: "Download" })).toBeNull();
		fireEvent.click(button("Back"));
		expect(screen.queryByRole("link", { name: "Add" })).toBeNull();
	});

	it("doesn't call a certificate expired while it is being requested", async () => {
		api.getCertificates.mockResolvedValue([certificate({ createdOn: inDays(0), expiresOn: inDays(0) })]);
		await show("/certificates/1");
		expect(panel().getByText(/still checking the domains/)).toBeVisible();
		expect(panel().queryByRole("button", { name: "Delete" })).toBeNull();
		expect(screen.queryByText(/Expired/)).toBeNull();
	});

	it("says so when an address leads nowhere, or isn't for this user", async () => {
		await show("/certificates/9999");
		expect(screen.getByRole("alert")).toHaveTextContent("doesn't exist any more");
		cleanup();
		api.getUser.mockResolvedValue({ id: 2, roles: [], permissions: { certificates: "hidden" } });
		await show();
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("You can't see this page");
	});

	it("closes with Escape, but not from a menu on top of it", async () => {
		await show("/certificates/new");
		const kind = panel().getByRole("radio", { name: "DNS record" });
		fireEvent.click(kind);
		await waitFor(() => expect(panel().getByRole("combobox")).toBeEnabled());
		fireEvent.keyDown(panel().getByRole("combobox"), { key: "Enter" });
		expect(screen.getAllByRole("option").length).toBeGreaterThan(0);
		fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
		expect(at()).toBe("/certificates/new");
		fireEvent.keyDown(kind, { key: "Escape" });
		await waitFor(() => expect(at()).toBe("/certificates"));
	});

	it("puts the keyboard back when the panel closes", async () => {
		await show();
		const row = screen.getByRole("link", { name: /^late/ });
		row.focus();
		fireEvent.click(row);
		fireEvent.click(button("Back"));
		await waitFor(() => expect(screen.getByRole("link", { name: /^late/ })).toHaveFocus());
	});

	it("shows why nothing could be loaded", async () => {
		api.getCertificates.mockRejectedValue(new Error("Permission Denied"));
		await show();
		expect(screen.getByRole("alert")).toHaveTextContent("Permission Denied");
	});
});

describe("a new certificate", () => {
	beforeEach(() => {
		api.getUser.mockResolvedValue({ id: 1, roles: ["admin"], permissions: {} } as unknown as User);
		api.getCertificates.mockResolvedValue([]);
		api.getCertificateDNSProviders.mockResolvedValue([{ id: "cf", name: "Cloudflare", credentials: "token = x" }]);
		api.createCertificate.mockResolvedValue({ id: 7 });
	});

	afterEach(() => {
		cleanup();
		vi.resetAllMocks();
	});

	const domain = (value: string) => {
		const field = panel().getByRole("textbox", { name: "Address 1" });
		fireEvent.change(field, { target: { value } });
		fireEvent.blur(field);
	};

	it("is requested by a visit, like the old interface did", async () => {
		await show("/certificates/new");
		domain("https://a.example.com/path");
		fireEvent.click(button("Request certificate"));
		await waitFor(() => expect(at()).toBe("/certificates/7"));
		expect(api.createCertificate).toHaveBeenCalledWith({
			provider: "letsencrypt",
			domainNames: ["a.example.com"],
			meta: { keyType: "ecdsa" },
		});
	});

	it("needs a DNS record for wildcards", async () => {
		await show("/certificates/new");
		domain("*.example.com");
		fireEvent.click(button("Request certificate"));
		expect(panel().getByText(/wildcard certificates with a DNS record/)).toBeVisible();
		fireEvent.click(panel().getByRole("radio", { name: "DNS record" }));
		fireEvent.click(panel().getByRole("radio", { name: "RSA" }));
		await waitFor(() => expect(client.isFetching()).toBe(0));
		pick(panel().getByRole("combobox"), "Cloudflare");
		fireEvent.click(button("Request certificate"));
		await waitFor(() => expect(api.createCertificate).toHaveBeenCalled());
		expect(api.createCertificate).toHaveBeenCalledWith({
			provider: "letsencrypt",
			domainNames: ["*.example.com"],
			meta: { dnsChallenge: true, dnsProvider: "cf", dnsProviderCredentials: "token = x", keyType: "rsa" },
		});
	});

	it("stays open while Let's Encrypt is busy, and says what went wrong", async () => {
		let fail: (error: Error) => void = () => {};
		api.createCertificate.mockReturnValue(
			new Promise((_, reject) => {
				fail = reject;
			}),
		);
		await show("/certificates/new");
		domain("a.example.com");
		fireEvent.click(button("Request certificate"));
		fireEvent.click(button("Back"));
		fireEvent.click(screen.getByRole("button", { name: "Stay" }));
		expect(panel().getByText(/can take a few minutes/)).toBeVisible();
		await act(async () => fail(new Error("NXDOMAIN")));
		expect(panel().getByRole("alert")).toHaveTextContent("NXDOMAIN");
	});

	it("tests the domains, and forgets the result when they change", async () => {
		api.testHttpCertificate.mockResolvedValue({ "a.example.com": "ok" });
		await show("/certificates/new");
		expect(button(/can be reached/)).toBeDisabled();
		domain("a.example.com");
		fireEvent.click(button(/can be reached/));
		expect(await panel().findByText(/Your server is reachable/)).toBeVisible();
		domain("b.example.com");
		expect(panel().queryByText(/Your server is reachable/)).toBeNull();
	});

	it("sorts the files, names it after its domain and uploads it", async () => {
		const own = makePem({ names: ["shop.example.org"], issuer: "CA" });
		const issuer = makePem({ commonName: "CA", isAuthority: true, key: 9 });
		await show("/certificates/new");
		fireEvent.click(panel().getByRole("radio", { name: "Your own files" }));
		await drop(["ca.crt", issuer], ["site.key", makeKey()], ["site.crt", own], ["photo.png", "nope"]);
		expect(panel().getByText(/For shop\.example\.org, valid until/)).toBeVisible();
		expect(panel().getByText(/No certificate or key found in photo\.png/)).toBeVisible();
		expect(panel().getByRole("textbox", { name: "Name in NPM" })).toHaveValue("shop.example.org");
		fireEvent.click(button("Add certificate"));
		await waitFor(() => expect(at()).toBe("/certificates/7"));
		expect(api.createCertificate).toHaveBeenCalledWith({ niceName: "shop.example.org", provider: "other" });
		const [id, form] = api.uploadCertificate.mock.calls[0] as [number, FormData];
		expect(id).toBe(7);
		const text = async (field: string) => (await (form.get(field) as File).text()).trim();
		expect(await text("certificate")).toBe(own);
		expect(await text("certificate_key")).toBe(makeKey());
		expect(await text("intermediate_certificate")).toBe(issuer);
	});

	it("doesn't leave an empty certificate behind when the files don't fit together", async () => {
		api.uploadCertificate.mockRejectedValue(new Error("Certificate does not match the Certificate Key"));
		api.deleteCertificate.mockResolvedValue(true);
		await show("/certificates/new");
		fireEvent.click(panel().getByRole("radio", { name: "Your own files" }));
		await drop(["all.pem", `${makePem({ names: ["a.org"] })}\n${makeKey()}`]);
		fireEvent.click(button("Add certificate"));
		expect(await panel().findByRole("alert")).toHaveTextContent("does not match");
		expect(api.deleteCertificate).toHaveBeenCalledWith(7);
	});

	it("takes the files one by one, and a wrong key out again", async () => {
		await show("/certificates/new");
		fireEvent.click(panel().getByRole("radio", { name: "Your own files" }));
		await drop(["site.crt", makePem({ names: ["a.org"] })]);
		expect(panel().getByText(/^Still missing.*privkey/)).toBeVisible();
		await drop(["wrong.key", makeKey(3)]);
		expect(panel().getByText("This key doesn't belong to the certificate.")).toBeVisible();
		fireEvent.click(button("Remove wrong.key"));
		await drop(["right.key", makeKey()]);
		expect(panel().getByText("Belongs to the certificate")).toBeVisible();
	});

	it("says what is missing instead of sending it", async () => {
		await show("/certificates/new");
		fireEvent.click(panel().getByRole("radio", { name: "Your own files" }));
		await drop(["site.key", makeKey(1, "ENCRYPTED PRIVATE KEY")]);
		expect(panel().getByText(/protected by a passphrase/)).toBeVisible();
		fireEvent.click(button("Add certificate"));
		expect(api.validateCertificate).not.toHaveBeenCalled();
		expect(panel().getByRole("alert")).toHaveTextContent("Add the certificate and its private key first.");
		expect(button("Choose files")).toHaveFocus();
	});

	it("asks before throwing away what was filled in, also with the Back button", async () => {
		await show("/certificates/new");
		domain("a.example.com");
		fireEvent.click(button("Back"));
		fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
		expect(at()).toBe("/certificates/new");
		await act(() => router.navigate(-1));
		expect(at()).toBe("/certificates/new");
		fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Close" }));
		await waitFor(() => expect(at()).toBe("/"));
	});
});
