import type { AccessList, DeadHost, ProxyHost, RedirectionHost, Stream } from "src/api/backend";
import { describe, expect, it } from "vitest";
import { buildGroups, countHosts, filterGroups } from "./groups";
import type { Place } from "./reach";

const proxy = (id: number, domain: string, data: Partial<ProxyHost> = {}) =>
	({
		id,
		domainNames: [domain],
		forwardScheme: "http",
		forwardHost: `app${id}`,
		forwardPort: 80,
		accessListId: 0,
		advancedConfig: "",
		enabled: true,
		meta: { nginxOnline: true },
		...data,
	}) as ProxyHost;

const list = (id: number, name: string, addresses: string[], logins: number, satisfyAny = false): AccessList => ({
	id,
	name,
	ownerUserId: 1,
	meta: { nginxOnline: true },
	satisfyAny,
	passAuth: false,
	clients: addresses.map((address) => ({ address, directive: "allow" })),
	items: Array.from({ length: logins }, () => ({ username: "u", password: "" })),
});

const lists = new Map(
	[
		list(1, "admin", ["100.64.0.0/10"], 1),
		list(2, "tailnet", ["100.64.0.0/10"], 0),
		list(3, "family", [], 2),
		list(4, "either", ["100.64.0.0/10"], 1, true),
		list(5, "empty", [], 0),
	].map((l) => [l.id as number, l]),
);

const none = { proxy: [], redirection: [], stream: [], dead: [] };
const internet: Place = { id: "internet", kind: "internet" };

describe("buildGroups", () => {
	it("orders groups from most open to most closed, then the other host types", () => {
		const groups = buildGroups(
			{
				proxy: [1, 2, 3, 4, 5, 9, 0].map((accessListId, i) =>
					proxy(i + 1, `h${i}.example.com`, { accessListId }),
				),
				redirection: [
					{
						id: 1,
						domainNames: ["old.example.com"],
						forwardScheme: "auto",
						forwardDomainName: "new.example.com",
						enabled: true,
						meta: { nginxOnline: true },
					},
				] as unknown as RedirectionHost[],
				stream: [
					{
						id: 1,
						incomingPort: 5432,
						forwardingHost: "db",
						forwardingPort: 5433,
						enabled: true,
						meta: { nginxOnline: true },
					},
				] as unknown as Stream[],
				dead: [
					{ id: 1, domainNames: ["gone.example.com"], enabled: true, meta: { nginxOnline: true } },
				] as unknown as DeadHost[],
			},
			lists,
		);
		expect(groups.map((g) => [g.kind, g.listName ?? "", g.tone, g.hidden])).toEqual([
			["public", "", "pub", false],
			["list", "empty", "pub", false],
			["list", "either", "pw", false],
			["list", "family", "pw", false],
			["list", "tailnet", "ip", false],
			["list", "admin", "ip", false],
			["list", "", "mute", true],
			["redirection", "", "pub", false],
			["stream", "", "pub", false],
			["dead", "", "pub", false],
		]);
		expect(groups[7].hosts[0]).toMatchObject({ name: "old", suffix: ".example.com", to: "new.example.com" });
		expect(groups[8].hosts[0]).toMatchObject({ name: "5432", suffix: "", to: "db:5433", href: "/hosts/stream/1" });
		expect(groups[9].hosts[0]).toMatchObject({ name: "gone", to: "Not found", href: "/hosts/dead/1" });
	});

	it("keeps the list name when only its rules are hidden", () => {
		const accessList = { id: 9, name: "someone-elses" } as AccessList;
		const [group] = buildGroups(
			{ ...none, proxy: [proxy(1, "a.example.com", { accessListId: 9, accessList })] },
			lists,
		);
		expect(group).toMatchObject({ kind: "list", listName: "someone-elses", hidden: true, tone: "mute" });
	});

	it("names hosts by their first label and sorts them", () => {
		const [group] = buildGroups(
			{
				...none,
				proxy: [
					proxy(1, "b.example.com", { domainNames: ["b.example.com", "c.example.com", "d.example.com"] }),
					proxy(2, "a.example.com"),
				],
			},
			lists,
		);
		expect(group.hosts.map((h) => [h.name, h.suffix, h.extra, h.to])).toEqual([
			["a", ".example.com", 0, "app2:80"],
			["b", ".example.com", 2, "app1:80"],
		]);
	});

	it("shows whole domains when the first label is shared or a wildcard", () => {
		const [group] = buildGroups(
			{
				...none,
				proxy: [
					proxy(1, "app.one.com"),
					proxy(2, "app.two.com"),
					proxy(3, "*.three.com"),
					proxy(4, "x.four.com"),
				],
			},
			lists,
		);
		expect(group.hosts.map((h) => h.name)).toEqual(["*.three.com", "app.one.com", "app.two.com", "x"]);
		expect(group.hosts.map((h) => h.spelled)).toEqual([true, true, true, false]);
	});

	it("groups a host by the list of its custom path /", () => {
		const locations = [{ path: "/", accessListId: 3 }] as ProxyHost["locations"];
		const [group] = buildGroups({ ...none, proxy: [proxy(1, "a.example.com", { locations })] }, lists);
		expect(group.listName).toBe("family");
	});

	it("copes with a host without domains", () => {
		const [group] = buildGroups({ ...none, proxy: [proxy(7, "", { domainNames: [] })] }, lists);
		expect(group.hosts[0]).toMatchObject({ name: "#7", suffix: "" });
	});
});

