import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Login from "./Login";

const auth = vi.hoisted(() => ({
	login: vi.fn(),
	verifyTwoFactor: vi.fn(),
	cancelTwoFactor: vi.fn(),
	twoFactorChallenge: null as { challengeToken: string } | null,
}));
const toggleTheme = vi.hoisted(() => vi.fn());

vi.mock("src/context", () => ({ useAuthState: () => auth, useTheme: () => ({ theme: "dark", toggleTheme }) }));
vi.mock("src/hooks", () => ({
	useHealth: () => ({ data: { version: { major: 2, minor: 17, revision: 1 } } }),
}));

const fill = (label: string, value: string) => {
	(screen.getByLabelText(label) as HTMLInputElement).value = value;
};

describe("Login", () => {
	afterEach(() => {
		cleanup();
		vi.clearAllMocks();
		auth.twoFactorChallenge = null;
	});

	it("signs in and explains a refusal", async () => {
		auth.login.mockRejectedValue(new Error("error.invalid-auth"));
		render(<Login />);
		fill("Email address", "a@example.com");
		fill("Password", "secret123");
		screen.getByRole("button", { name: "Sign in" }).click();
		expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password");
		expect(auth.login).toHaveBeenCalledWith("a@example.com", "secret123");
	});

	it("asks for the two-factor code", async () => {
		auth.twoFactorChallenge = { challengeToken: "x" };
		render(<Login />);
		fill("Verification Code", "123456");
		screen.getByRole("button", { name: "Verify" }).click();
		await vi.waitFor(() => expect(auth.verifyTwoFactor).toHaveBeenCalledWith("123456"));
	});

	it("lets people change language and theme before signing in", () => {
		render(<Login />);
		expect(screen.getByRole("button", { name: "Language" })).toBeVisible();
		screen.getByRole("button", { name: "Use light theme" }).click();
		expect(toggleTheme).toHaveBeenCalled();
		expect(screen.getByText("v2.17.1")).toBeVisible();
	});
});
