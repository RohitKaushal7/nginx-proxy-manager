import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import type { Certificate, User } from "src/api/backend";
import { pick } from "src/components/ui/select.testing";
import { missing, readPages, writePages } from "src/features/hosts/lib/page";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HostPage from "./HostPage";

const api = vi.hoisted(() => ({
	getUser: vi.fn(),
	getCertificates: vi.fn(),
	getCertificateDNSProviders: vi.fn(),
	getAccessLists: vi.fn(),
	getRedirectionHost: vi.fn(),
	getRedirectionHosts: vi.fn(),
	createRedirectionHost: vi.fn(),
	updateRedirectionHost: vi.fn(),
	getStream: vi.fn(),
	getStreams: vi.fn(),
	createStream: vi.fn(),
	updateStream: vi.fn(),
	deleteStream: vi.fn(),
	getDeadHost: vi.fn(),
	getDeadHosts: vi.fn(),
	createDeadHost: vi.fn(),
	updateDeadHost: vi.fn(),
	toggleDeadHost: vi.fn(),
}));

vi.mock("src/api/backend", async (original) => ({ ...(await original<object>()), ...api }));

const admin = { id: 1, roles: ["admin"], permissions: {} } as unknown as User;
const certificates = [
	{ id: 9, niceName: "wild", provider: "other", domainNames: ["*.example.com"], expiresOn: "2099-01-01 00:00:00" },
] as unknown as Certificate[];

const site = {
	domainNames: ["old.example.com"],
	certificateId: 9,
	sslForced: true,
	http2Support: true,
	hstsEnabled: false,
	hstsSubdomains: false,
	advancedConfig: "",
	meta: { nginxOnline: true, nginxErr: null },
};
const redirect = (data = {}) => ({
	id: 3,
	enabled: true,
	...site,
	forwardScheme: "auto",
	forwardDomainName: "new.example.com",
	forwardHttpCode: 301,
	preservePath: true,
	blockExploits: true,
	...data,
});
const stream = (data = {}) => ({
	id: 4,
	enabled: true,
	incomingPort: 5432,
	forwardingHost: "db",
	forwardingPort: 5433,
	tcpForwarding: true,
	udpForwarding: false,
	certificateId: 0,
	meta: { nginxOnline: true, nginxErr: null },
	...data,
});
const dead = (data = {}) => ({ id: 6, enabled: true, ...site, domainNames: ["gone.example.com"], ...data });

