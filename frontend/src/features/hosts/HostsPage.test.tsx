import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import type { AccessList, ProxyHost, User } from "src/api/backend";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HostsPage from "./HostsPage";

const api = vi.hoisted(() => ({
	getUser: vi.fn(),
	getProxyHosts: vi.fn(),
	getRedirectionHosts: vi.fn(),
	getStreams: vi.fn(),
	getDeadHosts: vi.fn(),
	getAccessLists: vi.fn(),
}));

vi.mock("src/api/backend", async (original) => ({ ...(await original<object>()), ...api }));

const admin = { id: 1, roles: ["admin"], permissions: {} } as unknown as User;

const list = (id: number, name: string, addresses: string[], logins = 0) =>
	({
		id,
		name,
		satisfyAny: false,
		clients: addresses.map((address) => ({ address, directive: "allow" })),
		items: Array.from({ length: logins }, () => ({ username: "u", password: "" })),
	}) as unknown as AccessList;

const host = (id: number, name: string, accessListId = 0, data: Partial<ProxyHost> = {}) =>
	({
		id,
		domainNames: [`${name}.example.com`],
		forwardScheme: "http",
		forwardHost: name,
		forwardPort: 80,
		accessListId,
		accessList: accessListId ? { id: accessListId, name: `list ${accessListId}` } : null,
		advancedConfig: "",
		enabled: true,
		meta: { nginxOnline: true },
		locations: [],
		...data,
	}) as unknown as ProxyHost;

const show = () =>
	render(
		<QueryClientProvider client={new QueryClient()}>
			<RouterProvider router={createMemoryRouter([{ path: "*", element: <HostsPage /> }])} />
		</QueryClientProvider>,
	);

const group = (name: string | RegExp) => screen.findByRole("region", { name }, { timeout: 4000 });
const type = (text: string) => fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });

