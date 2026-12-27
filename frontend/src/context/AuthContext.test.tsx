import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import AuthStore from "src/modules/AuthStore";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuthState } from "./AuthContext";

const api = vi.hoisted(() => ({ refreshToken: vi.fn(), getToken: vi.fn() }));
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
		api.getToken.mockResolvedValue({ requires2fa: true, challengeToken: "x" });
		show();
		await act(() => auth.login("a@example.com", "new password"));
		expect(screen.getByText("out")).toBeVisible();
		expect(auth.twoFactorChallenge).toEqual({ challengeToken: "x" });
		expect(tokens()).toEqual([]);
	});
});
