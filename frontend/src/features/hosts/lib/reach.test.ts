import type { AccessList, ProxyHost } from "src/api/backend";
import { describe, expect, it } from "vitest";
import { parseRange } from "./address";
import { getPlaces, hostReach, listReach, type Place } from "./reach";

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

const at = (address: string): Place => ({ id: address, kind: "address", range: parseRange(address) ?? undefined });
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
		expect(listReach(list([["allow", "0.0.0.0/0"]]), internet)).toBe("open");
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

	it("is unknown, never open, when the list is missing", () => {
		expect(hostReach(host({ accessListId: 9 }), lists, internet)).toBe("unknown");
	});

	it("is set by custom config when the host defines its own location /", () => {
		const advancedConfig = "client_max_body_size 1g;\nlocation / {\n  proxy_pass http://app;\n}";
		expect(hostReach(host({ accessListId: 1, advancedConfig }), lists, internet)).toBe("custom");
		expect(hostReach(host({ advancedConfig: "location /api { return 200; }" }), lists, internet)).toBe("open");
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
