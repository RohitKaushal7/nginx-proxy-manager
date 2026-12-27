import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import type { AccessList, Certificate, ProxyHost, User } from "src/api/backend";
import { pick } from "src/components/ui/select.testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HostPage from "./HostPage";

const api = vi.hoisted(() => ({
	getUser: vi.fn(),
	getProxyHost: vi.fn(),
	getProxyHosts: vi.fn(),
	getAccessLists: vi.fn(),
	getCertificates: vi.fn(),
	getCertificateDNSProviders: vi.fn(),
	getProxyHostLogs: vi.fn(),
	createProxyHost: vi.fn(),
	updateProxyHost: vi.fn(),
	toggleProxyHost: vi.fn(),
	deleteProxyHost: vi.fn(),
	createAccessList: vi.fn(),
}));

vi.mock("src/api/backend", async (original) => ({ ...(await original<object>()), ...api }));

const admin = { id: 1, roles: ["admin"], permissions: {} } as unknown as User;
const lists = [
	{ id: 1, name: "family", satisfyAny: false, clients: [], items: [{ username: "u", password: "" }] },
	{
		id: 2,
		name: "tailnet",
		satisfyAny: false,
		clients: [{ address: "100.64.0.0/10", directive: "allow" }],
		items: [],
	},
] as unknown as AccessList[];
const certificates = [
	{
		id: 9,
		niceName: "wild",
		provider: "letsencrypt",
		domainNames: ["*.example.com"],
		expiresOn: "2099-01-01 00:00:00",
	},
	{ id: 10, niceName: "other", provider: "other", domainNames: ["other.org"], expiresOn: "2099-01-01 00:00:00" },
] as unknown as Certificate[];

const host = (data: Partial<ProxyHost> = {}) =>
	({
		id: 5,
		domainNames: ["photos.example.com"],
		forwardScheme: "http",
		forwardHost: "immich",
		forwardPort: 2283,
		accessListId: 1,
		certificateId: 9,
		sslForced: true,
		http2Support: true,
		hstsEnabled: false,
		hstsSubdomains: false,
		trustForwardedProto: false,
		cachingEnabled: false,
		blockExploits: true,
		allowWebsocketUpgrade: true,
		advancedConfig: "",
		locations: [],
		meta: { nginxOnline: true, nginxErr: null },
		enabled: true,
		...data,
	}) as unknown as ProxyHost;

let router: ReturnType<typeof createMemoryRouter>;
const show = async (path = "/hosts/proxy/5") => {
	router = createMemoryRouter(
		[
			{ path: "/", element: <h1>All hosts here</h1> },
			{ path: "/hosts/proxy/:id", element: <HostPage /> },
		],
		{ initialEntries: ["/", path], initialIndex: 1 },
	);
	render(
		<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
			<RouterProvider router={router} />
		</QueryClientProvider>,
	);
	await screen.findByRole("heading", { level: 1 }, { timeout: 4000 });
	await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
};

