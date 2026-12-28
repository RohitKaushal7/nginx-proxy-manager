import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import type { AccessList, ProxyHost, User } from "src/api/backend";
import { readLoginPage } from "src/features/hosts/lib/loginPage";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AccessPage from "./AccessPage";

const api = vi.hoisted(() => ({
	getUser: vi.fn(),
	getAccessLists: vi.fn(),
	getAccessList: vi.fn(),
	getProxyHosts: vi.fn(),
	getProxyHost: vi.fn(),
	updateProxyHost: vi.fn(),
	getRedirectionHosts: vi.fn(),
	getStreams: vi.fn(),
	getDeadHosts: vi.fn(),
	createAccessList: vi.fn(),
	updateAccessList: vi.fn(),
	deleteAccessList: vi.fn(),
}));

vi.mock("src/api/backend", async (original) => ({ ...(await original<object>()), ...api }));

const family = {
	id: 1,
	name: "family",
	satisfyAny: false,
	passAuth: false,
	proxyHostCount: 2,
	items: [
		{ id: 1, username: "anna", password: "", hint: "s***" },
		{ id: 2, username: "ben", password: "", hint: "s***" },
	],
	clients: [],
	owner: { id: 3, name: "Someone else" },
} as unknown as AccessList;
const tailnet = {
	id: 2,
	name: "tailnet",
	satisfyAny: false,
	passAuth: false,
	proxyHostCount: 0,
	items: [],
	clients: [{ id: 1, address: "100.64.0.0/10", directive: "allow" }],
	owner: { id: 1, name: "Me" },
} as unknown as AccessList;

const host = (data: object) =>
	({
		id: 5,
		domainNames: ["photos.example.com"],
		forwardScheme: "http",
		forwardHost: "immich",
		forwardPort: 2283,
		accessListId: 0,
		certificateId: 0,
		advancedConfig: "",
		locations: [],
		meta: { nginxOnline: true },
		enabled: true,
		...data,
	}) as unknown as ProxyHost;

let router: ReturnType<typeof createMemoryRouter>;
let client: QueryClient;
const show = async (path = "/access") => {
	client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	router = createMemoryRouter(
		[
			{ path: "/", element: <h1>Start</h1> },
			{ path: "/access/:id?", element: <AccessPage /> },
		],
		{ initialEntries: ["/", path], initialIndex: 1 },
	);
	render(
		<QueryClientProvider client={client}>
			<RouterProvider router={router} />
		</QueryClientProvider>,
	);
	await screen.findByRole("heading", { level: 1, hidden: true }, { timeout: 4000 });
	await waitFor(() => expect(client.isFetching()).toBe(0));
};
const card = (name: string) => within(screen.getByRole("region", { name }));
const panel = () => within(screen.getByRole("heading", { level: 1 }).closest("section") as HTMLElement);
const button = (name: string | RegExp) => panel().getByRole("button", { name });
const type = (name: string, value: string) => fireEvent.change(panel().getByLabelText(name), { target: { value } });
const at = () => router.state.location.pathname;

