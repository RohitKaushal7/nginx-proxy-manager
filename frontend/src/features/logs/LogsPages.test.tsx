import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import type { AuditLog, User } from "src/api/backend";
import { pick } from "src/components/ui/select.testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ActivityPage from "./ActivityPage";
import TrafficPage from "./TrafficPage";

const api = vi.hoisted(() => ({
	getProxyHosts: vi.fn(),
	getRedirectionHosts: vi.fn(),
	getStreams: vi.fn(),
	getDeadHosts: vi.fn(),
	getUser: vi.fn(),
	getLogSources: vi.fn(),
	getLogTail: vi.fn(),
	getAuditLogs: vi.fn(),
	getAccessLists: vi.fn(),
	getCertificates: vi.fn(),
	createAccessList: vi.fn(),
}));

vi.mock("src/api/backend", async (original) => ({ ...(await original<object>()), ...api }));

const visit = (status: number, uri: string, client: string, clock = "13:16:56") =>
	`[27/Dec/2026:${clock} +0000] - - ${status} - GET https photos.example.com "${uri}" [Client ${client}] [Length 1500] [Gzip -] [Sent-to immich] "Firefox" "-"`;

const entry = (id: number, data: Partial<AuditLog>) =>
	({
		id,
		createdOn: "2026-12-27 13:00:00",
		userId: 1,
		user: { name: "Anna" },
		objectType: "proxy-host",
		objectId: 5,
		action: "updated",
		meta: {},
		...data,
	}) as unknown as AuditLog;

