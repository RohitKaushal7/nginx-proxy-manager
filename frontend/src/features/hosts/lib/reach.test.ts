import type { AccessList, ProxyHost } from "src/api/backend";
import { describe, expect, it } from "vitest";
import { parseRange } from "./address";
import { getPlaces, hostReach, listReach, mainListId, type Place, placeOfAddress } from "./reach";

type Rule = [directive: "allow" | "deny", address: string];

const list = (rules: Rule[], logins = 0, extra: Partial<AccessList> = {}): AccessList => ({
	id: 1,
	ownerUserId: 1,
	name: "list",
	meta: {},
	satisfyAny: false,
	passAuth: false,
	clients: rules.map(([directive, address]) => ({ directive, address })),
	items: Array.from({ length: logins }, (_, i) => ({ username: `user${i}`, password: "" })),
	...extra,
});

const at = (address: string): Place => ({
	id: address,
	kind: "address",
	ranges: [parseRange(address)].filter((range) => range !== null),
});
const internet: Place = { id: "internet", kind: "internet" };
const lan = at("192.168.1.0/24");
const tailnet = at("100.64.0.0/10");

describe("listReach", () => {
	it("opens an access list without rules or logins", () => {
		expect(listReach(list([]), internet)).toBe("open");
	});

	it("asks everyone for a login when the list only has logins", () => {
		expect(listReach(list([], 2), internet)).toBe("login");
		expect(listReach(list([], 2), lan)).toBe("login");
	});

	it("lets in allowed addresses and nobody else", () => {
		const l = list([["allow", "192.168.1.0/24"]]);
		expect(listReach(l, lan)).toBe("open");
		expect(listReach(l, tailnet)).toBe("closed");
		expect(listReach(l, internet)).toBe("closed");
	});

	it("needs both with satisfy all", () => {
		const l = list([["allow", "192.168.1.0/24"]], 1);
		expect(listReach(l, lan)).toBe("login");
		expect(listReach(l, internet)).toBe("closed");
	});

	it("needs either with satisfy any", () => {
		const l = list([["allow", "192.168.1.0/24"]], 1, { satisfyAny: true });
		expect(listReach(l, lan)).toBe("open");
		expect(listReach(l, internet)).toBe("login");
	});

	it("says some devices when only part of the place is allowed", () => {
		expect(listReach(list([["allow", "100.90.0.80"]]), tailnet)).toBe("some");
		expect(listReach(list([["allow", "100.90.0.80"]], 1), tailnet)).toBe("some");
		expect(listReach(list([["allow", "100.90.0.80"]], 1, { satisfyAny: true }), tailnet)).toBe("some");
	});

	it("uses the first rule that matches", () => {
		const deny: Rule = ["deny", "192.168.1.5"];
		const allow: Rule = ["allow", "192.168.1.0/24"];
		expect(listReach(list([deny, allow]), lan)).toBe("some");
		expect(listReach(list([allow, deny]), lan)).toBe("open");
	});

	it("joins rules that cover the place together", () => {
		const l = list([
			["allow", "192.168.1.0/25"],
			["allow", "192.168.1.128/25"],
		]);
		expect(listReach(l, lan)).toBe("open");
	});

	it("lets nobody in with only deny rules, because NPM ends the list with deny all", () => {
		const l = list([["deny", "10.0.0.1"]]);
		expect(listReach(l, internet)).toBe("closed");
		expect(listReach(l, lan)).toBe("closed");
	});

	it("opens the internet with allow all", () => {
		const l = list([
			["deny", "10.0.0.1"],
			["allow", "all"],
		]);
		expect(listReach(l, internet)).toBe("open");
		expect(listReach(l, lan)).toBe("open");
		expect(listReach(l, at("10.0.0.0/24"))).toBe("some");
	});

	it("looks at IPv4 and IPv6 separately for the internet", () => {
		expect(listReach(list([["allow", "0.0.0.0/0"]]), internet)).toBe("some");
		expect(
			listReach(
				list([
					["deny", "::/0"],
					["allow", "0.0.0.0/0"],
				]),
				internet,
			),
		).toBe("some");
		expect(
			listReach(
				list([
					["allow", "0.0.0.0/0"],
					["allow", "::/0"],
				]),
				internet,
			),
		).toBe("open");
	});

	it("adds up large ranges for the internet", () => {
		const halves: Rule[] = [
			["allow", "0.0.0.0/1"],
			["allow", "128.0.0.0/1"],
			["allow", "2000::/3"],
		];
		expect(listReach(list(halves), internet)).toBe("open");
		expect(listReach(list(halves.slice(0, 1)), internet)).toBe("some");
		expect(listReach(list([["allow", "8.0.0.0/8"]]), internet)).toBe("closed");
	});

	it("doesn't call a tailnet closed when only its IPv6 range is allowed", () => {
		const v6 = list([["allow", "fd7a:115c:a1e0::/48"]]);
		const place = getPlaces([v6, list([["allow", "100.64.0.0/10"]])]).find((p) => p.kind === "tailnet") as Place;
		expect(listReach(v6, place)).toBe("some");
		expect(listReach(list([["allow", "100.64.0.0/10"]]), place)).toBe("open");
	});

	it("handles IPv6 and keeps it apart from IPv4", () => {
		const l = list([["allow", "2001:db8::/32"]]);
		expect(listReach(l, at("2001:db8:1::/48"))).toBe("open");
		expect(listReach(l, at("2001:db9::1"))).toBe("closed");
		expect(listReach(l, lan)).toBe("closed");
	});

	it("is unknown without the rules", () => {
		expect(listReach(undefined, internet)).toBe("unknown");
		expect(listReach({ ...list([]), clients: undefined }, internet)).toBe("unknown");
		expect(listReach({ ...list([]), items: undefined }, internet)).toBe("unknown");
	});
});

