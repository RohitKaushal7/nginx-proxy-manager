import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import Router from "src/Router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { authState, health, me } = vi.hoisted(() => ({
	authState: { authenticated: true },
	health: { data: { status: "OK", setup: true } as object | undefined, isLoading: false, isError: false },
	me: { roles: ["admin"], permissions: {} as Record<string, string>, error: "" },
}));

vi.mock("src/context", () => ({ useAuthState: () => authState }));
vi.mock("src/hooks", () => ({
	useHealth: () => health,
	useUser: () => (me.error ? { error: new Error(me.error), refetch: vi.fn() } : { data: me, isLoading: false }),
}));
vi.mock("src/shell/AccountMenu", () => ({ AccountMenu: () => null }));
vi.mock("src/features/hosts/HostsPage", () => ({ default: () => <h1>Hosts</h1> }));
vi.mock("src/features/sign-in/Login", () => ({ default: () => <h1>Login</h1> }));

describe("Router", () => {
	beforeEach(() => {
		authState.authenticated = true;
		me.roles = ["admin"];
		me.permissions = {};
		me.error = "";
		Object.assign(health, { data: { status: "OK", setup: true }, isError: false });
		window.history.replaceState(null, "", "/");
	});

	afterEach(() => {
		cleanup();
		vi.restoreAllMocks();
	});

	it.each(["/login", "/login/", "/login?next=/users#form"])(
		"redirects an authenticated visit to %s to the hosts",
		async (path) => {
			window.history.replaceState(null, "", path);
			const replaceState = vi.spyOn(window.history, "replaceState");
			render(<Router />);

			expect(await screen.findByRole("heading", { name: "Hosts" })).toBeVisible();
			expect(window.location.pathname).toBe("/");
			expect(window.location.search).toBe("");
			expect(window.location.hash).toBe("");
			expect(replaceState).toHaveBeenCalledWith(expect.anything(), "", "/");
		},
	);

	it("shows the login form when signed out and redirects after sign-in", async () => {
		authState.authenticated = false;
		window.history.replaceState(null, "", "/login");
		const { rerender } = render(<Router />);

		expect(await screen.findByRole("heading", { name: "Login" })).toBeVisible();
		expect(window.location.pathname).toBe("/login");

		authState.authenticated = true;
		rerender(<Router />);

		expect(await screen.findByRole("heading", { name: "Hosts" })).toBeVisible();
		await waitFor(() => expect(window.location.pathname).toBe("/"));
	});

	it.each([
		["/nginx/proxy", "/"],
		["/nginx/redirection", "/"],
		["/nginx/stream", "/"],
		["/nginx/404", "/"],
		["/users", "/settings/users"],
		["/audit-log", "/logs/activity"],
	])("sends the old address %s to %s", async (from, to) => {
		window.history.replaceState(null, "", from);
		render(<Router />);
		await waitFor(() => expect(window.location.pathname).toBe(to));
	});

	it("keeps the page when the server goes away, because something can be typed there", async () => {
		health.isError = true;
		render(<Router />);
		expect(await screen.findByRole("heading", { name: "Hosts" })).toBeVisible();
		expect(screen.getByRole("status")).toHaveTextContent("Can't reach the server");
	});

	it("says that the server can't be reached when there is no page yet", async () => {
		Object.assign(health, { data: undefined, isError: true });
		render(<Router />);
		expect(await screen.findByRole("heading", { name: "Can't reach the server" })).toBeVisible();
	});

	it("offers to sign in again when the server can't tell who this is", async () => {
		me.error = "Internal Error";
		render(<Router />);
		expect(await screen.findByRole("heading", { name: "Couldn't load your account" })).toBeVisible();
		expect(screen.getByRole("link", { name: "Sign in again" })).toHaveAttribute("href", "/sign-out");
		expect(screen.queryByRole("heading", { name: "Hosts" })).toBeNull();
	});

	it("shows a not found page for unknown addresses", async () => {
		window.history.replaceState(null, "", "/unknown");
		render(<Router />);
		expect(await screen.findByRole("heading", { name: /not found/i })).toBeVisible();
		expect(window.location.pathname).toBe("/unknown");
	});

	it("only offers the pages the user may open", async () => {
		const links = () => screen.getAllByRole("link").map((link) => link.getAttribute("href"));
		const { unmount } = render(<Router />);
		await screen.findByRole("heading", { name: "Hosts" });
		expect(new Set(links())).toEqual(new Set(["/", "/certificates", "/access", "/logs", "/settings"]));
		unmount();

		me.roles = [];
		me.permissions = { proxyHosts: "view", certificates: "hidden", accessLists: "view" };
		render(<Router />);
		await screen.findByRole("heading", { name: "Hosts" });
		expect(new Set(links())).toEqual(new Set(["/", "/access"]));
	});
});