describe("AccessPage", () => {
	beforeEach(() => {
		api.getUser.mockResolvedValue({ id: 1, roles: ["admin"], permissions: {} } as unknown as User);
		api.getAccessLists.mockResolvedValue([tailnet, family]);
		api.getAccessList.mockImplementation(async (id: number) => (id === 1 ? family : tailnet));
		api.getProxyHosts.mockResolvedValue([
			host({ accessListId: 1 }),
			host({ id: 6, domainNames: ["wiki.example.com"], locations: [{ path: "/admin", accessListId: 2 }] }),
		]);
		for (const others of [api.getRedirectionHosts, api.getStreams, api.getDeadHosts]) {
			others.mockResolvedValue([]);
		}
		api.updateAccessList.mockResolvedValue({ id: 1 });
		api.createAccessList.mockResolvedValue({ id: 9 });
		api.deleteAccessList.mockResolvedValue(true);
	});

	afterEach(() => {
		cleanup();
		vi.resetAllMocks();
	});

	it("shows what visitors from each place get, and what is behind each list", async () => {
		await show();
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("1 of 2 hosts is behind an access list");
		const places = card("tailnet")
			.getAllByRole("listitem")
			.map((item) => item.textContent);
		expect(places.slice(0, 2)).toEqual(["InternetTurned away", "TailnetOpens"]);
		expect(
			card("tailnet")
				.getByText(/Also for some paths of/)
				.closest("p"),
		).toHaveTextContent("wiki.example.com");
		expect(card("family").getByText("anna")).toBeVisible();
		expect(card("family").getByRole("link", { name: /photos/ })).toHaveAttribute("href", "/hosts/proxy/5");
		expect(card("family").getByText(/one host you can't see/)).toBeVisible();
		expect(card("family").getByText(/added by Someone else/)).toBeVisible();
		expect(card("tailnet").queryByText(/added by/)).toBeNull();
	});

	it("finds a list by login, address or host", async () => {
		await show();
		const names = () => screen.queryAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
		for (const [text, found] of [
			["BEN", ["family"]],
			["100.64", ["tailnet", "Named addresses"]],
			["immich", ["family"]],
			["nothing", []],
		] as const) {
			fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
			expect(names()).toEqual(found);
		}
	});

	it("gives every host of a list a login page, and says where that failed", async () => {
		const hosts = [
			host({ accessListId: 1 }),
			host({ id: 7, domainNames: ["own.example.com"], accessListId: 1, advancedConfig: "error_page 401 /own;" }),
		];
		api.getProxyHosts.mockResolvedValue(hosts);
		api.getProxyHost.mockImplementation(async (id) => hosts.find((known) => known.id === id));
		await show();
		expect(card("tailnet").queryByText(/popup/)).toBeNull();
		fireEvent.click(card("family").getByRole("button", { name: "Use a login page on all" }));
		expect(api.updateProxyHost).not.toHaveBeenCalled();
		fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Turn on" }));
		expect(await card("family").findByRole("alert")).toHaveTextContent("Left out own.example.com");
		expect(api.updateProxyHost).toHaveBeenCalledTimes(1);
		expect(api.updateProxyHost.mock.calls[0][0]).toMatchObject({ id: 5, forwardHost: "immich", accessListId: 1 });
		expect(readLoginPage(api.updateProxyHost.mock.calls[0][0].advancedConfig).loginList).toBe(1);
	});

	it("puts a host back and stops when nginx refuses the login page", async () => {
		const [first, second] = [5, 7].map((id) =>
			host({
				id,
				domainNames: [`${id}.example.com`],
				accessListId: 1,
				advancedConfig: "include /x;",
				meta: { nginxOnline: false },
			}),
		);
		api.getProxyHosts.mockResolvedValue([first, second]);
		api.getProxyHost.mockResolvedValue(first);
		await show();
		fireEvent.click(card("family").getByRole("button", { name: "Use a login page on all" }));
		fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Turn on" }));
		expect(await card("family").findByRole("alert")).toHaveTextContent("nginx refused it for 5.example.com");
		const sent = api.updateProxyHost.mock.calls.map(([values]) => values);
		expect(sent.map(({ id }) => id)).toEqual([5, 5]);
		expect(sent[1].advancedConfig).toBe("include /x;");
	});

	it("keeps passwords that weren't touched", async () => {
		await show("/access/1");
		type("Password 2", "new secret");
		fireEvent.click(button("Add an address"));
		type("Address 1", " 192.168.1.0/24 ");
		fireEvent.click(button("Save"));
		expect(await screen.findByText("Saved")).toBeVisible();
		expect(api.updateAccessList).toHaveBeenCalledWith({
			id: 1,
			name: "family",
			satisfyAny: false,
			passAuth: false,
			items: [
				{ username: "anna", password: "" },
				{ username: "ben", password: "new secret" },
			],
			clients: [{ address: "192.168.1.0/24", directive: "allow" }],
		});
	});

	it("doesn't undo what someone else changed in the meantime", async () => {
		await show("/access/1");
		type("Name", "relatives");
		type("Password 1", "new secret");
		api.getAccessList.mockResolvedValue({
			...family,
			satisfyAny: true,
			items: [family.items?.[1], { id: 9, username: "eve", password: "" }],
			clients: [{ id: 3, address: "10.1.0.0/16", directive: "allow" }],
		});
		fireEvent.click(button("Save"));
		expect(await panel().findByRole("alert")).toHaveTextContent("someone else changed this list");
		expect(api.updateAccessList).not.toHaveBeenCalled();
		// Their rules are here to look at, and what was typed is too
		expect(panel().getByLabelText("Name")).toHaveValue("relatives");
		expect(panel().getByLabelText("Address 1")).toHaveValue("10.1.0.0/16");
		expect(panel().getByLabelText("Password 1")).toHaveValue("new secret");
		expect(panel().getByRole("switch", { name: "Either one is enough" })).toBeChecked();

		fireEvent.click(button("Save"));
		await waitFor(() => expect(api.updateAccessList).toHaveBeenCalled());
		expect(api.updateAccessList.mock.calls[0][0]).toMatchObject({
			name: "relatives",
			satisfyAny: true,
			items: [{ username: "anna" }, { username: "ben" }],
			clients: [{ address: "10.1.0.0/16", directive: "allow" }],
		});
	});

	it("doesn't save when it can't tell what the list looks like now", async () => {
		await show("/access/1");
		type("Name", "relatives");
		api.getAccessList.mockRejectedValue(new Error("Not Found"));
		fireEvent.click(button("Save"));
		expect(await panel().findByRole("alert")).toHaveTextContent("Not Found");
		expect(api.updateAccessList).not.toHaveBeenCalled();
	});

	it("doesn't let a renamed login disappear", async () => {
		await show("/access/1");
		type("Username 1", "anne");
		fireEvent.click(button("Save"));
		expect(panel().getByRole("alert")).toHaveTextContent('Enter the password again to rename "anna"');
		type("Password 1", "again");
		fireEvent.click(button("Save"));
		await waitFor(() => expect(api.updateAccessList).toHaveBeenCalled());
		expect(api.updateAccessList.mock.calls[0][0].items[0]).toEqual({ username: "anne", password: "again" });
	});

	it("shows who gets in while the rules change, and which rule is never used", async () => {
		await show("/access/2");
		const preview = () => within(panel().getByRole("region", { name: "Who gets in" }));
		expect(preview().getByRole("status")).toHaveTextContent("Only your tailnet");
		fireEvent.click(button("Add an address"));
		type("Address 2", "100.64.0.5");
		expect(panel().getByText(/Never used/)).toBeVisible();
		fireEvent.click(button("Move rule 2 up"));
		expect(panel().getByLabelText("Address 1")).toHaveValue("100.64.0.5");
		expect(panel().queryByText(/Never used/)).toBeNull();
		fireEvent.click(button("Add a login"));
		type("Username 1", "anna");
		expect(preview().getByRole("status")).toHaveTextContent("with a login");
		expect(api.updateAccessList).not.toHaveBeenCalled();
	});

	it("says which hosts become public before a list is deleted", async () => {
		await show("/access/1");
		fireEvent.click(button("Delete"));
		const question = within(screen.getByRole("alertdialog"));
		expect(question.getByText(/will get in/)).toHaveTextContent(
			"photos.example.com and one host you can't see have no other access list",
		);
		fireEvent.click(question.getByRole("button", { name: "Delete" }));
		await waitFor(() => expect(at()).toBe("/access"));
		expect(api.deleteAccessList).toHaveBeenCalledWith(1);
	});

	it("warns when a path has nothing else to guard it", async () => {
		await show("/access/2");
		fireEvent.click(button("Delete"));
		const question = within(screen.getByRole("alertdialog"));
		expect(question.getByText(/will get in there/)).toHaveTextContent("wiki.example.com/admin has no other");
		expect(question.queryByText(/No host uses it/)).toBeNull();
	});

	it("doesn't say that nothing changes when it can't know", async () => {
		api.getProxyHosts.mockRejectedValue(new Error("Database is locked"));
		await show("/access/2");
		fireEvent.click(button("Delete"));
		const question = within(screen.getByRole("alertdialog"));
		expect(question.getByText(/hosts or paths you can't see/)).toBeVisible();
		expect(question.queryByText(/No host uses it/)).toBeNull();
	});

	it("stays open until it is saved, so a problem can't get lost", async () => {
		let fail: (error: Error) => void = () => {};
		api.updateAccessList.mockReturnValue(
			new Promise((_, reject) => {
				fail = reject;
			}),
		);
		await show("/access/1");
		type("Name", "relatives");
		fireEvent.click(button("Save"));
		fireEvent.click(button("Back"));
		fireEvent.click(screen.getByRole("button", { name: "Stay" }));
		expect(at()).toBe("/access/1");
		await act(async () => fail(new Error("nginx refused it")));
		expect(panel().getByRole("alert")).toHaveTextContent("nginx refused it");
		expect(panel().getByLabelText("Name")).toHaveValue("relatives");
	});

	it("keeps edits when someone else deletes the list", async () => {
		await show("/access/1");
		type("Name", "relatives");
		api.getAccessLists.mockResolvedValue([tailnet]);
		await act(() => client.refetchQueries({ queryKey: ["access-lists"] }));
		expect(panel().getByLabelText("Name")).toHaveValue("relatives");
		expect(await panel().findByRole("alert")).toHaveTextContent("Someone deleted this list");
		expect(button("Save")).toBeDisabled();
	});

	it("doesn't say there are no lists when it can't know", async () => {
		api.getAccessLists.mockRejectedValue(new Error("Database is locked"));
		await show();
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Couldn't load the access lists");
		cleanup();
		api.getUser.mockResolvedValue({ id: 2, roles: [], permissions: { accessLists: "hidden" } });
		await show();
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("You can't see this page");
	});

	it("says so when an address leads nowhere", async () => {
		await show("/access/abc");
		expect(screen.getByRole("alert")).toHaveTextContent("doesn't exist any more");
	});

	it("makes a new list", async () => {
		await show("/access/new");
		type("Name", "friends");
		fireEvent.click(button("Create list"));
		expect(panel().getByRole("alert")).toHaveTextContent("Add at least one login or address.");
		fireEvent.click(button("Add a login"));
		type("Username 1", "cleo");
		type("Password 1", "secret");
		fireEvent.click(button("Create list"));
		await waitFor(() => expect(at()).toBe("/access/9"));
		expect(api.createAccessList.mock.calls[0][0]).toMatchObject({
			name: "friends",
			items: [{ username: "cleo", password: "secret" }],
		});
	});

	it("asks before losing changes, also with the Back button", async () => {
		await show("/access/1");
		type("Name", "relatives");
		await act(() => router.navigate(-1));
		expect(at()).toBe("/access/1");
		fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
		fireEvent.click(button("Back"));
		fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Close" }));
		await waitFor(() => expect(at()).toBe("/access"));
		expect(api.updateAccessList).not.toHaveBeenCalled();
	});

	it("shows the next one right away, but not over changes", async () => {
		await show("/access/1");
		const pick = (name: RegExp) => fireEvent.click(screen.getByRole("link", { name }));
		pick(/^tailnet/);
		await waitFor(() => expect(panel().getByLabelText("Name")).toHaveValue("tailnet"));
		expect(screen.getByRole("link", { name: /^tailnet/ })).toHaveAttribute("aria-current", "page");
		type("Name", "vpn");
		pick(/^family/);
		expect(screen.getByRole("alertdialog")).toHaveTextContent("Close without saving?");
		fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
		expect(panel().getByLabelText("Name")).toHaveValue("vpn");
		pick(/^family/);
		fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Close" }));
		await waitFor(() => expect(panel().getByLabelText("Name")).toHaveValue("family"));
		// However many were looked at, the browser goes back to where it came from
		await act(() => router.navigate(-1));
		expect(at()).toBe("/");
	});

	it("only shows the lists to those who can't change them", async () => {
		api.getUser.mockResolvedValue({ id: 2, roles: [], permissions: { accessLists: "view" } });
		await show("/access/1");
		expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
		expect(screen.queryByRole("link", { name: /Edit|New list/ })).toBeNull();
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("2 access lists");
		expect(card("family").getByText(/Used by 2 hosts you can't see/)).toBeVisible();
	});

	describe("named addresses", () => {
		const netbird = {
			id: 8,
			name: "NetBird (address name)",
			satisfyAny: false,
			passAuth: false,
			proxyHostCount: 0,
			items: [],
			clients: [{ id: 2, address: "100.106.0.0/16", directive: "allow" }],
		} as unknown as AccessList;
		const only = { ...tailnet, id: 3, name: "netbird-only", clients: netbird.clients } as AccessList;
		const names = () => within(screen.getByRole("region", { name: "Named addresses" }));

		it("keeps them apart from the lists, and uses them there", async () => {
			api.getAccessLists.mockResolvedValue([tailnet, only, netbird]);
			await show();
			expect(screen.queryByRole("region", { name: /address name/ })).toBeNull();
			expect(card("netbird-only").getByText("Only NetBird")).toBeVisible();
			expect(card("tailnet").getByText("Only your tailnet")).toBeVisible();
			expect(names().getByRole("link", { name: /NetBird/ })).toHaveTextContent("In netbird-only");
			expect(names().getByText("Built in")).toBeVisible();
			fireEvent.change(screen.getByLabelText(/Find a list/), { target: { value: "netb" } });
			expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual([
				"netbird-only",
				"Named addresses",
			]);
		});

		it("names an address from the list it is in", async () => {
			api.getAccessLists.mockResolvedValue([only]);
			api.createAccessList.mockResolvedValue({ id: 8 });
			await show();
			fireEvent.click(card("netbird-only").getByRole("link", { name: "Name 100.106.0.0/16" }));
			expect(await screen.findByRole("heading", { level: 1, name: "Name an address" })).toBeVisible();
			expect(panel().getByLabelText("Address 1")).toHaveValue("100.106.0.0/16");
			fireEvent.click(button("Save name"));
			expect(await panel().findByRole("alert")).toHaveTextContent("Give it a name");
			type("Name", " NetBird ");
			api.getAccessLists.mockResolvedValue([only, netbird]);
			fireEvent.click(button("Save name"));
			await waitFor(() => expect(at()).toBe("/access/8"));
			expect(api.createAccessList).toHaveBeenCalledWith({
				name: "NetBird (address name)",
				satisfyAny: false,
				passAuth: false,
				items: [],
				clients: [{ address: "100.106.0.0/16", directive: "allow" }],
			});
			expect(await screen.findByRole("heading", { level: 1, name: "NetBird" })).toBeVisible();
		});

		it("refuses what can't be a name", async () => {
			api.getAccessLists.mockResolvedValue([netbird]);
			await show("/access/new-name");
			for (const [name, address, problem] of [
				["netbird", "10.0.0.1", /already is a "netbird"/],
				["Home", "", /at least one address/],
				["Home", "home", /isn't an address/],
				["Home", "0.0.0.0/0", /every address there is/],
				["Home", "100.106.1.1/16", /already called NetBird/],
			] as const) {
				type("Name", name);
				type("Address 1", address);
				fireEvent.click(button("Save name"));
				expect(await panel().findByRole("alert")).toHaveTextContent(problem);
			}
			expect(api.createAccessList).not.toHaveBeenCalled();
		});

		it("never deletes or changes one that guards a host by now", async () => {
			api.getAccessLists.mockResolvedValue([netbird]);
			api.getAccessList.mockResolvedValue({ ...netbird, proxyHostCount: 1 });
			await show("/access/8");
			type("Address 1", "0.0.0.0/1");
			fireEvent.click(button("Save"));
			expect(await panel().findByRole("alert")).toHaveTextContent("a host uses this as its access list now");
			await waitFor(() => expect(button("Delete")).toBeEnabled());
			fireEvent.click(button("Delete"));
			fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));
			await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
			expect(api.updateAccessList).not.toHaveBeenCalled();
			expect(api.deleteAccessList).not.toHaveBeenCalled();
		});

		it("keeps what someone else changed in the meantime", async () => {
			api.getAccessLists.mockResolvedValue([netbird]);
			api.getAccessList.mockResolvedValue({ ...netbird, clients: tailnet.clients });
			await show("/access/8");
			type("Name", "Netbird VPN");
			fireEvent.click(button("Save"));
			expect(await panel().findByRole("alert")).toHaveTextContent("someone else changed this name");
			expect(panel().getByLabelText("Address 1")).toHaveValue("100.64.0.0/10");
			expect(panel().getByLabelText("Name")).toHaveValue("Netbird VPN");
			expect(api.updateAccessList).not.toHaveBeenCalled();
		});

		it("adds the addresses of a name to a list", async () => {
			api.getAccessLists.mockResolvedValue([netbird]);
			await show("/access/new");
			fireEvent.keyDown(button("Add by name"), { key: "Enter" });
			fireEvent.click(await screen.findByRole("menuitem", { name: /NetBird/ }));
			expect(panel().getByLabelText("Address 1")).toHaveValue("100.106.0.0/16");
			expect(panel().getByLabelText("Address 1")).toHaveAccessibleDescription("NetBird");
			expect(panel().getByText("Only NetBird")).toBeVisible();
		});
	});
});
