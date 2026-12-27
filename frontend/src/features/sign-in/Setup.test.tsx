import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Setup from "./Setup";

const createUser = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({ login: vi.fn() }));

vi.mock("src/api/backend", async (original) => ({ ...(await original<object>()), createUser }));
vi.mock("src/context", () => ({
	useAuthState: () => auth,
	useTheme: () => ({ theme: "dark", toggleTheme: () => {} }),
}));
vi.mock("src/hooks", () => ({ useHealth: () => ({}) }));

const type = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } });
const start = () => fireEvent.click(screen.getByRole("button", { name: "Get started" }));

describe("Setup", () => {
	afterEach(() => {
		cleanup();
		vi.resetAllMocks();
	});

	it("makes the first account and signs in with it, once", async () => {
		createUser.mockResolvedValue({ id: 1 });
		auth.login.mockRejectedValueOnce(new Error("Try again")).mockResolvedValue(undefined);
		const client = new QueryClient();
		const refetch = vi.spyOn(client, "refetchQueries");
		render(
			<QueryClientProvider client={client}>
				<Setup />
			</QueryClientProvider>,
		);
		type("Your name", " Rosa Diaz ");
		type("Email address", "Rosa@example.com");
		type("Password", "long enough");
		start();
		expect(await screen.findByRole("alert")).toHaveTextContent("Try again");
		start();
		await waitFor(() => expect(refetch).toHaveBeenCalledWith({ queryKey: ["health"] }));
		expect(auth.login).toHaveBeenLastCalledWith("rosa@example.com", "long enough");
		expect(createUser).toHaveBeenCalledTimes(1);
		expect(createUser).toHaveBeenCalledWith(
			{
				name: "Rosa Diaz",
				nickname: "Rosa",
				email: "rosa@example.com",
				auth: { type: "password", secret: "long enough" },
			},
			true,
		);
	});
});