let router: ReturnType<typeof createMemoryRouter>;
let client: QueryClient;
const show = async (path: string) => {
	client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	router = createMemoryRouter(
		[
			{ path: "/logs/traffic/:source?", element: <TrafficPage /> },
			{ path: "/logs/activity/:id?", element: <ActivityPage /> },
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
const rows = () => screen.queryAllByRole("button", { name: /GET|Info|Error/ }).map((row) => row.textContent);

beforeEach(() => {
	for (const list of [
		api.getProxyHosts,
		api.getRedirectionHosts,
		api.getStreams,
		api.getDeadHosts,
		api.getAccessLists,
	]) {
		list.mockResolvedValue([]);
	}
	api.getUser.mockResolvedValue({ id: 1, roles: ["admin"], permissions: {} } as unknown as User);
	api.getLogSources.mockResolvedValue({
		system: {},
		letsencrypt: {},
		hosts: {
			proxy: [
				{ id: 7, label: "wiki.example.com" },
				{ id: 5, label: "photos.example.com, www.example.com" },
			],
			redirection: [],
			dead: [],
			stream: [{ id: 2, label: "Port 25565 → 10.0.0.5:25565" }],
		},
	});
	api.getLogTail.mockResolvedValue({
		lines: [
			visit(200, "/", "192.168.1.20", "13:16:50"),
			visit(401, "/admin", "203.0.113.7"),
			visit(200, "/b", "203.0.113.7"),
		],
		size: 1500,
		truncated: false,
		exists: true,
	});
	api.getAccessLists.mockResolvedValue([{ id: 2, name: "family", items: [], clients: [] }]);
	api.getCertificates.mockResolvedValue([]);
});

afterEach(() => {
	cleanup();
	vi.resetAllMocks();
});

describe("TrafficPage", () => {
	it("starts with the first host, newest visit first", async () => {
		await show("/logs/traffic");
		expect(screen.getByRole("heading", { name: "photos.example.com" })).toBeVisible();
		expect(api.getLogTail).toHaveBeenCalledWith({
			type: "host",
			hostType: "proxy",
			hostId: 5,
			channel: "access",
			lines: 200,
		});
		expect(rows().map((row) => row?.match(/\d{3}GET \S+?(?=\d|$)/)?.[0])).toEqual([
			"200GET /b",
			"401GET /admin",
			"200GET /",
		]);
	});

	it("filters by what came of a visit, and by visitor", async () => {
		await show("/logs/traffic/proxy-5");
		fireEvent.click(screen.getByRole("radio", { name: /Asked to log in 1/ }));
		expect(rows()).toHaveLength(1);
		fireEvent.click(screen.getByRole("radio", { name: /All 3/ }));
		fireEvent.click(screen.getAllByRole("button", { name: /GET/ })[1]);
		expect(screen.getByText("https://photos.example.com/admin")).toBeVisible();
		expect(screen.getByText("Internet")).toBeVisible();
		fireEvent.click(screen.getByRole("button", { name: "Only this visitor" }));
		await waitFor(() => expect(rows()).toHaveLength(2));
		fireEvent.change(screen.getByRole("searchbox"), { target: { value: "nothing like it" } });
		expect(await screen.findByText(/Nothing here matches/)).toBeVisible();
	});

	it("says who a visitor is by name, finds them by it, and names one that has none", async () => {
		const office = { id: 8, name: "Office (address name)", items: [], proxyHostCount: 0 };
		const clients = [{ address: "203.0.113.0/24", directive: "allow" }];
		api.getAccessLists.mockResolvedValue([{ ...office, clients }]);
		await show("/logs/traffic/proxy-5");
		expect(rows().filter((row) => row?.includes("Office"))).toHaveLength(2);
		fireEvent.change(screen.getByRole("searchbox"), { target: { value: "offi" } });
		await waitFor(() => expect(rows()).toHaveLength(2));
		fireEvent.click(screen.getAllByRole("button", { name: /GET/ })[0]);
		expect(screen.queryByRole("button", { name: "Name this address" })).toBeNull();
		fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
		await waitFor(() => expect(rows()).toHaveLength(3));
		fireEvent.click(screen.getAllByRole("button", { name: /GET/ })[2]);
		fireEvent.click(screen.getByRole("button", { name: "Name this address" }));
		const sheet = within(await screen.findByRole("dialog"));
		expect(sheet.getByLabelText("Address 1")).toHaveValue("192.168.1.20");
		api.createAccessList.mockResolvedValue({ id: 9 });
		fireEvent.change(sheet.getByLabelText("Name"), { target: { value: "Laptop" } });
		fireEvent.click(sheet.getByRole("button", { name: "Save name" }));
		await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
		expect(api.createAccessList.mock.calls[0][0].name).toBe("Laptop (address name)");
	});

	it("shows the log of NPM itself, and only asks for the lines wanted", async () => {
		api.getLogTail.mockResolvedValue({ lines: ["2026-12-27T13:31:07.430Z ERROR   [Nginx] It broke"], size: 9 });
		await show("/logs/traffic/system");
		expect(screen.getByText("It broke")).toBeVisible();
		expect(screen.queryByRole("radio", { name: "Visits" })).toBeNull();
		pick(screen.getByRole("combobox", { name: "How much to look at" }), "1000 lines");
		await waitFor(() => expect(api.getLogTail).toHaveBeenLastCalledWith({ type: "system", lines: 1000 }));
	});

	it("names the logs it can't find", async () => {
		await show("/logs/traffic/proxy-99");
		expect(screen.getByRole("heading", { name: "Host 99" })).toBeVisible();
		cleanup();
		await show("/logs/traffic/etc-passwd");
		expect(screen.getByRole("alert")).toHaveTextContent("There is no such log");
	});

	it("says when a log doesn't load, and keeps what there was", async () => {
		await show("/logs/traffic/proxy-5");
		api.getLogTail.mockRejectedValue(new Error("Disk on fire"));
		client.setQueryDefaults(["log-tail"], { retry: false });
		fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
		expect(await screen.findByText("Disk on fire", undefined, { timeout: 4000 })).toBeVisible();
		expect(rows()).toHaveLength(3);
	});

	it("is only for admins", async () => {
		api.getUser.mockResolvedValue({ id: 2, roles: [], permissions: { proxyHosts: "manage" } } as unknown as User);
		await show("/logs/traffic");
		expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("You can't see this page");
		expect(api.getLogSources).not.toHaveBeenCalled();
	});
});

describe("ActivityPage", () => {
	it("calls a name for an address what it is", async () => {
		const meta = { name: "NetBird (address name)", clients: [] };
		api.getAuditLogs.mockResolvedValue([entry(1, { objectType: "access-list", action: "created", meta })]);
		await show("/logs/activity");
		expect(screen.getByRole("link", { name: /NetBird/ })).toHaveTextContent(/NetBird.*Named address/);
		expect(screen.queryByText(/address name/)).toBeNull();
	});

	beforeEach(() => {
		api.getAuditLogs.mockResolvedValue([
			entry(4, {
				objectType: "user",
				objectId: 3,
				meta: { name: "Ben", passwordChanged: true },
				user: undefined,
			}),
			entry(3, { meta: { domainNames: ["photos.example.com"], accessListId: 2, forwardPort: 2284 } }),
			entry(2, { objectType: "stream", objectId: 2, action: "deleted", meta: { incomingPort: 25565 } }),
			entry(1, {
				action: "created",
				meta: { domainNames: ["photos.example.com"], accessListId: 0, forwardPort: 2284 },
			}),
		]);
	});

	it("tells who did what", async () => {
		await show("/logs/activity");
		expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
			expect.stringContaining("Someone whose account is gone changed the password of Ben"),
			expect.stringContaining("Anna changed photos.example.com"),
			expect.stringContaining("Anna deleted 25565"),
			expect.stringContaining("Anna added photos.example.com"),
		]);
		fireEvent.change(screen.getByRole("textbox"), { target: { value: "anna stream" } });
		expect(screen.getAllByRole("listitem")).toHaveLength(1);
	});

	it("shows what changed, by name", async () => {
		await show("/logs/activity");
		fireEvent.click(screen.getByRole("link", { name: /Anna changed photos/ }));
		const panel = within(screen.getByRole("heading", { level: 1 }).closest("section") as HTMLElement);
		expect(panel.getAllByRole("listitem")).toHaveLength(1);
		expect(panel.getByRole("listitem")).toHaveTextContent(/Access listPublic/);
		expect(await panel.findByText("family")).toBeVisible();
		expect(panel.getByRole("link", { name: "Open" })).toHaveAttribute("href", "/hosts/proxy/5");
		fireEvent.click(panel.getByRole("button", { name: "Back" }));
		await waitFor(() => expect(router.state.location.pathname).toBe("/logs/activity"));
	});

	it("doesn't link to what is gone", async () => {
		await show("/logs/activity/2");
		expect(
			within(screen.getByRole("heading", { level: 1 }).closest("section") as HTMLElement).queryByRole("link", {
				name: "Open",
			}),
		).toBeNull();
	});
});
