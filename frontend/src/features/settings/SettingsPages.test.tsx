import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import type { ProxyHost, User } from "src/api/backend";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DefaultSitePage from "./DefaultSitePage";
import UsersPage from "./UsersPage";

const api = vi.hoisted(() => ({
	getUser: vi.fn(),
	getUsers: vi.fn(),
	getProxyHosts: vi.fn(),
	createUser: vi.fn(),
	updateUser: vi.fn(),
	updateAuth: vi.fn(),
	setPermissions: vi.fn(),
	deleteUser: vi.fn(),
	get2FAStatus: vi.fn(),
	getSetting: vi.fn(),
	updateSetting: vi.fn(),
}));
const auth = vi.hoisted(() => ({ loginAs: vi.fn() }));

vi.mock("src/api/backend", async (original) => ({ ...(await original<object>()), ...api }));
vi.mock("src/context", async (original) => ({ ...(await original<object>()), useAuthState: () => auth }));

const all = {
	proxyHosts: "manage",
	redirectionHosts: "manage",
	deadHosts: "manage",
	streams: "manage",
	accessLists: "manage",
	certificates: "manage",
};
const admin = {
	id: 1,
	name: "Rosa",
	nickname: "Rosa",
	email: "rosa@example.com",
	roles: ["admin"],
	isDisabled: false,
	permissions: { visibility: "all", ...all },
} as unknown as User;
const anna = {
	id: 3,
	name: "Anna Berg",
	nickname: "Anna",
	email: "anna@example.com",
	roles: [],
	isDisabled: false,
	permissions: { visibility: "user", ...all, streams: "hidden", certificates: "view", meta: { proxyHostIds: [] } },
} as unknown as User;

