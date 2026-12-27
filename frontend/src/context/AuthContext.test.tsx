import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { getUsers } from "src/api/backend";
import AuthStore, { TOKEN_KEY } from "src/modules/AuthStore";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuthState } from "./AuthContext";

const api = vi.hoisted(() => ({ refreshToken: vi.fn(), getToken: vi.fn(), loginAsUser: vi.fn() }));
vi.mock("src/api/backend", async (original) => ({ ...(await original<object>()), ...api }));

const expires = "2100-01-01T00:00:00.000Z" as unknown as number;
const tokens = () => AuthStore.tokens.map(({ token }: { token: string }) => token);

let auth: ReturnType<typeof useAuthState>;
function Probe() {
	auth = useAuthState();
	return <p>{auth.authenticated ? "in" : "out"}</p>;
}
const show = (tokenRefreshInterval?: number) =>
	render(
		<QueryClientProvider client={new QueryClient()}>
			<AuthProvider tokenRefreshInterval={tokenRefreshInterval}>
				<Probe />
			</AuthProvider>
		</QueryClientProvider>,
	);

describe("AuthContext", () => {
	beforeEach(() => {
		AuthStore.clear();
		AuthStore.add({ token: "admin", expires });
		AuthStore.add({ token: "anna", expires });
	});

	afterEach(() => {
		cleanup();
		vi.restoreAllMocks();
		AuthStore.clear();
		vi.resetAllMocks();
	});

	it("keeps the way back to the own account when the session is renewed", async () => {
		api.refreshToken.mockResolvedValue({ token: "anna 2", expires });
		show(20);
		expect(auth.actingAs).toBe(true);
		await waitFor(() => expect(tokens()).toEqual(["admin", "anna 2"]));
	});

	it("doesn't put a renewed session in the place of another one", async () => {
		let answer: (value: unknown) => void = () => {};
		api.refreshToken.mockReturnValue(
			new Promise((resolve) => {
				answer = resolve;
			}),
		);
		show(20);
		await waitFor(() => expect(api.refreshToken).toHaveBeenCalled());
		AuthStore.drop();
		await act(async () => answer({ token: "anna 2", expires }));
		expect(tokens()).toEqual(["admin"]);
	});

	it("asks for the code after a new password", async () => {
		AuthStore.drop();
		api.getToken.mockResolvedValue({ requires2fa: true, challengeToken: "x" });
		show();
		await act(() => auth.login("a@example.com", "new password"));
		expect(screen.getByText("out")).toBeVisible();
		expect(auth.twoFactorChallenge).toEqual({ challengeToken: "x" });
		expect(tokens()).toEqual([]);
	});

	const page = () => screen.queryByText(/^(in|out)$/);
	const assign = () => vi.spyOn(window.location, "assign").mockImplementation(() => {});

	it("takes the page away before it goes on as someone else", async () => {
		const go = assign();
		api.loginAsUser.mockResolvedValue({ token: "ben", expires });
		show();
		await act(() => auth.loginAs(4));
		expect(page()).toBeNull();
		expect(go).toHaveBeenCalledWith("/");
		expect(tokens()).toEqual(["admin", "anna", "ben"]);
	});

	it("loads again when the browser brings back the page from before the switch", async () => {
		const reload = vi.spyOn(window.location, "reload").mockImplementation(() => {});
		vi.spyOn(window.location, "assign").mockImplementation(() => {});
		AuthStore.add({ token: "own", expires });
		show();
		const back = (persisted: boolean) =>
			act(() => {
				window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted }));
			});
		back(true);
		expect(reload).not.toHaveBeenCalled();
		api.loginAsUser.mockResolvedValue({ token: "other", expires });
		await act(() => auth.loginAs(2));
		back(false);
		expect(reload).not.toHaveBeenCalled();
		back(true);
		expect(reload).toHaveBeenCalledOnce();
	});

	it("goes back to the own account first, and signs out then", () => {
		const go = assign();
		show();
		act(() => auth.logout());
		expect(page()).toBeNull();
		expect(go).toHaveBeenCalledWith("/");
		expect(tokens()).toEqual(["admin"]);
		cleanup();
		show();
		act(() => auth.logout());
		expect(page()).toHaveTextContent("out");
	});

	it("notices that another tab went on as someone else", () => {
		assign();
		show();
		const changed = () => act(() => void window.dispatchEvent(new StorageEvent("storage", { key: TOKEN_KEY })));
		changed();
		expect(page()).toHaveTextContent("in");
		AuthStore.drop();
		changed();
		expect(page()).toBeNull();
	});

	it("goes back to the own account when the other one is turned off, and to the login page when that ends too", async () => {
		assign();
		const answer = (status: number, message: string) =>
			vi.stubGlobal(
				"fetch",
				vi.fn(async () => new Response(JSON.stringify({ error: { message } }), { status })),
			);
		answer(400, "User cannot be loaded for Token");
		show();
		// Two at once are still one session
		await act(async () => {
			await Promise.allSettled([getUsers(), getUsers()]);
		});
		expect(page()).toBeNull();
		expect(tokens()).toEqual(["admin"]);
		cleanup();

		answer(400, "Token has expired");
		show();
		await act(async () => {
			await Promise.allSettled([getUsers()]);
		});
		expect(page()).toHaveTextContent("out");
		vi.unstubAllGlobals();
	});

	it.each(['[{"error":{"code":429}}]', '{"token":"a"}', '[{"token":"a"}]', "[null]", "nonsense"])(
		"asks to sign in when what was saved makes no sense: %s",
		(saved) => {
			vi.spyOn(console, "error").mockImplementation(() => {});
			localStorage.setItem(TOKEN_KEY, saved);
			show();
			expect(screen.getByText("out")).toBeInTheDocument();
		},
	);

	it("gives an error the name it can be translated by", async () => {
		const error = { message: "Invalid", message_i18n: "error.invalid-auth" };
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => new Response(JSON.stringify({ error }), { status: 400 })),
		);
		await expect(getUsers()).rejects.toThrow("error.invalid-auth");
		vi.unstubAllGlobals();
	});
});