describe("getPlaces", () => {
	const kinds = (...lists: AccessList[]) => getPlaces(lists).map((p) => [p.kind, p.label]);

	it("always starts with the internet", () => {
		expect(kinds()).toEqual([["internet", undefined]]);
	});

	it("names the tailnet and a single private range", () => {
		expect(kinds(list([["allow", "192.168.1.0/24"]]), list([["allow", "100.64.0.0/10"]]))).toEqual([
			["internet", undefined],
			["local", undefined],
			["tailnet", undefined],
		]);
	});

	it("shows the addresses of several private ranges", () => {
		expect(
			kinds(
				list([
					["allow", "192.168.1.0/24"],
					["allow", "10.0.0.0/8"],
				]),
			),
		).toEqual([
			["internet", undefined],
			["address", "10.0.0.0/8"],
			["address", "192.168.1.0/24"],
		]);
	});

	it("only calls a real subnet the local network", () => {
		expect(kinds(list([["allow", "192.168.1.50"]]))).toContainEqual(["address", "192.168.1.50"]);
		expect(kinds(list([["allow", "192.168.1.48/30"]]))).toContainEqual(["address", "192.168.1.48/30"]);
		expect(kinds(list([["allow", "192.168.1.0/24"]]), list([["allow", "192.168.1.50"]]))).toEqual([
			["internet", undefined],
			["local", undefined],
			["address", "192.168.1.50"],
		]);
	});

	it("lists a range written in two ways once", () => {
		expect(kinds(list([["allow", "192.168.1.0/24"]]), list([["allow", "192.168.1.1/24"]]))).toEqual([
			["internet", undefined],
			["local", undefined],
		]);
	});

	it("shows other addresses as they are", () => {
		expect(kinds(list([["allow", "203.0.113.7"]]))).toContainEqual(["address", "203.0.113.7"]);
		expect(kinds(list([["allow", "100.90.0.80"]]))).toContainEqual(["address", "100.90.0.80"]);
	});

	it("ignores deny rules, all and duplicates", () => {
		const l = list([
			["deny", "10.0.0.1"],
			["allow", "all"],
			["allow", "0.0.0.0/0"],
			["allow", "192.168.1.0/24"],
		]);
		expect(kinds(l, l)).toHaveLength(2);
	});

	it("treats Tailscale's IPv4 and IPv6 ranges as one place", () => {
		expect(
			kinds(
				list([
					["allow", "fd7a:115c:a1e0::/48"],
					["allow", "100.64.0.0/10"],
				]),
			),
		).toEqual([
			["internet", undefined],
			["tailnet", undefined],
		]);
	});
});