let router: ReturnType<typeof createMemoryRouter>;
let client: QueryClient;
const show = async (path: string) => {
	client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	router = createMemoryRouter(
		[
			{ path: "/account", element: <h1>Account</h1> },
			{ path: "/settings/users/:id?", element: <UsersPage /> },
			{ path: "/settings/default-site", element: <DefaultSitePage /> },
		],
		{ initialEntries: [path] },
	);
	render(
		<QueryClientProvider client={client}>
			<RouterProvider router={router} />
		</QueryClientProvider>,
	);
	await screen.findByRole("heading", { level: 1, hidden: true }, { timeout: 4000 });
	await waitFor(() => expect(client.isFetching()).toBe(0));
};
const type = (name: string, value: string) =>
	fireEvent.change(screen.getByLabelText(name, { selector: "input" }), { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const at = () => router.state.location.pathname;

beforeEach(() => {
	api.getUser.mockResolvedValue(admin);
	api.getUsers.mockResolvedValue([admin, anna]);
	api.getProxyHosts.mockResolvedValue([
		{ id: 5, ownerUserId: 1, domainNames: ["photos.example.com"], forwardHost: "immich", forwardPort: 2283 },
		{ id: 6, ownerUserId: 3, domainNames: ["anna.example.com"], forwardHost: "blog", forwardPort: 80 },
	] as unknown as ProxyHost[]);
	api.createUser.mockImplementation(async (user) => {
		const made = { ...anna, ...user, id: 9, permissions: { visibility: "user", ...all } };
		api.getUsers.mockResolvedValue([admin, anna, made]);
		return made;
	});
	for (const answer of [api.updateUser, api.updateAuth, api.setPermissions, api.deleteUser]) {
		answer.mockResolvedValue(true);
	}
	api.get2FAStatus.mockResolvedValue({ enabled: false, backupCodesRemaining: 0 });
	api.getSetting.mockResolvedValue({ id: "default-site", value: "congratulations", meta: {} });
	api.updateSetting.mockImplementation(async (setting) => setting);
});

afterEach(() => {
	cleanup();
	vi.resetAllMocks();
});

describe("UsersPage", () => {
	it("says who can sign in, and what they can do", async () => {
		await show("/settings/users");
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("2 people can sign in");
		const [first, second] = screen.getAllByRole("listitem");
		expect(first).toHaveTextContent(
			/Anna Berg.*Manages proxy hosts, redirects, pages, and access lists, and sees cert/,
		);
		expect(first).toHaveTextContent("Only what they add themselves.");
		expect(second).toHaveTextContent(/RosaYou.*Admin: sees and changes everything/);
		expect(within(second).getByRole("link")).toHaveAttribute("href", "/settings/users/1");
	});

	it("adds someone, and gives them what was picked before they can sign in", async () => {
		await show("/settings/users/new");
		click("Add");
		expect(screen.getByText("Fill in a name.")).toBeVisible();
		type("Name", "Ben Okri");
		type("Email address", "Ben@example.com");
		type("Password", "short");
		click("Add");
		expect(screen.getByText(/needs 8 to 64/)).toBeVisible();
		expect(api.createUser).not.toHaveBeenCalled();
		click("Make one up");
		const password = (screen.getByLabelText("Password", { selector: "input" }) as HTMLInputElement).value;
		expect(password).toHaveLength(20);

		fireEvent.click(
			within(screen.getByRole("radiogroup", { name: "Streams" })).getByRole("radio", { name: "Hidden" }),
		);
		fireEvent.click(screen.getByRole("checkbox", { name: /photos/ }));
		click("Add");
		await waitFor(() => expect(at()).toBe("/settings/users/9"));
		// NPM gives the permissions to the wrong user when the password comes along
		expect(api.createUser).toHaveBeenCalledWith({
			name: "Ben Okri",
			nickname: "Ben",
			email: "ben@example.com",
			roles: [],
			isDisabled: false,
		});
		expect(api.setPermissions).toHaveBeenCalledWith(9, {
			...all,
			streams: "hidden",
			visibility: "user",
			meta: { proxyHostIds: [5] },
		});
		expect(api.updateAuth).toHaveBeenCalledWith(9, password);
		expect(api.setPermissions.mock.invocationCallOrder[0]).toBeLessThan(api.updateAuth.mock.invocationCallOrder[0]);
	});

	it("goes on where it stopped when a part of it failed", async () => {
		api.updateAuth.mockRejectedValueOnce(new Error("No luck"));
		await show("/settings/users/new");
		type("Name", "Ben");
		type("Email address", "ben@example.com");
		type("Password", "long enough");
		click("Add");
		expect(await screen.findByRole("alert")).toHaveTextContent(/They were added, but.*No luck/);
		click("Add");
		await waitFor(() => expect(at()).toBe("/settings/users/9"));
		expect(api.createUser).toHaveBeenCalledTimes(1);
		expect(api.updateAuth).toHaveBeenCalledTimes(2);
	});

	it("doesn't close over a change that is only half saved", async () => {
		api.setPermissions.mockRejectedValue(new Error("No luck"));
		await show("/settings/users/3");
		const admin = screen.getByRole("switch", { name: "Admin" });
		fireEvent.click(admin);
		click("Save");
		expect(await screen.findByText("No luck")).toBeVisible();
		// The page looks like it did at first, but the server has an admin now
		fireEvent.click(admin);
		click("Save");
		expect(await screen.findByText("Saved")).toBeVisible();
		expect(api.updateUser).toHaveBeenLastCalledWith({ id: 3, roles: [] });
	});

	it("doesn't make a second user with the same address", async () => {
		await show("/settings/users/new");
		type("Name", "Another Anna");
		type("Email address", "ANNA@example.com");
		type("Password", "long enough");
		click("Add");
		expect(await screen.findByText(/address is there already/)).toBeVisible();
		expect(api.createUser).not.toHaveBeenCalled();
	});

	it("only sends what changed", async () => {
		await show("/settings/users/3");
		expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
		// Their own hosts are there anyway
		expect(screen.queryByRole("checkbox", { name: /anna/ })).toBeNull();
		fireEvent.click(screen.getByRole("switch", { name: "Admin" }));
		expect(screen.queryByRole("radiogroup", { name: "Streams" })).toBeNull();
		click("Save");
		expect(await screen.findByText("Saved")).toBeVisible();
		expect(api.updateUser).toHaveBeenCalledWith({ id: 3, roles: ["admin"] });
		expect(api.setPermissions.mock.calls[0][1].visibility).toBe("all");
		expect(api.updateAuth).not.toHaveBeenCalled();
	});

	it("keeps certificates in view while hosts need them", async () => {
		await show("/settings/users/3");
		const group = within(screen.getByRole("radiogroup", { name: "Certificates" }));
		expect(group.getByRole("radio", { name: "Hidden" })).toBeDisabled();
	});

	it("asks before it deletes someone, or loses changes", async () => {
		await show("/settings/users/3");
		type("Name", "Anna B");
		click("Back");
		expect(screen.getByRole("alertdialog")).toHaveTextContent("Close without saving?");
		fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Keep editing" }));
		click("Delete");
		expect(screen.getByRole("alertdialog")).toHaveTextContent(/Delete Anna Berg\?.*Their hosts.*stay/);
		fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }));
		await waitFor(() => expect(at()).toBe("/settings/users"));
		expect(api.deleteUser).toHaveBeenCalledWith(3);
	});

	it("uses NPM as someone else, once everything is saved", async () => {
		await show("/settings/users/3");
		type("Name", "Anna B");
		expect(screen.getByRole("button", { name: "Sign in" })).toBeDisabled();
		type("Name", "Anna Berg");
		click("Sign in");
		await waitFor(() => expect(auth.loginAs).toHaveBeenCalledWith(3));
	});

	it("shows your own account in its own way", async () => {
		await show("/settings/users/1");
		expect(screen.getByLabelText("Current password")).toBeVisible();
		expect(screen.queryByRole("switch", { name: "Admin" })).toBeNull();
		expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
	});

	it("is only for admins", async () => {
		api.getUser.mockResolvedValue({ ...anna });
		await show("/settings/users");
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("You can't see this page");
		expect(api.getUsers).not.toHaveBeenCalled();
	});
});