describe("what a redirect or 404 page really does", () => {
	it("says when its own config or code 300 changes that", () => {
		const site = { id: 1, domainNames: ["a.example.com"], enabled: true, meta: { nginxOnline: true } };
		const [redirects, dead] = buildGroups(
			{
				...none,
				redirection: [
					{ ...site, forwardScheme: "auto", forwardDomainName: "b.example.com", forwardHttpCode: 300 },
				] as unknown as RedirectionHost[],
				dead: [{ ...site, advancedConfig: "return 302 https://x.example.com;" }] as unknown as DeadHost[],
			},
			lists,
		);
		expect(redirects.hosts[0].exception).toBe("ui.host.no-redirect");
		expect(dead.hosts[0].exception).toBe("ui.host.custom");
	});
});

describe("filterGroups", () => {
	const groups = buildGroups(
		{
			...none,
			proxy: [
				proxy(1, "photos.example.com", { forwardHost: "immich" }),
				proxy(2, "docs.example.com", { accessListId: 3 }),
			],
		},
		lists,
	);
	const names = (query: string) => filterGroups(groups, query).flatMap((g) => g.hosts.map((h) => h.name));

	it("matches domain, destination and list name, ignoring case", () => {
		expect(names("PHOTOS.ex")).toEqual(["photos"]);
		expect(names("immich:80")).toEqual(["photos"]);
		expect(names(" family ")).toEqual(["docs"]);
	});

	it("drops empty groups and keeps everything without a query", () => {
		expect(filterGroups(groups, "nothing")).toEqual([]);
		expect(filterGroups(groups, "  ")).toHaveLength(2);
	});
});

describe("countHosts", () => {
	it("puts each proxy host in one count, and broken hosts of any type in broken", () => {
		const groups = buildGroups(
			{
				...none,
				proxy: [
					proxy(1, "a.com"),
					proxy(2, "b.com", { accessListId: 3 }),
					proxy(3, "c.com", { accessListId: 2 }),
					proxy(4, "d.com", { accessListId: 9 }),
					proxy(5, "e.com", { enabled: false, meta: { nginxOnline: false } }),
					proxy(6, "f.com", { meta: { nginxOnline: false, nginxErr: "bad" } }),
					proxy(7, "g.com", { meta: {} }),
				],
				stream: [
					{
						id: 1,
						incomingPort: 1,
						forwardingHost: "x",
						forwardingPort: 2,
						enabled: true,
						meta: { nginxOnline: false },
					},
				] as unknown as Stream[],
			},
			lists,
		);
		expect(countHosts(groups, lists, internet)).toEqual({
			total: 7,
			open: 1,
			login: 1,
			closed: 1,
			unclear: 1,
			off: 1,
			broken: 3,
		});
	});
});