const field = (name: string | RegExp) => screen.getByRole("textbox", { name });
const type = (element: HTMLElement, value: string) => fireEvent.change(element, { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const save = () => click(/^(Save|Add host)$/);
const step = (name: string | RegExp) => screen.getByRole("region", { name });

describe("HostPage", () => {
	beforeEach(() => {
		api.getUser.mockResolvedValue(admin);
		api.getProxyHost.mockResolvedValue(host());
		api.getProxyHosts.mockResolvedValue([
			host(),
			host({ id: 6, domainNames: ["m.ts.example.com"], accessListId: 2 }),
		]);
		api.getAccessLists.mockResolvedValue(lists);
		api.getCertificates.mockResolvedValue(certificates);
		api.getCertificateDNSProviders.mockResolvedValue([{ id: "cf", name: "Cloudflare", credentials: "token = x" }]);
		api.getProxyHostLogs.mockResolvedValue({ logs: "GET / 200" });
		api.updateProxyHost.mockImplementation(async (values) => ({ ...host(), ...values }));
	});

	afterEach(() => {
		cleanup();
		vi.resetAllMocks();
	});

	it("shows the host as a path, and no save bar until something changes", async () => {
		await show();
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("photos");
		expect(field(/address/i)).toHaveValue("photos.example.com");
		expect(field("Host")).toHaveValue("immich");
		expect(screen.getByRole("radio", { name: "family" })).toBeChecked();
		expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
	});

	it("tells what a visitor from each place gets", async () => {
		await show();
		expect(screen.getByRole("status")).toHaveTextContent("Gets in after signing in");
		fireEvent.click(screen.getByRole("radio", { name: "tailnet" }));
		expect(screen.getByRole("status")).toHaveTextContent("Turned away");
		click("Tailnet");
		expect(screen.getByRole("status")).toHaveTextContent("Gets straight in");
	});

	it("saves every field and says so", async () => {
		await show();
		type(field("Host"), "immich2");
		fireEvent.click(screen.getByRole("switch", { name: "Cache assets" }));
		save();
		await screen.findByText("Saved");
		expect(api.updateProxyHost).toHaveBeenCalledWith({
			id: 5,
			domainNames: ["photos.example.com"],
			forwardScheme: "http",
			forwardHost: "immich2",
			forwardPort: 2283,
			accessListId: 1,
			certificateId: 9,
			sslForced: true,
			http2Support: true,
			hstsEnabled: false,
			hstsSubdomains: false,
			trustForwardedProto: false,
			cachingEnabled: true,
			blockExploits: true,
			allowWebsocketUpgrade: true,
			advancedConfig: "",
			locations: [],
			meta: { nginxOnline: true, nginxErr: null },
		});
		expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
	});

	it("undoes changes", async () => {
		await show();
		type(field("Host"), "x");
		click("Undo");
		expect(field("Host")).toHaveValue("immich");
		expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
	});

	it("goes to the first problem instead of saving", async () => {
		await show();
		type(field("Host"), "bad host;");
		type(screen.getByRole("textbox", { name: "Port" }), "");
		save();
		expect(api.updateProxyHost).not.toHaveBeenCalled();
		await waitFor(() => expect(field("Host")).toHaveFocus());
		expect(field("Host")).toHaveAccessibleDescription(/name or address/i);
	});

	it("shows what the server refuses", async () => {
		api.updateProxyHost.mockRejectedValue(new Error("photos.example.com is already in use"));
		await show();
		type(field("Host"), "x");
		save();
		expect(await screen.findByRole("alert")).toHaveTextContent("photos.example.com is already in use");
		expect(field("Host")).toHaveValue("x");
	});

	it("says when nginx refuses a save, at the step that caused it", async () => {
		api.updateProxyHost.mockImplementation(async (values) => ({
			...host(),
			...values,
			meta: {
				nginxOnline: false,
				nginxErr: 'nginx: [emerg] unknown directive "nonsense" in /data/nginx/proxy_host/5.conf:3',
			},
		}));
		await show();
		click("Add nginx config");
		type(field("Nginx config"), "nonsense on;");
		save();
		expect(await screen.findByRole("alert")).toHaveTextContent('unknown directive "nonsense"');
		expect(screen.getByRole("status")).toHaveTextContent("Nobody gets in");
		expect(within(step(/way through/)).getByText(/nginx doesn't accept/i)).toBeVisible();
		expect(screen.queryByText("Saved")).toBeNull();
	});

	it("starts a new host from one line, fitting in with its neighbours", async () => {
		await show("/hosts/proxy/new?add=notes.ts.example.com+memos:5230");
		expect(field(/address/i)).toHaveValue("notes.ts.example.com");
		expect(field("Host")).toHaveValue("memos");
		expect(field("Port")).toHaveValue("5230");
		expect(screen.getByRole("radio", { name: "tailnet" })).toBeChecked();
		expect(screen.getByRole("combobox", { name: "Certificate" })).toHaveTextContent(
			"New Let's Encrypt certificate",
		);

		type(field(/address/i), "notes.example.com");
		expect(screen.getByRole("combobox", { name: "Certificate" })).toHaveTextContent("wild");
		expect(screen.getByRole("radio", { name: "family" })).toBeChecked();
	});

	it("keeps what was picked by hand when the address changes", async () => {
		await show("/hosts/proxy/new?add=notes.ts.example.com+memos:5230");
		fireEvent.click(screen.getByRole("radio", { name: "Public" }));
		pick(screen.getByRole("combobox", { name: "Certificate" }), /^other/);
		type(field(/address/i), "notes.example.com");
		expect(screen.getByRole("radio", { name: "Public" })).toBeChecked();
		expect(screen.getByRole("combobox", { name: "Certificate" })).toHaveTextContent("other");
	});

	it("asks who gets in when there is nothing to go by", async () => {
		await show("/hosts/proxy/new?add=a.elsewhere.net+app:80");
		expect(screen.getByRole("status")).toHaveTextContent("Choose who gets in");
		fireEvent.click(screen.getByRole("radio", { name: "HTTP only" }));
		save();
		expect(api.createProxyHost).not.toHaveBeenCalled();
		expect(await screen.findByText(/choose an access list/i)).toBeVisible();
		fireEvent.click(screen.getByRole("radio", { name: "Public" }));
		api.createProxyHost.mockResolvedValue(host({ id: 8 }));
		api.getProxyHost.mockResolvedValue(host({ id: 8, domainNames: ["a.elsewhere.net"] }));
		save();
		await waitFor(() => expect(router.state.location.pathname).toBe("/hosts/proxy/8"));
		expect(api.createProxyHost.mock.calls[0][0]).toMatchObject({
			domainNames: ["a.elsewhere.net"],
			accessListId: 0,
			certificateId: 0,
		});
	});

	it("shows right after adding that nginx refused the host", async () => {
		await show("/hosts/proxy/new?add=notes.example.com+memos:5230");
		const refused = host({
			id: 8,
			domainNames: ["notes.example.com"],
			meta: { nginxOnline: false, nginxErr: "some reason" },
		});
		api.createProxyHost.mockResolvedValue(host({ id: 8, meta: {} }));
		api.getProxyHost.mockResolvedValue(refused);
		save();
		expect(await screen.findByText(/some reason/, {}, { timeout: 4000 })).toBeVisible();
		expect(router.state.location.pathname).toBe("/hosts/proxy/8");
	});

	it("goes on with the host NPM created when only its certificate failed", async () => {
		await show("/hosts/proxy/new?add=notes.elsewhere.net+memos:5230");
		fireEvent.click(screen.getByRole("radio", { name: "Public" }));
		fireEvent.click(screen.getByRole("switch", { name: "Cache assets" }));
		const created = host({ id: 8, domainNames: ["notes.elsewhere.net"], certificateId: 0, accessListId: 0 });
		api.createProxyHost.mockRejectedValue(new Error("Some challenges have failed."));
		api.getProxyHosts.mockResolvedValue([host(), created]);
		api.getProxyHost.mockResolvedValue(created);
		save();
		await waitFor(() => expect(router.state.location.pathname).toBe("/hosts/proxy/8"));
		expect(await screen.findByRole("alert")).toHaveTextContent("Some challenges have failed.");
		expect(screen.getByRole("combobox", { name: "Certificate" })).toHaveTextContent(
			"New Let's Encrypt certificate",
		);
		expect(screen.getByRole("switch", { name: "Cache assets" })).toBeChecked();
		expect(screen.getByRole("button", { name: "Save" })).toBeVisible();
	});

	it("asks before leaving with changes", async () => {
		await show();
		type(field("Host"), "x");
		fireEvent.click(screen.getByRole("link", { name: "All hosts" }));
		const dialog = await screen.findByRole("alertdialog");
		expect(router.state.location.pathname).toBe("/hosts/proxy/5");
		fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
		await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
		expect(field("Host")).toHaveValue("x");

		fireEvent.click(screen.getByRole("link", { name: "All hosts" }));
		fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Leave" }));
		expect(await screen.findByText("All hosts here")).toBeVisible();
	});

	it("lets someone who may only look change nothing", async () => {
		api.getUser.mockResolvedValue({
			...admin,
			roles: [],
			permissions: { proxyHosts: "view", accessLists: "hidden" },
		});
		api.getProxyHost.mockResolvedValue(host({ accessList: { id: 1, name: "family" } as AccessList }));
		await show();
		expect(field("Host")).toBeDisabled();
		expect(screen.getByRole("switch", { name: "Websockets" })).toBeDisabled();
		expect(screen.getByRole("switch", { name: "Always use HTTPS" })).toBeChecked();
		for (const name of ["Logs", "Turn off", "Delete", "Add a path"]) {
			expect(screen.queryByRole("button", { name })).toBeNull();
		}
		expect(step(/access list/)).toHaveTextContent("family");
		expect(screen.getByRole("status")).toHaveTextContent("Can't tell");
	});

	it("hides nginx config from non-admins and leaves a path's own config alone", async () => {
		api.getUser.mockResolvedValue({
			...admin,
			roles: [],
			permissions: { proxyHosts: "manage", accessLists: "manage", certificates: "manage" },
		});
		const locations = [
			{ path: "/api", forwardScheme: "http", forwardHost: "api", forwardPort: 81, advancedConfig: "secret on;" },
		];
		api.getProxyHost.mockResolvedValue(
			host({ advancedConfig: "x on;", locations: locations as ProxyHost["locations"] }),
		);
		await show();
		expect(screen.queryByText(/secret on/)).toBeNull();
		expect(screen.queryByRole("button", { name: "Add nginx config" })).toBeNull();
		type(field("Path"), "/v2");
		save();
		await screen.findByText("Saved");
		const [sent] = api.updateProxyHost.mock.calls[0];
		expect(sent).not.toHaveProperty("advancedConfig");
		expect(sent.locations).toEqual([{ ...locations[0], path: "/v2" }]);
	});

	it("adds and removes custom paths", async () => {
		await show();
		click("Add a path");
		type(field("Path"), "/api");
		const paths = step(/paths go/);
		type(within(paths).getByRole("textbox", { name: "Host" }), "api");
		type(within(paths).getByRole("textbox", { name: "Port" }), "81");
		pick(within(paths).getByRole("combobox", { name: "Who gets in" }), "tailnet");
		save();
		await screen.findByText("Saved");
		expect(api.updateProxyHost.mock.calls[0][0].locations).toEqual([
			{
				path: "/api",
				advancedConfig: "",
				forwardScheme: "http",
				forwardHost: "api",
				forwardPort: 81,
				accessListId: 2,
			},
		]);
		click("Remove path /api");
		expect(screen.queryByRole("region", { name: /paths go/ })).toBeNull();
	});

	it("warns about certificates that don't fit and logins without HTTPS", async () => {
		await show();
		pick(screen.getByRole("combobox", { name: "Certificate" }), /^other/);
		expect(screen.getByText(/doesn't cover photos\.example\.com/)).toBeVisible();
		fireEvent.click(screen.getByRole("radio", { name: "HTTP only" }));
		expect(screen.getByText(/passwords can be read/i)).toBeVisible();
	});

	it("asks for DNS details for a new certificate", async () => {
		await show();
		pick(screen.getByRole("combobox", { name: "Certificate" }), /^New Let's Encrypt certificate/);
		fireEvent.click(screen.getByRole("radio", { name: "DNS record" }));
		await waitFor(() => expect(screen.getByRole("combobox", { name: "DNS Provider" })).toBeEnabled());
		pick(screen.getByRole("combobox", { name: "DNS Provider" }), "Cloudflare");
		expect(field("Credentials File Content")).toHaveValue("token = x");
		save();
		await screen.findByText("Saved");
		expect(api.updateProxyHost.mock.calls[0][0]).toMatchObject({
			certificateId: "new",
			meta: { dnsChallenge: true, dnsProvider: "cf", dnsProviderCredentials: "token = x" },
		});
	});

	it("turns a host off and deletes it after asking", async () => {
		api.toggleProxyHost.mockResolvedValue(true);
		api.deleteProxyHost.mockResolvedValue(true);
		await show();
		api.getProxyHost.mockResolvedValue(host({ enabled: false }));
		click("Turn off");
		expect(await screen.findByRole("button", { name: "Turn on" })).toBeVisible();
		expect(api.toggleProxyHost).toHaveBeenCalledWith(5, false);
		expect(screen.getByRole("status")).toHaveTextContent("Nobody gets in");

		click("Delete");
		const dialog = await screen.findByRole("alertdialog");
		expect(dialog).toHaveTextContent("photos.example.com");
		fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
		expect(await screen.findByText("All hosts here")).toBeVisible();
		expect(api.deleteProxyHost).toHaveBeenCalledWith(5);
	});

	it("makes a new access list without leaving, and picks it", async () => {
		api.createAccessList.mockResolvedValue({ id: 3, name: "friends" });
		await show();
		click("New list");
		const panel = await screen.findByRole("dialog", { name: "New access list" });
		type(within(panel).getByRole("textbox", { name: "Name" }), "friends");
		fireEvent.click(within(panel).getByRole("button", { name: "Create list" }));
		expect(await within(panel).findByRole("alert")).toHaveTextContent(
			"Either one Authorization or one Access Rule is required",
		);
		fireEvent.click(within(panel).getByRole("button", { name: "Add an address" }));
		type(within(panel).getByRole("textbox", { name: "Address 1" }), "nonsense");
		fireEvent.click(within(panel).getByRole("button", { name: "Create list" }));
		expect(await within(panel).findByRole("alert")).toHaveTextContent("nonsense");
		type(within(panel).getByRole("textbox", { name: "Address 1" }), "192.168.1.0/24");
		api.getAccessLists.mockResolvedValue([...lists, { ...lists[1], id: 3, name: "friends" }]);
		await act(async () => {
			fireEvent.click(within(panel).getByRole("button", { name: "Create list" }));
		});
		await waitFor(() => expect(screen.getByRole("radio", { name: "friends" })).toBeChecked());
		expect(api.createAccessList).toHaveBeenCalledWith({
			name: "friends",
			satisfyAny: false,
			passAuth: false,
			items: [],
			clients: [{ directive: "allow", address: "192.168.1.0/24" }],
		});
	});

	it("shows the logs", async () => {
		await show();
		click("Logs");
		const panel = await screen.findByRole("dialog", { name: "Logs" });
		expect(await within(panel).findByText("GET / 200")).toBeVisible();
		fireEvent.click(within(panel).getByRole("radio", { name: "Errors" }));
		await waitFor(() => expect(api.getProxyHostLogs).toHaveBeenLastCalledWith(5, "error"));
	});

	it("says when the host doesn't load", async () => {
		api.getProxyHost.mockRejectedValue(new Error("Item not found"));
		api.getProxyHosts.mockResolvedValue([]);
		await show("/hosts/proxy/77");
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Couldn't load this host");
		expect(screen.getByText(/Item not found/)).toBeVisible();
	});
});