let client: QueryClient;
let router: ReturnType<typeof createMemoryRouter>;
const show = async (path: string) => {
	client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	router = createMemoryRouter(
		[
			{ path: "/", element: <h1>All hosts here</h1> },
			{ path: "/hosts/:type/:id", element: <HostPage /> },
		],
		{ initialEntries: ["/", path], initialIndex: 1 },
	);
	render(
		<QueryClientProvider client={client}>
			<RouterProvider router={router} />
		</QueryClientProvider>,
	);
	await screen.findByRole("heading", { level: 1 }, { timeout: 4000 });
};
const field = (name: string | RegExp) => screen.getByRole("textbox", { name });
const type = (element: HTMLElement, value: string) => fireEvent.change(element, { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const radio = (name: string) => screen.getByRole("radio", { name });

describe("the pages of redirects, streams and pages without an app", () => {
	beforeEach(() => {
		api.getUser.mockResolvedValue(admin);
		api.getCertificates.mockResolvedValue(certificates);
		api.getCertificateDNSProviders.mockResolvedValue([{ id: "cf", name: "Cloudflare", credentials: "token = x" }]);
		api.getRedirectionHost.mockResolvedValue(redirect());
		api.getRedirectionHosts.mockResolvedValue([redirect()]);
		api.updateRedirectionHost.mockImplementation(async (values) => ({ ...redirect(), ...values }));
		api.getStream.mockResolvedValue(stream());
		api.getStreams.mockResolvedValue([stream()]);
		api.updateStream.mockImplementation(async (values) => ({ ...stream(), ...values }));
		api.getDeadHost.mockResolvedValue(dead());
		api.getDeadHosts.mockResolvedValue([dead()]);
	});

	afterEach(() => {
		cleanup();
		vi.resetAllMocks();
	});

	it("shows and changes a redirect", async () => {
		await show("/hosts/redirection/3");
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("old");
		expect(screen.getByRole("status")).toHaveTextContent("Sent on to another address");
		expect(field("New address")).toHaveValue("new.example.com");
		expect(screen.getByRole("button", { name: "Logs" })).toBeVisible();
		expect(screen.queryByText("Trust the proxy in front")).toBeNull();
		expect(api.getAccessLists).not.toHaveBeenCalled();

		type(field("New address"), "https://shop.example.org/");
		fireEvent.blur(field("New address"));
		expect(field("New address")).toHaveValue("shop.example.org");
		expect(screen.getByRole("combobox", { name: "Protocol" })).toHaveTextContent("https://");
		pick(screen.getByRole("combobox", { name: "Kind of redirect" }), /^302/);
		click("Save");
		await screen.findByText("Saved");
		expect(api.updateRedirectionHost).toHaveBeenCalledWith({
			id: 3,
			...site,
			forwardScheme: "https",
			forwardDomainName: "shop.example.org",
			forwardHttpCode: 302,
			preservePath: true,
			blockExploits: true,
		});
	});

	it("warns about a redirect to itself", async () => {
		await show("/hosts/redirection/3");
		type(field("New address"), "old.example.com");
		expect(screen.getByText(/sends visitors back to old.example.com/)).toBeVisible();
	});

	it("adds a redirect with the certificate that fits", async () => {
		await show("/hosts/redirection/new");
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("New redirect");
		type(field(/^Address/), "blog.example.com");
		expect(screen.getByRole("combobox", { name: "Certificate" })).toHaveTextContent("wild");
		click("Add redirect");
		await waitFor(() => expect(field("New address")).toHaveFocus());
		expect(api.createRedirectionHost).not.toHaveBeenCalled();
		type(field("New address"), "new.example.com");
		api.createRedirectionHost.mockResolvedValue({ id: 8 });
		api.getRedirectionHost.mockResolvedValue(redirect({ id: 8 }));
		click("Add redirect");
		await waitFor(() => expect(router.state.location.pathname).toBe("/hosts/redirection/8"));
		expect(api.createRedirectionHost.mock.calls[0][0]).toMatchObject({
			domainNames: ["blog.example.com"],
			certificateId: 9,
		});
		expect(api.createRedirectionHost.mock.calls[0][0]).not.toHaveProperty("trustForwardedProto");
	});

	it("shows and changes a stream", async () => {
		await show("/hosts/stream/4");
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("5432");
		expect(screen.getByRole("status")).toHaveTextContent("Passed straight on");
		expect(screen.queryByRole("link", { name: "Open site" })).toBeNull();
		fireEvent.click(radio("TCP and UDP"));
		await waitFor(() => expect(client.isFetching()).toBe(0));
		fireEvent.click(radio("Decrypt here (TLS)"));
		expect(screen.getByRole("combobox", { name: "Certificate" })).toHaveTextContent("wild");
		expect(screen.getByText(/Only TCP is decrypted/)).toBeVisible();
		click("Save");
		await screen.findByText("Saved");
		expect(api.updateStream).toHaveBeenCalledWith({
			id: 4,
			incomingPort: 5432,
			forwardingHost: "db",
			forwardingPort: 5433,
			tcpForwarding: true,
			udpForwarding: true,
			certificateId: 9,
			meta: { nginxOnline: true, nginxErr: null },
		});
	});

	it("doesn't offer a new certificate for a stream that exists, because the server can't do that", async () => {
		api.getCertificates.mockResolvedValue([]);
		await show("/hosts/stream/4");
		fireEvent.click(radio("Decrypt here (TLS)"));
		expect(screen.getByText(/There is no certificate yet/)).toBeVisible();
		expect(screen.queryByRole("combobox", { name: "Certificate" })).toBeNull();
	});

	it("refuses a port that nginx or another stream uses", async () => {
		await show("/hosts/stream/new");
		type(field("Incoming port"), "443");
		type(field("Host"), "other");
		type(field("Port"), "1");
		click("Add stream");
		expect(await screen.findByText(/NPM already uses port 443/)).toBeVisible();
		type(field("Incoming port"), "5432");
		click("Add stream");
		expect(await screen.findByText("Port 5432 is already used by the stream to db:5433.")).toBeVisible();
		expect(api.createStream).not.toHaveBeenCalled();
		fireEvent.click(radio("UDP"));
		expect(screen.queryByText(/already used by the stream/)).toBeNull();
	});

	it("asks for a domain and DNS details for a new stream's certificate", async () => {
		await show("/hosts/stream/new");
		type(field("Incoming port"), "993");
		type(field("Host"), "mail");
		type(field("Port"), "143");
		fireEvent.click(radio("Decrypt here (TLS)"));
		pick(screen.getByRole("combobox", { name: "Certificate" }), /^New/);
		type(field(/^Address/), "mail.example.com");
		await waitFor(() => expect(screen.getByRole("combobox", { name: "DNS Provider" })).toBeEnabled());
		pick(screen.getByRole("combobox", { name: "DNS Provider" }), "Cloudflare");
		api.createStream.mockRejectedValue(new Error("DNS problem"));
		api.getStreams.mockResolvedValue([
			stream(),
			stream({ id: 7, incomingPort: 993, forwardingHost: "mail", forwardingPort: 143, meta: {} }),
		]);
		api.getStream.mockResolvedValue(
			stream({ id: 7, incomingPort: 993, forwardingHost: "mail", forwardingPort: 143, meta: {} }),
		);
		click("Add stream");
		await waitFor(() => expect(router.state.location.pathname).toBe("/hosts/stream/7"));
		expect(api.createStream.mock.calls[0][0]).toMatchObject({
			certificateId: "new",
			domainNames: ["mail.example.com"],
			meta: { dnsChallenge: true, dnsProvider: "cf" },
		});
		// The server can't request one for a stream that exists
		expect(await screen.findByRole("alert")).toHaveTextContent("made on the Certificates page first");
		expect(radio("Leave as it is")).toBeChecked();
	});

	it("says when nginx can't find the destination of a stream", async () => {
		const nginxErr = 'nginx: [emerg] host not found in upstream "db" in /data/nginx/stream/4.conf:10';
		api.getStream.mockResolvedValue(stream({ meta: { nginxOnline: false, nginxErr } }));
		await show("/hosts/stream/4");
		expect(screen.getByRole("status")).toHaveTextContent("Nobody gets in");
		const step = screen.getByRole("region", { name: "It's passed on to your app" });
		expect(within(step).getByText(/nginx doesn't accept/)).toBeVisible();
	});

	it("brings the certificate back when TCP is switched back on", async () => {
		api.getStream.mockResolvedValue(stream({ certificateId: 9 }));
		await show("/hosts/stream/4");
		await waitFor(() => expect(client.isFetching()).toBe(0));
		fireEvent.click(radio("UDP"));
		expect(screen.queryByRole("combobox", { name: "Certificate" })).toBeNull();
		fireEvent.click(radio("TCP"));
		expect(screen.getByRole("combobox", { name: "Certificate" })).toHaveTextContent("wild");
		expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
	});

	it("lets two streams take turns on a port, but not at the same time", async () => {
		api.getStream.mockResolvedValue(stream({ enabled: false }));
		api.getStreams.mockResolvedValue([stream({ enabled: false }), stream({ id: 5, forwardingHost: "fd00::5" })]);
		await show("/hosts/stream/4");
		await waitFor(() => expect(client.isFetching()).toBe(0));
		click("Turn on");
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Port 5432 is already used by the stream to [fd00::5]:5433.",
		);
		type(field("Port"), "1");
		click("Save");
		await screen.findByText("Saved");
	});

	it("points at the port when two streams share one", async () => {
		const nginxErr = "nginx: [emerg] duplicate listen options for 0.0.0.0:5432 in /data/nginx/stream/5.conf:7";
		api.getStream.mockResolvedValue(stream({ meta: { nginxOnline: false, nginxErr } }));
		await show("/hosts/stream/4");
		expect(screen.getByRole("alert")).toHaveTextContent("Only one stream can use a port");
		const step = screen.getByRole("region", { name: "Something connects to a port" });
		expect(within(step).getByText(/nginx doesn't accept/)).toBeVisible();
	});

	it("doesn't call code 300 a redirect", async () => {
		api.getRedirectionHost.mockResolvedValue(redirect({ forwardHttpCode: 300 }));
		await show("/hosts/redirection/3");
		expect(screen.getByRole("status")).toHaveTextContent("Gets the new address as a text file");
	});

	it("deletes a stream after asking", async () => {
		api.deleteStream.mockResolvedValue(true);
		await show("/hosts/stream/4");
		click("Delete");
		const dialog = await screen.findByRole("alertdialog");
		expect(dialog).toHaveTextContent("Delete the stream on port 5432?");
		fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
		expect(await screen.findByText("All hosts here")).toBeVisible();
	});

	it("shows a domain without an app, and turns it off", async () => {
		await show("/hosts/dead/6");
		expect(screen.getByRole("status")).toHaveTextContent('Sees a "not found" page');
		expect(screen.queryByText("Block common exploits")).toBeNull();
		api.toggleDeadHost.mockResolvedValue(true);
		api.getDeadHost.mockResolvedValue(dead({ enabled: false }));
		click("Turn off");
		expect(await screen.findByRole("button", { name: "Turn on" })).toBeVisible();
		expect(api.toggleDeadHost).toHaveBeenCalledWith(6, false);
	});

	it("says when nginx config changes what visitors see", async () => {
		api.getDeadHost.mockResolvedValue(dead({ advancedConfig: "return 302 https://example.com;" }));
		await show("/hosts/dead/6");
		expect(screen.getByRole("status")).toHaveTextContent("Your nginx config decides what happens");
	});

	it("shows a page of your own, and keeps it apart from the nginx config", async () => {
		api.getDeadHost.mockResolvedValue(dead({ advancedConfig: "client_max_body_size 1g;" }));
		api.updateDeadHost.mockImplementation(async (values) => {
			api.getDeadHost.mockResolvedValue({ ...dead(), ...values });
			return { ...dead(), ...values };
		});
		await show("/hosts/dead/6");
		expect(radio("Not found")).toBeChecked();
		fireEvent.click(radio("Your own page"));
		expect((field("HTML") as HTMLTextAreaElement).value).toContain("Back soon");
		type(field("HTML"), "<h1>Hello $5</h1>");
		expect(screen.getByTitle("Preview")).toHaveAttribute("sandbox", "");
		await waitFor(() =>
			expect(screen.getByTitle("Preview")).toHaveAttribute(
				"srcdoc",
				'<base href="https://gone.example.com" target="_blank"><h1>Hello $5</h1>',
			),
		);
		pick(screen.getByRole("combobox", { name: "Answers as" }), /^Temporarily/);
		expect(screen.getByRole("status")).toHaveTextContent("Sees your own page");
		click("Save");
		await screen.findByText("Saved");
		const { advancedConfig, ...sent } = api.updateDeadHost.mock.calls[0][0];
		expect(sent).not.toHaveProperty("page");
		expect(sent).not.toHaveProperty("pages");
		expect(readPages(advancedConfig)).toMatchObject({
			config: "client_max_body_size 1g;",
			page: { kind: "html", html: "<h1>Hello $5</h1>", status: 503 },
		});
		// Read back from what was saved
		expect(field("HTML")).toHaveValue("<h1>Hello $5</h1>");
		expect(field("Nginx config")).toHaveValue("client_max_body_size 1g;");

		fireEvent.click(radio("Not found"));
		click("Save");
		await waitFor(() => expect(api.updateDeadHost).toHaveBeenCalledTimes(2));
		expect(api.updateDeadHost.mock.calls[1][0].advancedConfig).toBe("client_max_body_size 1g;");
	});

	it("adds a page at one address, from a folder", async () => {
		api.updateDeadHost.mockImplementation(async (values) => ({ ...dead(), ...values }));
		await show("/hosts/dead/6");
		click("Add a page");
		await waitFor(() => expect(field("Path")).toHaveFocus());
		const card = screen.getByRole("region", { name: "Some addresses have their own page" });
		fireEvent.click(within(card).getByRole("radio", { name: "Files from a folder" }));
		type(field("Folder"), "../keys");
		click("Save");
		expect(await within(card).findByText("This is required")).toBeVisible();
		expect(within(card).getByText(/Use a folder name/)).toBeVisible();
		expect(api.updateDeadHost).not.toHaveBeenCalled();
		type(field("Path"), "docs/");
		type(field("Folder"), "/data/pages/docs");
		click("Save");
		await screen.findByText("Saved");
		expect(readPages(api.updateDeadHost.mock.calls[0][0].advancedConfig).pages).toMatchObject([
			{ path: "/docs", kind: "folder", folder: "docs" },
		]);
		expect(screen.getByRole("region", { name: "In short" })).toHaveTextContent("/docs → /data/pages/docs");
		click("Remove path /docs");
		expect(screen.queryByRole("region", { name: "Some addresses have their own page" })).toBeNull();
	});

	it("has nothing to save after a choice is changed back", async () => {
		const pages = [{ path: "/hello", ...missing, kind: "html" as const, html: "x" }];
		const page = { ...missing, kind: "folder" as const, folder: "site" };
		api.getDeadHost.mockResolvedValue(dead({ advancedConfig: writePages("", { page, pages }) }));
		await show("/hosts/dead/6");
		const last = screen.getByRole("region", { name: "The visitor gets files from a folder" });
		fireEvent.click(within(last).getByRole("radio", { name: "Your own page" }));
		expect(screen.getByRole("button", { name: "Save" })).toBeVisible();
		fireEvent.click(within(last).getByRole("radio", { name: "Files from a folder" }));
		expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
	});

	it("doesn't let a page and your own nginx config both answer for the domain", async () => {
		api.getDeadHost.mockResolvedValue(dead({ advancedConfig: "location / { return 403; }" }));
		await show("/hosts/dead/6");
		fireEvent.click(radio("Your own page"));
		click("Save");
		expect(await screen.findByText(/already answers for the whole domain/)).toBeVisible();
		expect(api.updateDeadHost).not.toHaveBeenCalled();
	});

	it("shows pages to people who aren't admins, but keeps them from changing them", async () => {
		const advancedConfig = writePages("", { page: { ...missing, kind: "html", html: "<p>x</p>" }, pages: [] });
		api.getUser.mockResolvedValue({ ...admin, roles: [], permissions: { deadHosts: "manage" } });
		api.getDeadHost.mockResolvedValue(dead({ advancedConfig, certificateId: 0, sslForced: false }));
		api.updateDeadHost.mockImplementation(async (values) => ({ ...dead({ advancedConfig }), ...values }));
		await show("/hosts/dead/6");
		expect(field("HTML")).toBeDisabled();
		expect(screen.getByText(/Only admins can choose/)).toBeVisible();
		expect(screen.queryByRole("button", { name: "Add a page" })).toBeNull();
		type(field(/^Address/), "other.example.com");
		click("Save");
		await screen.findByText("Saved");
		expect(api.updateDeadHost.mock.calls[0][0]).not.toHaveProperty("advancedConfig");
	});

	it("hides nginx config from non-admins, and everything that changes from people who may only look", async () => {
		api.getUser.mockResolvedValue({ ...admin, roles: [], permissions: { deadHosts: "view" } });
		await show("/hosts/dead/6");
		expect(field(/^Address/)).toBeDisabled();
		expect(screen.queryByText("Your own nginx config")).toBeNull();
		expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
	});

	it.each(["/hosts/nonsense/3", "/hosts/stream/abc"])("doesn't know %s", async (path) => {
		await show(path);
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Page not found");
	});
});
