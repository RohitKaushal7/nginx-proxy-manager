import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import type { AccessList, Certificate, ProxyHost, User } from "src/api/backend";
import { pick } from "src/components/ui/select.testing";
import { readLoginPage, writeLoginPage } from "src/features/hosts/lib/loginPage";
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
	getLogTail: vi.fn(),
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
let client: QueryClient;
const show = async (path = "/hosts/proxy/5") => {
	client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	router = createMemoryRouter(
		[
			{ path: "/", element: <h1>All hosts here</h1> },
			{ path: "/hosts/:type/:id", element: <HostPage /> },
			{ path: "/other", element: <h1>Other page</h1> },
		],
		{ initialEntries: ["/", path], initialIndex: 1 },
	);
	render(
		<QueryClientProvider client={client}>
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
const refetch = (key: string) => act(() => client.refetchQueries({ queryKey: [key] }));
/** A request that is answered when the test says so */
const pending = (mock: typeof api.getUser) => {
	let answer: (value: unknown) => void = () => {};
	mock.mockReturnValue(
		new Promise((resolve) => {
			answer = resolve;
		}),
	);
	return (value: unknown) => act(async () => answer(value));
};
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
		api.getProxyHostLogs.mockResolvedValue({ logs: "GET / 200\n" });
		api.getLogTail.mockResolvedValue({ lines: ["GET / 200"], size: 10, truncated: false, exists: true });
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

	it("sums up what leads where, also while editing", async () => {
		api.getProxyHost.mockResolvedValue(
			host({
				domainNames: ["photos.example.com", "a.example.com", "b.example.com", "c.example.com"],
				locations: [
					{ path: "/api", forwardScheme: "http", forwardHost: "api", forwardPort: 81, advancedConfig: "" },
				],
			}),
		);
		await show();
		const summary = step("In short");
		expect(within(summary).getByRole("link", { name: "https://photos.example.com" })).toHaveAttribute(
			"href",
			"https://photos.example.com",
		);
		expect(summary).toHaveTextContent("1 more address");
		expect(summary).toHaveTextContent("/api → http://api:81");
		expect(summary).toHaveTextContent("http://immich:2283");

		type(screen.getAllByRole("textbox", { name: "Host" })[1], "immich2");
		fireEvent.click(screen.getByRole("radio", { name: "HTTP only" }));
		expect(summary).toHaveTextContent("http://immich2:2283");
		expect(summary).toHaveTextContent("http://photos.example.com");
		// Not saved yet, so there is nothing to open
		expect(within(summary).queryByRole("link")).toBeNull();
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
		expect(await within(panel).findByRole("alert")).toHaveTextContent("Add at least one login or address.");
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
		await waitFor(() =>
			expect(api.getLogTail).toHaveBeenLastCalledWith({
				type: "host",
				hostType: "proxy",
				hostId: 5,
				channel: "error",
				lines: 200,
			}),
		);
		expect(within(panel).getByRole("link", { name: "All logs" })).toHaveAttribute("href", "/logs/traffic/proxy-5");
	});

	it("shows the logs to who isn't an admin, from the only place they may see them", async () => {
		api.getUser.mockResolvedValue({ id: 2, roles: [], permissions: { proxyHosts: "manage" } } as unknown as User);
		await show();
		click("Logs");
		const panel = await screen.findByRole("dialog", { name: "Logs" });
		expect(await within(panel).findByText("GET / 200")).toBeVisible();
		expect(api.getLogTail).not.toHaveBeenCalled();
		expect(within(panel).queryByRole("link", { name: "All logs" })).toBeNull();
	});

	it("says when the host doesn't load", async () => {
		api.getProxyHost.mockRejectedValue(new Error("Item not found"));
		api.getProxyHosts.mockResolvedValue([]);
		await show("/hosts/proxy/77");
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Couldn't load this host");
		expect(screen.getByText(/Item not found/)).toBeVisible();
	});

	it("keeps edits when something fails or loads again in the background", async () => {
		api.getAccessLists.mockRejectedValue(new Error("x"));
		await show();
		type(field("Host"), "edited");
		api.getUser.mockRejectedValue(new Error("Failed to fetch"));
		client.setQueryDefaults(["user"], { retry: false });
		const answer = pending(api.getAccessLists);
		client.refetchQueries({ queryKey: ["access-lists"] });
		await waitFor(() => expect(client.isFetching({ queryKey: ["access-lists"] })).toBe(1));
		expect(field("Host")).toHaveValue("edited");
		await answer(lists);
		await refetch("user");
		await waitFor(() => expect(client.getQueryState(["user", "me"])?.status).toBe("error"), { timeout: 4000 });
		expect(field("Host")).toHaveValue("edited");
	});

	it("leaves alone what somebody else changed in the meantime", async () => {
		api.getProxyHost.mockResolvedValue(host({ accessListId: 0 }));
		await show();
		type(field("Host"), "edited");
		api.getProxyHost.mockResolvedValue(host({ accessListId: 1 }));
		await refetch("proxy-host");
		await waitFor(() => expect(screen.getByRole("radio", { name: "family" })).toBeChecked());
		save();
		await screen.findByText("Saved");
		expect(api.updateProxyHost.mock.calls[0][0]).toMatchObject({ accessListId: 1, forwardHost: "edited" });
	});

	it("saves on top of what the server has at that moment", async () => {
		await show();
		fireEvent.click(screen.getByRole("switch", { name: "Cache assets" }));
		// Not on this page yet
		api.getProxyHost.mockResolvedValue(host({ accessListId: 2, advancedConfig: "deny 10.0.0.1;" }));
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await screen.findByText("Saved");
		expect(api.updateProxyHost.mock.calls[0][0]).toMatchObject({
			cachingEnabled: true,
			accessListId: 2,
			advancedConfig: "deny 10.0.0.1;",
		});
	});

	it("changes the icon at once, and leaves everything else alone", async () => {
		await show();
		type(field("Host"), "edited");
		api.updateProxyHost.mockImplementation(async ({ meta }) => {
			api.getProxyHost.mockResolvedValue(host({ meta }));
		});
		const pickIcon = async (name: string | RegExp) => {
			fireEvent.click(screen.getByRole("button", { name: "Change the icon" }));
			fireEvent.click(await screen.findByRole("button", { name }));
		};
		fireEvent.click(screen.getByRole("button", { name: "Change the icon" }));
		fireEvent.change(await screen.findByRole("searchbox", { name: "Find an app" }), { target: { value: "plex" } });
		fireEvent.click(await screen.findByRole("button", { name: "plex" }));
		await waitFor(() =>
			expect(api.updateProxyHost).toHaveBeenLastCalledWith({
				id: 5,
				meta: { nginxOnline: true, nginxErr: null, icon: "plex" },
			}),
		);
		await waitFor(() =>
			expect(document.querySelector("h1")?.parentElement?.querySelector("img")?.src).toContain("plex"),
		);
		await pickIcon("Just the letter");
		await waitFor(() => expect(api.updateProxyHost.mock.lastCall?.[0].meta.icon).toBe(""));
		await waitFor(() => expect(document.querySelector("h1")?.parentElement?.querySelector("img")).toBeNull());
		await pickIcon(/^By name/);
		await waitFor(() => expect(api.updateProxyHost.mock.lastCall?.[0].meta).not.toHaveProperty("icon"));
		// Still being edited
		expect(field("Host")).toHaveValue("edited");
		expect(screen.getByRole("button", { name: "Save" })).toBeVisible();
	});

	it("says who added it, and when", async () => {
		api.getProxyHost.mockResolvedValue(host({ createdOn: "2026-12-01 10:00:00", owner: { name: "Rosa" } as User }));
		await show();
		expect(await screen.findByText("Added on Dec 1, 2026 by Rosa")).toBeVisible();
	});

	it("asks when someone else changed the same setting", async () => {
		await show();
		const port = () => screen.getByLabelText("Port");
		fireEvent.change(port(), { target: { value: "8080" } });
		api.getProxyHost.mockResolvedValue(host({ forwardPort: 9090 }));
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(await screen.findByRole("alert")).toHaveTextContent("Someone else changed the same setting");
		expect(api.updateProxyHost).not.toHaveBeenCalled();
		expect(port()).toHaveValue("8080");

		fireEvent.click(screen.getByRole("button", { name: "Undo" }));
		expect(port()).toHaveValue("9090");
		fireEvent.change(port(), { target: { value: "7070" } });
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await screen.findByText("Saved");
		expect(api.updateProxyHost.mock.calls[0][0].forwardPort).toBe(7070);
	});

	it("shows what the server has after a save that failed halfway, and can try again", async () => {
		await show();
		type(field("Host"), "edited");
		api.updateProxyHost.mockRejectedValue(new Error("Internal Error"));
		api.getProxyHost.mockResolvedValue(host({ forwardHost: "edited" }));
		save();
		expect(await screen.findByRole("alert")).toHaveTextContent("Internal Error");
		expect(field("Host")).toHaveValue("edited");
		expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
		save();
		await waitFor(() => expect(api.updateProxyHost).toHaveBeenCalledTimes(2));
	});

	it("doesn't ask for a second certificate when a later step failed", async () => {
		await show("/hosts/proxy/new?add=notes.elsewhere.net+memos:5230");
		fireEvent.click(screen.getByRole("radio", { name: "Public" }));
		const created = host({
			id: 8,
			domainNames: ["notes.elsewhere.net"],
			certificateId: 10,
			accessListId: 0,
			meta: {},
		});
		api.createProxyHost.mockRejectedValue(new Error("Internal Error"));
		api.getProxyHosts.mockResolvedValue([host(), created]);
		api.getProxyHost.mockResolvedValue(created);
		save();
		await waitFor(() => expect(router.state.location.pathname).toBe("/hosts/proxy/8"));
		expect(await screen.findByRole("alert")).toHaveTextContent("setting it up didn't finish");
		expect(screen.getByRole("combobox", { name: "Certificate" })).toHaveTextContent("other");
		expect(screen.getByRole("button", { name: "Save" })).toBeVisible();
	});

	it("turns off the DNS check that is stored on the host", async () => {
		const meta = { nginxOnline: true, dnsChallenge: true, dnsProvider: "cf", dnsProviderCredentials: "x" };
		api.getProxyHost.mockResolvedValue(host({ certificateId: 0, meta }));
		await show();
		fireEvent.click(screen.getByRole("radio", { name: "HTTPS" }));
		pick(screen.getByRole("combobox", { name: "Certificate" }), /^New/);
		expect(screen.getByRole("radio", { name: "DNS record" })).toBeChecked();
		fireEvent.click(screen.getByRole("radio", { name: "Visit on port 80" }));
		save();
		await screen.findByText("Saved");
		expect(api.updateProxyHost.mock.calls[0][0].meta).toEqual({ nginxOnline: true, dnsChallenge: false });
	});

	it("asks before leaving while a host is being added, and doesn't pull you back", async () => {
		await show("/hosts/proxy/new?add=notes.example.com+memos:5230");
		const answer = pending(api.createProxyHost);
		save();
		await act(() => router.navigate("/other"));
		const dialog = await screen.findByRole("alertdialog");
		expect(dialog).toHaveTextContent("Leave while this is being saved?");
		fireEvent.click(within(dialog).getByRole("button", { name: "Leave" }));
		expect(await screen.findByText("Other page")).toBeVisible();
		await answer(host({ id: 8 }));
		await waitFor(() => expect(client.isMutating() + client.isFetching()).toBe(0));
		expect(router.state.location.pathname).toBe("/other");
	});

	it("keeps DNS details and a confirmed list when the address changes", async () => {
		await show("/hosts/proxy/new?add=notes.ts.example.com+memos:5230");
		fireEvent.click(screen.getByRole("radio", { name: "DNS record" }));
		fireEvent.click(screen.getByRole("radio", { name: "tailnet" }));
		type(field(/address/i), "notes.example.com");
		expect(screen.getByRole("radio", { name: "DNS record" })).toBeChecked();
		expect(screen.getByRole("combobox", { name: "Certificate" })).toHaveTextContent("New Let's Encrypt");
		expect(screen.getByRole("radio", { name: "tailnet" })).toBeChecked();
	});

	it("doesn't call a connection encrypted when plain HTTP still works", async () => {
		api.getProxyHost.mockResolvedValue(host({ sslForced: false }));
		await show();
		expect(step(/connection/i)).toHaveTextContent("only encrypted over HTTPS");
		expect(screen.getByText(/passwords can be read/i)).toBeVisible();
		fireEvent.click(screen.getByRole("switch", { name: "Always use HTTPS" }));
		expect(screen.getByRole("region", { name: "The connection is encrypted" })).toBeVisible();
	});

	it("shows a problem at the path it belongs to, and never drops config", async () => {
		await show();
		click("Add a path");
		click("Add a path");
		const paths = () => screen.getAllByRole("textbox", { name: "Path" });
		type(paths()[1], "bad path");
		type(within(step(/paths go/)).getAllByRole("textbox", { name: "Host" })[1], "api");
		save();
		await waitFor(() => expect(paths()[1]).toBeInvalid());
		expect(paths()[0]).toBeValid();

		fireEvent.click(screen.getAllByRole("button", { name: /^Add nginx config for/ })[0]);
		type(field(/^Nginx config for$/), "proxy_read_timeout 1h;");
		type(paths()[1], "/api");
		expect(paths()[0]).toBeInvalid();
		save();
		expect(api.updateProxyHost).not.toHaveBeenCalled();
	});

	it("keeps the panel until the list is saved, and the edits behind it with the Back button", async () => {
		await show();
		click("New list");
		const panel = await screen.findByRole("dialog");
		type(within(panel).getByRole("textbox", { name: "Name" }), "f");
		fireEvent.click(within(panel).getByRole("button", { name: "Add an address" }));
		type(within(panel).getByRole("textbox", { name: "Address 1" }), "192.168.1.0/24");
		const answer = pending(api.createAccessList);
		fireEvent.click(within(panel).getByRole("button", { name: "Create list" }));
		fireEvent.click(within(panel).getByRole("button", { name: /close/i }));
		expect(screen.getByRole("dialog")).toBeVisible();
		await answer({ id: 3 });
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

		type(field("Host"), "edited");
		click("New list");
		type(within(await screen.findByRole("dialog")).getByRole("textbox", { name: "Name" }), "f");
		await act(() => router.navigate(-1));
		fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Close" }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		expect(router.state.location.pathname).toBe("/hosts/proxy/5");
		expect(field("Host")).toHaveValue("edited");
	});

	it("offers a login page where a list asks for logins, and only to admins", async () => {
		api.getProxyHost.mockResolvedValue(host({ cachingEnabled: true }));
		await show();
		fireEvent.click(screen.getByRole("switch", { name: "Ask with a login page" }));
		expect(screen.getByRole("switch", { name: "Cache assets" })).toBeDisabled();
		save();
		await screen.findByText("Saved");
		const [sent] = api.updateProxyHost.mock.calls[0];
		expect(sent).not.toHaveProperty("loginPage");
		expect(readLoginPage(sent.advancedConfig)).toEqual({ config: "", loginPage: true, loginList: 1 });
		expect(sent.cachingEnabled).toBe(false);
		fireEvent.click(screen.getByRole("radio", { name: "tailnet" }));
		expect(screen.queryByRole("switch", { name: "Ask with a login page" })).toBeNull();
		cleanup();

		api.getUser.mockResolvedValue({ id: 2, roles: [], permissions: { proxyHosts: "manage", accessLists: "view" } });
		await show();
		expect(screen.getByRole("switch", { name: "Ask with a login page" })).toBeDisabled();
	});

	it("keeps the login page out of the config field, and follows the list", async () => {
		api.getProxyHost.mockResolvedValue(host({ advancedConfig: writeLoginPage("proxy_read_timeout 1h;", 1) }));
		await show();
		expect(field(/^Nginx config$/)).toHaveValue("proxy_read_timeout 1h;");
		expect(screen.getByRole("switch", { name: "Ask with a login page" })).toBeChecked();
		expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
		type(field(/^Nginx config$/), "error_page 401 /own;");
		save();
		expect(screen.getByText(/already does something with logins/)).toBeVisible();
		// Without logins there is no login page to be in the way of
		fireEvent.click(screen.getByRole("radio", { name: "Public" }));
		expect(screen.queryByText(/already does something with logins/)).toBeNull();
		save();
		await waitFor(() => expect(api.updateProxyHost).toHaveBeenCalled());
		expect(api.updateProxyHost.mock.calls[0][0].advancedConfig).toBe("error_page 401 /own;");
	});

	it("notices when the login page asks for the wrong list", async () => {
		api.getProxyHost.mockResolvedValue(host({ advancedConfig: writeLoginPage("", 77) }));
		await show();
		expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
		click("Update the login page");
		save();
		await waitFor(() => expect(api.updateProxyHost).toHaveBeenCalled());
		expect(readLoginPage(api.updateProxyHost.mock.calls[0][0].advancedConfig).loginList).toBe(1);
	});

	it("says who has to sign in when an address is also enough", async () => {
		api.getAccessLists.mockResolvedValue([
			{ ...lists[1], ...lists[0], satisfyAny: true, clients: lists[1].clients },
		]);
		await show();
		expect(step(/access list/)).toHaveTextContent("Devices at an allowed address get straight in");
	});

	it("keeps the keyboard where it was when a button disappears", async () => {
		await show();
		click("Add a path");
		type(field("Path"), "/api");
		const remove = screen.getByRole("button", { name: "Remove path /api" });
		remove.focus();
		fireEvent.click(remove);
		await waitFor(() => expect(document.activeElement).toHaveAttribute("data-step", "extras"));
	});
});