describe("DefaultSitePage", () => {
	const choose = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));

	it("says what visitors get, and saves another choice", async () => {
		await show("/settings/default-site");
		expect(screen.getByText("They see the welcome page of NPM")).toBeVisible();
		choose("No answer");
		expect(screen.getByText("The connection is closed without a word")).toBeVisible();
		click("Save");
		expect(await screen.findByText("Saved")).toBeVisible();
		expect(api.updateSetting).toHaveBeenCalledWith({
			id: "default-site",
			value: "444",
			meta: { redirect: "", html: "" },
		});
	});

	it("doesn't send an address that nginx would choke on", async () => {
		await show("/settings/default-site");
		choose("Send them on");
		click("Save");
		expect(screen.getByText("Fill in where to send them.")).toBeVisible();
		type("Where to", "https://example.com/;}");
		click("Save");
		expect(screen.getByText(/full web address/)).toBeVisible();
		expect(api.updateSetting).not.toHaveBeenCalled();
		type("Where to", "example.com/");
		fireEvent.blur(screen.getByLabelText("Where to"));
		expect(screen.getByLabelText("Where to")).toHaveValue("https://example.com");
		click("Save");
		await waitFor(() =>
			expect(api.updateSetting.mock.calls[0]?.[0].meta.redirect).toBe("https://example.com$request_uri"),
		);
	});

	it("explains the empty answer of NPM when nginx refuses it", async () => {
		api.updateSetting.mockRejectedValue(new SyntaxError("Unexpected end of JSON input"));
		await show("/settings/default-site");
		choose("Your own page");
		click("Save");
		expect(await screen.findByRole("alert")).toHaveTextContent(/nginx didn't accept that.*welcome page/);
		expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
	});

	it("starts and ends without changes", async () => {
		api.getSetting.mockResolvedValue({
			id: "default-site",
			value: "redirect",
			meta: { redirect: "https://a.example.com/$request_uri", html: "" },
		});
		await show("/settings/default-site");
		expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
		choose("Your own page");
		expect(screen.getByRole("button", { name: "Save" })).toBeVisible();
		choose("Send them on");
		expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
	});

	it("asks before it is left with changes", async () => {
		await show("/settings/default-site");
		choose("Not found");
		act(() => void router.navigate("/settings/users"));
		expect(await screen.findByRole("alertdialog")).toHaveTextContent("Leave without saving?");
		fireEvent.click(screen.getByRole("button", { name: "Leave" }));
		await waitFor(() => expect(at()).toBe("/settings/users"));
	});
});