describe("hostReach", () => {
	const host = (data: Partial<ProxyHost>) => ({ accessListId: 0, advancedConfig: "", ...data }) as ProxyHost;
	const lists = new Map([
		[1, list([["allow", "192.168.1.0/24"]])],
		[2, list([], 1, { id: 2 })],
	]);

	it("is open without an access list", () => {
		expect(hostReach(host({}), lists, internet)).toBe("open");
	});

	it("follows the access list", () => {
		expect(hostReach(host({ accessListId: 1 }), lists, internet)).toBe("closed");
		expect(hostReach(host({ accessListId: 1 }), lists, lan)).toBe("open");
	});

	it("counts the rules in the config of a path, which come before its list", () => {
		const path = (path: string) =>
			[{ path, advancedConfig: "allow all;", accessListId: 0 }] as ProxyHost["locations"];
		expect(hostReach(host({ accessListId: 1, locations: path("/") }), lists, internet)).toBe("custom");
		expect(hostReach(host({ accessListId: 1, locations: path("/api") }), lists, internet)).toBe("path");
	});

	it("is unknown, never open, when the list is missing", () => {
		expect(hostReach(host({ accessListId: 9 }), lists, internet)).toBe("unknown");
	});

	it("is set by custom config when the host defines its own location /", () => {
		const advancedConfig = "client_max_body_size 1g;\nlocation / {\n  proxy_pass http://app;\n}";
		expect(hostReach(host({ accessListId: 1, advancedConfig }), lists, internet)).toBe("custom");
		expect(hostReach(host({ advancedConfig: "location /api { return 200; }" }), lists, internet)).toBe("open");
	});

	it.each([
		"auth_request /authelia;",
		"client_max_body_size 1g; auth_basic 'Private';",
		"deny 10.0.0.1;",
		"include /snippets/auth.conf;",
		"if ($allowed_country = no) {\n  return 444;\n}",
	])("is set by custom config with %s", (advancedConfig) => {
		expect(hostReach(host({ advancedConfig }), lists, internet)).toBe("custom");
	});

	it.each([
		"client_max_body_size 1g;\nproxy_read_timeout 1h;",
		"# auth_request /authelia;",
		"location ~ /\\.ht { deny all; }",
		"add_header X-Note 'deny; allow';",
	])("doesn't mistake %s for access control", (advancedConfig) => {
		expect(hostReach(host({ advancedConfig }), lists, internet)).toBe("open");
	});

	describe("a location in the config, which NPM doesn't put the access list in", () => {
		const reach = (advancedConfig: string, accessListId = 1) =>
			hostReach(host({ accessListId, advancedConfig }), lists, internet);

		it.each([
			"location /api { proxy_pass http://app; }",
			"location ~ \\.php$ { fastcgi_pass app; }",
			"location = /health { return 200 'ok'; }",
			"location /a { if ($bad) { return 403; } proxy_pass http://app; }",
			"location /a { limit_except GET { deny all; } proxy_pass http://app; }",
			"location /a { satisfy any; deny all; auth_basic x; }",
			"location ~ [ { proxy_pass http://app; }",
		])("depends on the path with %s", (config) => {
			expect(reach(config)).toBe("path");
			expect(reach(config, 2)).toBe("path");
		});

		it.each([
			"location ~ ^/ { proxy_pass http://app; }",
			"location ~* .* { proxy_pass http://app; }",
			'location ~ "^/" { proxy_pass http://app; }',
			"location ^~ / { proxy_pass http://app; }",
			"access_by_lua_block { ngx.exit(403) }",
		])("is set by custom config with %s", (config) => {
			expect(reach(config)).toBe("custom");
		});

		it.each([
			"location ~ /\\.ht { deny all; }",
			"location /private { return 404; }",
			"location = /auth { internal; proxy_pass http://auth; }",
			"# location /api { proxy_pass http://app; }",
		])("stays closed with %s", (config) => {
			expect(reach(config)).toBe("closed");
		});

		it("finds what comes after quotes, escapes and variables", () => {
			const after = " location /api { proxy_pass http://app; }";
			expect(reach(`add_header X "a \\" b";${after}`)).toBe("path");
			expect(reach(`add_header X don't;${after}`)).toBe("path");
			expect(reach(`add_header X "\${host}";${after}`)).toBe("path");
			expect(reach(`set $a \${host}b;${after}`)).toBe("path");
		});

		it("keeps the list inside a custom path, unless there are other rules", () => {
			const within = (advancedConfig: string) =>
				hostReach(
					host({ accessListId: 1, locations: [{ path: "/x", advancedConfig, accessListId: 0 }] as any }),
					lists,
					internet,
				);
			expect(within("location /x/y { proxy_pass http://app; }")).toBe("closed");
			expect(within("location /x/y { allow all; }")).toBe("path");
			expect(within("location /x/y { deny all; }")).toBe("closed");
		});
	});

	it("uses the list of a custom path / for the whole host", () => {
		const locations = [{ path: "/", accessListId: 2 }] as ProxyHost["locations"];
		expect(hostReach(host({ locations }), lists, internet)).toBe("login");
		expect(mainListId(host({ locations }))).toBe(2);
		expect(mainListId(host({ accessListId: 1, locations: [{ path: "/", accessListId: 0 }] as any }))).toBe(1);
	});

	it("depends on the path when a path's own list gives another result", () => {
		const locations = [{ path: "/admin", accessListId: 2 }] as ProxyHost["locations"];
		expect(hostReach(host({ locations }), lists, internet)).toBe("path");
		expect(hostReach(host({ accessListId: 2, locations }), lists, internet)).toBe("login");
	});

	it("lets a path without a list inherit the host's", () => {
		const locations = [{ path: "/a", accessListId: 0 }, { path: "/b" }] as ProxyHost["locations"];
		expect(hostReach(host({ accessListId: 1, locations }), lists, internet)).toBe("closed");
	});
});

describe("placeOfAddress", () => {
	it.each([
		["203.0.113.7", "internet"],
		["2001:db8::1", "internet"],
		["192.168.1.20", "local"],
		["172.17.0.1", "local"],
		["fd12::1", "local"],
		["127.0.0.1", "local"],
		["100.101.1.2", "tailnet"],
		["fd7a:115c:a1e0::1", "tailnet"],
		["unix:", null],
	])("says %s is %s", (address, kind) => {
		expect(placeOfAddress(address)?.kind ?? null).toBe(kind);
	});
});