describe("HostsPage", () => {
	beforeEach(() => {
		api.getUser.mockResolvedValue(admin);
		api.getProxyHosts.mockResolvedValue([host(1, "blog"), host(2, "photos", 1), host(3, "admin", 2)]);
		api.getRedirectionHosts.mockResolvedValue([]);
		api.getStreams.mockResolvedValue([]);
		api.getDeadHosts.mockResolvedValue([]);
		api.getAccessLists.mockResolvedValue([list(1, "family", [], 2), list(2, "tailnet-only", ["100.64.0.0/10"])]);
	});

	afterEach(() => {
		cleanup();
		localStorage.clear();
		vi.clearAllMocks();
	});

	it("groups hosts by access list and says what happens to a visitor from the internet", async () => {
		show();
		expect(await group("Public")).toHaveTextContent("Opens");
		expect(await group("family")).toHaveTextContent("Asks for a login");
		expect(await group("tailnet-only")).toHaveTextContent("Turned away");
		expect(await group("tailnet-only")).toHaveTextContent("Only your tailnet");
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("From the internet, 1 of 3 hosts is open");
		expect(within(await group("family")).getByRole("link")).toHaveAttribute("href", "/hosts/proxy/2");
	});

	it("shows the view from another place", async () => {
		show();
		fireEvent.click(await screen.findByRole("button", { name: "Tailnet" }));
		expect(await group("tailnet-only")).toHaveTextContent("Opens");
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("On your tailnet, 2 of 3 hosts are open");
		expect(screen.getByRole("button", { name: "Tailnet" })).toHaveAttribute("aria-pressed", "true");
	});

	it("keeps three places in view, and the others behind a menu", async () => {
		const rules = ["100.64.0.0/10", "192.168.1.0/24", "203.0.113.7", "203.0.113.8"];
		api.getAccessLists.mockResolvedValue([list(1, "family", [], 2), list(2, "tailnet-only", rules)]);
		show();
		expect(await screen.findByRole("button", { name: "Local network" })).toBeVisible();
		expect(screen.getByRole("button", { name: "Tailnet" })).toBeVisible();
		fireEvent.keyDown(screen.getByRole("button", { name: "2 more places" }), { key: "Enter" });
		fireEvent.click(await screen.findByRole("menuitemradio", { name: "203.0.113.8" }));
		expect(await group("tailnet-only")).toHaveTextContent("Opens");
		expect(screen.getByRole("button", { name: "203.0.113.8, and other places" })).toBeVisible();
		fireEvent.click(screen.getByRole("button", { name: "Internet" }));
		expect(screen.getByRole("button", { name: "2 more places" })).toBeVisible();
	});

	it("names the places a list lets in", async () => {
		const rules = ["192.168.1.0/24", "100.64.0.0/10"];
		api.getAccessLists.mockResolvedValue([
			list(1, "both", rules, 1),
			{ ...list(2, "nobody", []), clients: [{ address: "10.0.0.1", directive: "deny" }] },
		]);
		show();
		expect(await group("both")).toHaveTextContent("Only your local network and your tailnet, with a login");
		expect(await group("nobody")).toHaveTextContent("Nobody gets in");
	});

	it("has no switch when no list limits addresses", async () => {
		api.getAccessLists.mockResolvedValue([list(1, "family", [], 2)]);
		show();
		await group("family");
		expect(screen.queryByRole("button", { name: "Internet" })).toBeNull();
	});

	it("shows the view from an address with a name", async () => {
		const name = list(8, "NetBird (address name)", ["100.106.0.0/16"]);
		api.getAccessLists.mockResolvedValue([list(1, "family", [], 2), list(2, "vpn", ["100.106.0.0/16"]), name]);
		show();
		fireEvent.click(await screen.findByRole("button", { name: "NetBird" }));
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("From NetBird, 2 of 3 hosts are open");
		expect(await group("vpn")).toHaveTextContent("Only NetBird");
		expect(await group("vpn")).toHaveTextContent("Opens");
	});

	it("finds hosts and clears the search", async () => {
		show();
		await group("Public");
		type("PHOTOS");
		expect(screen.getAllByRole("region")).toHaveLength(1);
		type("zzz");
		expect(screen.queryAllByRole("region")).toHaveLength(0);
		expect(screen.getByText(/no hosts match/i)).toBeVisible();
		type("");
		expect(screen.getAllByRole("region")).toHaveLength(3);
	});

	it("offers to add a host typed as one line, and keeps the map", async () => {
		show();
		await group("Public");
		type("git.example.com gitea:3000");
		const link = screen.getByRole("link", { name: /git\.example\.com/ });
		expect(link).toHaveAttribute("href", "/hosts/proxy/new?add=git.example.com+gitea%3A3000");
		expect(screen.getAllByRole("region")).toHaveLength(3);
	});

	it("does not offer adding to someone who can only look", async () => {
		api.getUser.mockResolvedValue({
			...admin,
			roles: [],
			permissions: { proxyHosts: "view", accessLists: "view" },
		});
		show();
		await group("Public");
		type("git.example.com gitea:3000");
		expect(screen.queryByRole("link", { name: /git\.example\.com/ })).toBeNull();
		expect(api.getStreams).not.toHaveBeenCalled();
	});

	it("never guesses when the rules are not available", async () => {
		api.getUser.mockResolvedValue({
			...admin,
			roles: [],
			permissions: { proxyHosts: "view", accessLists: "hidden" },
		});
		show();
		expect(await group("list 2")).toHaveTextContent("Rules hidden");
		expect(await group("Public")).toHaveTextContent("Opens");
		expect(screen.queryByRole("button", { name: "Internet" })).toBeNull();
		expect(api.getAccessLists).not.toHaveBeenCalled();
		expect(screen.queryByRole("alert")).toBeNull();
		expect(screen.getByText(/2 vary or can't be checked/)).toBeVisible();
	});

	it("still shows hosts when the access lists fail to load, and says so", async () => {
		api.getAccessLists.mockRejectedValue(new Error("Gateway timeout"));
		show();
		expect(await group("list 2")).toHaveTextContent("Rules hidden");
		expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load the access lists");
	});

	it("doesn't call a failed page empty", async () => {
		api.getUser.mockRejectedValue(new Error("Bad gateway"));
		show();
		expect(await screen.findByRole("alert", {}, { timeout: 4000 })).toHaveTextContent("Bad gateway");
		expect(screen.queryByText("No hosts yet")).toBeNull();
		api.getUser.mockResolvedValue(admin);
		fireEvent.click(screen.getByRole("button", { name: "Try again" }));
		expect(await group("Public")).toBeVisible();
	});

	it("doesn't promise everyone gets in when some addresses are blocked", async () => {
		api.getAccessLists.mockResolvedValue([
			list(1, "a", [], 1),
			{
				...list(2, "b", []),
				clients: [
					{ address: "192.168.0.0/16", directive: "deny" },
					{ address: "all", directive: "allow" },
				],
			},
		]);
		show();
		expect(await group("b")).toHaveTextContent("Anyone except blocked addresses");
	});

	it("shows a failed list of hosts with a way to retry, beside the ones that loaded", async () => {
		api.getStreams.mockRejectedValue(new Error("Database is locked"));
		show();
		const alert = await screen.findByRole("alert", {}, { timeout: 4000 });
		expect(alert).toHaveTextContent("Database is locked");
		expect(await group("Public")).toBeVisible();

		api.getStreams.mockResolvedValue([
			{
				id: 1,
				incomingPort: 5432,
				forwardingHost: "db",
				forwardingPort: 5432,
				enabled: true,
				meta: { nginxOnline: true },
			},
		]);
		fireEvent.click(within(alert).getByRole("button"));
		expect(await group("Streams")).toHaveTextContent("5432");
		await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
	});

	it("says what stands out about a host", async () => {
		api.getProxyHosts.mockResolvedValue([
			host(1, "off", 0, { enabled: false }),
			host(2, "broken", 0, { meta: { nginxOnline: false, nginxErr: "x" } }),
			host(3, "split", 0, { locations: [{ path: "/a", accessListId: 1 }] as ProxyHost["locations"] }),
			host(4, "own", 0, { advancedConfig: "location / { return 200; }" }),
			host(5, "plain", 0, { domainNames: ["plain.example.com", "x.example.com", "y.example.com"] }),
		]);
		show();
		const publicGroup = await group("Public");
		const tile = (name: RegExp) => within(publicGroup).getByRole("link", { name });
		expect(tile(/^off/)).toHaveTextContent("Off");
		expect(tile(/^broken/)).toHaveTextContent("Needs a fix");
		expect(tile(/^split/)).toHaveTextContent("Depends on the path");
		expect(tile(/^own/)).toHaveTextContent("Set by custom config");
		expect(tile(/^plain/)).toHaveTextContent("+2");
		expect(tile(/^plain/)).toHaveTextContent("plain:80");
		expect(screen.getByRole("link", { name: "1 needs a fix" })).toHaveAttribute("href", "/hosts/proxy/2");
	});

	it("shows whether a host uses HTTPS, and tells more when pointed at", async () => {
		api.getProxyHosts.mockResolvedValue([
			host(1, "blog", 0, { certificateId: 3, sslForced: true }),
			host(2, "photos", 1, {
				domainNames: ["photos.ts.example.com", "pics.example.com"],
				locations: [
					{ path: "/api", forwardScheme: "http", forwardHost: "api", forwardPort: 81 },
				] as ProxyHost["locations"],
			}),
			host(3, "broken", 0, { meta: { nginxOnline: false, nginxErr: "x" } }),
		]);
		show();
		const tile = async (name: RegExp, list = "Public") => within(await group(list)).getByRole("link", { name });
		expect(within(await tile(/^blog/)).getByRole("img", { name: "HTTPS" })).toBeVisible();
		expect(within(await tile(/^photos/, "family")).getByRole("img", { name: "HTTP only" })).toBeVisible();
		expect(await tile(/^photos/, "family")).toHaveTextContent("photos:80");

		fireEvent.focus(await tile(/^photos/, "family"));
		const card = (await screen.findByText("http://pics.example.com")).closest("[data-side]");
		expect(card).toHaveTextContent("http://photos.ts.example.com");
		const link = within(card as HTMLElement).getByRole("link", { name: "http://pics.example.com" });
		expect(link).toHaveAttribute("href", "http://pics.example.com");
		expect(link).toHaveAttribute("target", "_blank");
		expect(card).toHaveTextContent("/api → http://api:81");
		expect(card).toHaveTextContent("http://photos:80");
		expect(card).toHaveTextContent("family Anyone with a login");
		expect(within(card as HTMLElement).getByRole("img", { name: "Internet: Asks for a login" })).toBeVisible();

		fireEvent.focus(await tile(/^broken/));
		expect(await screen.findByText(/Open it to see why/)).toBeVisible();
	});

	it("shows hosts as rows with where each one goes, and remembers that", async () => {
		api.getProxyHosts.mockResolvedValue([
			host(1, "blog", 0, { certificateId: 3, sslForced: true }),
			host(2, "photos", 1, { certificateId: 3, sslForced: false, forwardHost: "immich", forwardPort: 2283 }),
		]);
		api.getStreams.mockResolvedValue([
			{ id: 1, incomingPort: 5432, forwardingHost: "db", forwardingPort: 5433, enabled: true, meta: {} },
		]);
		show();
		await group("Public");
		fireEvent.click(screen.getByRole("button", { name: "Rows" }));
		expect(await group("Public")).toHaveTextContent("https://blog.example.com");
		expect(await group("Public")).toHaveTextContent("http://blog:80");
		expect(await group("family")).toHaveTextContent("https://photos.example.comalso http");
		expect(await group("family")).toHaveTextContent("http://immich:2283");
		expect(await group("Streams")).toHaveTextContent("5432goes to db:5433Needs a fix");

		cleanup();
		show();
		await group("Public");
		expect(screen.getByRole("button", { name: "Rows" })).toHaveAttribute("aria-pressed", "true");
	});

	it("invites to add the first host", async () => {
		api.getProxyHosts.mockResolvedValue([]);
		show();
		expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("No hosts yet");
		expect(screen.getByRole("textbox")).toHaveFocus();
	});
});
