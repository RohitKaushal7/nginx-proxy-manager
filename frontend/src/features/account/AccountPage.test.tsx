import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import type { User } from "src/api/backend";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AccountPage from "./AccountPage";

const api = vi.hoisted(() => ({
	getUser: vi.fn(),
	updateUser: vi.fn(),
	updateAuth: vi.fn(),
	get2FAStatus: vi.fn(),
	start2FASetup: vi.fn(),
	enable2FA: vi.fn(),
	disable2FA: vi.fn(),
	regenerateBackupCodes: vi.fn(),
}));
const auth = vi.hoisted(() => ({ login: vi.fn(), logout: vi.fn() }));

vi.mock("src/api/backend", async (original) => ({ ...(await original<object>()), ...api }));
vi.mock("src/context", async (original) => ({ ...(await original<object>()), useAuthState: () => auth }));

const me = {
	id: 3,
	name: "Anna Berg",
	nickname: "Anna",
	email: "anna@example.com",
	roles: [],
	permissions: { visibility: "all", proxyHosts: "view" },
} as unknown as User;

let router: ReturnType<typeof createMemoryRouter>;
const show = async () => {
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	router = createMemoryRouter(
		[
			{ path: "/", element: <h1>Start</h1> },
			{ path: "/account", element: <AccountPage /> },
		],
		{ initialEntries: ["/account"] },
	);
	render(
		<QueryClientProvider client={client}>
			<RouterProvider router={router} />
		</QueryClientProvider>,
	);
	await screen.findByRole("heading", { level: 1 });
	await waitFor(() => expect(client.isFetching()).toBe(0));
};
const type = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("AccountPage", () => {
	beforeEach(() => {
		api.getUser.mockResolvedValue(me);
		api.updateUser.mockResolvedValue(me);
		api.updateAuth.mockResolvedValue(true);
		api.get2FAStatus.mockResolvedValue({ enabled: false, backupCodesRemaining: 0 });
		api.start2FASetup.mockResolvedValue({ secret: "ABCDEFGH", otpauthUrl: "otpauth://totp/x?secret=ABCDEFGH" });
		api.enable2FA.mockResolvedValue({ backupCodes: ["AAAA1111", "BBBB2222"] });
		auth.login.mockResolvedValue(undefined);
	});

	afterEach(() => {
		cleanup();
		vi.resetAllMocks();
	});

	it("saves what changed about yourself", async () => {
		await show();
		type("Email address", "nope");
		click("Save");
		expect(screen.getByText(/Fill in an email address/)).toBeVisible();
		type("Email address", " anna@example.org ");
		click("Save");
		expect(await screen.findByText("Saved")).toBeVisible();
		expect(api.updateUser).toHaveBeenCalledTimes(1);
		expect(api.updateUser).toHaveBeenCalledWith({ id: 3, email: "anna@example.org" });
	});

	it("changes the password and stays signed in", async () => {
		await show();
		type("Current password", "the old one");
		type("New password", "short");
		click("Change the password");
		expect(screen.getByText(/needs 8 to 64/)).toBeVisible();
		type("New password", "long enough");
		click("Change the password");
		expect(await screen.findByText(/Changed\./)).toBeVisible();
		expect(api.updateAuth).toHaveBeenCalledWith("me", "long enough", "the old one");
		expect(auth.login).toHaveBeenCalledWith("anna@example.com", "long enough");
		expect(screen.getByLabelText("New password")).toHaveValue("");
	});

	it("explains a wrong password", async () => {
		api.updateAuth.mockRejectedValue(new Error("error.invalid-auth"));
		await show();
		type("Current password", "wrong");
		type("New password", "long enough");
		click("Change the password");
		expect(await screen.findByRole("alert")).toHaveTextContent("That isn't your current password.");
		expect(auth.login).not.toHaveBeenCalled();
	});

	it("sets up two-factor login, and minds the backup codes", async () => {
		await show();
		await screen.findByText("It's off.");
		click("Set it up");
		expect(await screen.findByText("ABCD EFGH")).toBeVisible();
		type("Then fill in the 6 digits the app shows", "123 456");
		api.get2FAStatus.mockResolvedValue({ enabled: true, backupCodesRemaining: 2 });
		click("Turn it on");
		expect(await screen.findByText("AAAA1111")).toBeVisible();
		expect(api.enable2FA).toHaveBeenCalledWith("me", "123456");

		act(() => void router.navigate("/"));
		expect(await screen.findByRole("alertdialog")).toHaveTextContent("Did you save your backup codes?");
		click("Stay");
		click("I've saved them");
		expect(await screen.findByText(/You have 2 backup codes left/)).toBeVisible();
		expect(screen.queryByText("AAAA1111")).toBeNull();
	});

	it("turns two-factor login off with a code", async () => {
		api.get2FAStatus.mockResolvedValue({ enabled: true, backupCodesRemaining: 0 });
		api.disable2FA.mockRejectedValueOnce(new Error("Invalid verification code")).mockResolvedValue(true);
		await show();
		await screen.findByText(/no backup codes left/);
		click("Turn it off");
		type("The 6 digits your app shows now", "111111");
		click("Turn it off");
		expect(await screen.findByRole("alert")).toHaveTextContent("Invalid verification code");
		api.get2FAStatus.mockResolvedValue({ enabled: false, backupCodesRemaining: 0 });
		type("The 6 digits your app shows now", "222222");
		click("Turn it off");
		expect(await screen.findByText("It's off.")).toBeVisible();
	});
});
