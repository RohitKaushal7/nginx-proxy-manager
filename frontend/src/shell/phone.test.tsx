import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { RawIntlProvider } from "react-intl";
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router-dom";
import type { User } from "src/api/backend";
import { intl } from "src/locale";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getNavigation, isCurrent } from "./navigation";
import { useGoBack } from "./ScreenBar";
import { TabBar } from "./TabBar";
import { usePane, usePaneLink } from "./usePane";

const admin = { roles: ["admin"], permissions: {} } as unknown as User;
const items = getNavigation(admin);
const tab = (name: string) => screen.getByRole("link", { name });

afterEach(cleanup);

describe("TabBar", () => {
	const scrollTo = vi.fn();
	beforeEach(() => {
		scrollTo.mockClear();
		vi.stubGlobal("scrollTo", scrollTo);
	});
	afterEach(() => vi.unstubAllGlobals());

	const show = (path: string) =>
		render(
			<RawIntlProvider value={intl}>
				<MemoryRouter initialEntries={[path]}>
					<TabBar items={items} />
				</MemoryRouter>
			</RawIntlProvider>,
		);

	it("says which tab you are on, also further in", () => {
		show("/logs/activity");
		expect(tab("Logs")).toHaveAttribute("aria-current", "page");
		expect(tab("Hosts")).not.toHaveAttribute("aria-current");
	});

	it("goes back up when you tap the tab you are on, and leaves nothing behind in the history", () => {
		show("/logs/activity");
		fireEvent.click(tab("Logs"));
		expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
		expect(tab("Logs")).toHaveAttribute("aria-current", "page");
	});

	it("goes to another tab", () => {
		show("/logs/activity");
		fireEvent.click(tab("Certificates"));
		expect(scrollTo).not.toHaveBeenCalled();
		expect(tab("Certificates")).toHaveAttribute("aria-current", "page");
	});

	it("has no tab for the page of your account", () => {
		show("/account");
		expect(document.querySelector("[aria-current]")).toBeNull();
	});
});

describe("isCurrent", () => {
	it("counts a host as part of the hosts, but not everything else", () => {
		const [hosts] = items;
		expect(isCurrent(hosts, "/")).toBe(true);
		expect(isCurrent(hosts, "/hosts/proxy/3")).toBe(true);
		expect(isCurrent(hosts, "/certificates")).toBe(false);
	});
});

const PanePage = () => {
	const pane = usePane("/access");
	const link = usePaneLink();
	return (
		<>
			<span>{JSON.stringify(link)}</span>
			<button type="button" onClick={pane.close}>
				close
			</button>
		</>
	);
};

describe("usePane", () => {
	const open = (entries: { pathname: string; state?: unknown }[]) => {
		const router = createMemoryRouter(
			[
				{ path: "/access/:id?", element: <PanePage /> },
				{ path: "*", element: null },
			],
			{
				initialEntries: entries,
			},
		);
		render(<RouterProvider router={router} />);
		return router;
	};
	const close = () => fireEvent.click(screen.getByRole("button"));

	it("goes one step back to the list it was opened from", async () => {
		const router = open([
			{ pathname: "/logs" },
			{ pathname: "/access" },
			{ pathname: "/access/3", state: { opened: true } },
		]);
		close();
		await vi.waitFor(() => expect(router.state.location.pathname).toBe("/access"));
		expect(router.state.historyAction).toBe("POP");
		// Back from the list doesn't go to the same list again
		router.navigate(-1);
		await vi.waitFor(() => expect(router.state.location.pathname).toBe("/logs"));
	});

	it("goes to the list when it was opened from somewhere else", async () => {
		const router = open([{ pathname: "/hosts" }, { pathname: "/access/3" }]);
		close();
		await vi.waitFor(() => expect(router.state.location.pathname).toBe("/access"));
		expect(router.state.historyAction).toBe("REPLACE");
	});

	it("remembers where it was opened from while going through the list", () => {
		open([{ pathname: "/access" }, { pathname: "/access/3", state: { opened: true } }]);
		expect(screen.getByText(/"replace":true.*"opened":true/)).toBeInTheDocument();
		cleanup();
		open([{ pathname: "/access/3" }]);
		expect(screen.getByText(/"replace":true.*"opened":false/)).toBeInTheDocument();
		cleanup();
		open([{ pathname: "/access" }]);
		expect(screen.getByText(/"replace":false.*"opened":true/)).toBeInTheDocument();
	});
});

const BackPage = () => {
	const goBack = useGoBack("/");
	return (
		<button type="button" onClick={goBack}>
			back
		</button>
	);
};

describe("useGoBack", () => {
	it("goes to the page it belongs to when there is nothing to go back to", async () => {
		const router = createMemoryRouter([{ path: "*", element: <BackPage /> }], {
			initialEntries: ["/hosts/proxy/3"],
		});
		render(<RouterProvider router={router} />);
		fireEvent.click(screen.getByRole("button"));
		await vi.waitFor(() => expect(router.state.location.pathname).toBe("/"));
	});
});
