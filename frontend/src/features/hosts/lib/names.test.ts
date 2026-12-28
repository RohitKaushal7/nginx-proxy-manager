import type { AccessList, ProxyHost } from "src/api/backend";
import { describe, expect, it } from "vitest";
import { aboutList } from "../describe";
import { describeList } from "./groups";
import { type AddressName, readName, splitNames, toStoredName } from "./names";
import { getPlaces, listReach, placeOfAddress, placeOfRange } from "./reach";

const list = (id: number, name: string, addresses: string[], extra: Partial<AccessList> = {}) =>
	({
		id,
		name,
		satisfyAny: false,
		passAuth: false,
		proxyHostCount: 0,
		items: [],
		clients: addresses.map((address) => ({ address, directive: "allow" })),
		...extra,
	}) as unknown as AccessList;
const stored = (id: number, name: string, addresses: string[], extra?: Partial<AccessList>) =>
	list(id, toStoredName(name), addresses, extra);
const named = (id: number, name: string, ...addresses: string[]) =>
	readName(stored(id, name, addresses)) as AddressName;

const netbird = named(8, "NetBird", "100.106.0.0/16");
const phone = named(9, "My phone", "100.106.3.4");
const about = (one: AccessList, others: AccessList[], names: AddressName[]) =>
	aboutList({ ...describeList(one), list: one }, getPlaces([one, ...others], names)).data?.places;

describe("splitNames", () => {
	it("keeps names out of the lists", () => {
		const { lists, names } = splitNames([list(1, "family", []), stored(8, "NetBird", ["100.106.0.0/16"])], []);
		expect(lists.map(({ id }) => id)).toEqual([1]);
		expect(names.map(({ name, inUse }) => [name, inUse])).toEqual([["NetBird", false]]);
	});

	it("shows one that guards a host as the access list it is", () => {
		const byCount = stored(8, "NetBird", ["100.106.0.0/16"], { proxyHostCount: 1 });
		const byPath = stored(9, "Home", ["192.168.1.0/24"]);
		const host = { id: 5, accessListId: 0, locations: [{ path: "/a", accessListId: 9 }] } as unknown as ProxyHost;
		const { lists, names } = splitNames([byCount, byPath], [host]);
		expect(lists).toEqual([byCount, byPath]);
		expect(names.every(({ inUse }) => inUse)).toBe(true);
	});

	it("doesn't take a list that does more for a name", () => {
		const login = { items: [{ username: "anna", password: "" }] } as Partial<AccessList>;
		const deny = { clients: [{ address: "10.0.0.1", directive: "deny" }] } as Partial<AccessList>;
		for (const other of [
			stored(1, "a", ["10.0.0.1"], login),
			stored(1, "a", [], deny),
			stored(1, "a", []),
			stored(1, "a", ["all"]),
			stored(1, "a", ["10.0.0.1"], { items: undefined }),
			stored(1, "a", ["10.0.0.1"], { clients: undefined }),
			list(1, " (address name)", ["10.0.0.1"]),
			list(1, "a", ["10.0.0.1"]),
		]) {
			expect(readName(other)).toBeNull();
			expect(splitNames([other], []).lists).toEqual([other]);
		}
	});
});

describe("places with names", () => {
	it("has a place for every name, instead of its bare address", () => {
		const places = getPlaces([list(1, "a", ["100.106.0.0/16", "100.64.0.0/10"])], [netbird, phone]);
		expect(places.map(({ kind, label }) => label ?? kind)).toEqual(["internet", "tailnet", "NetBird", "My phone"]);
	});

	it("lets another name take the place of the tailnet", () => {
		const own = named(7, "Tailscale", "100.64.0.0/10", "fd7a:115c:a1e0::/48");
		const places = getPlaces([list(1, "a", ["100.64.0.0/10"])], [own]);
		expect(places.map(({ kind, label }) => label ?? kind)).toEqual(["internet", "Tailscale"]);
	});

	it("depends on the device when only some of its addresses get in", () => {
		const office = named(7, "Office", "10.1.0.0/16", "10.2.0.0/16");
		const place = getPlaces([], [office])[1];
		expect(listReach(list(1, "a", ["10.1.0.0/16"]), place)).toBe("some");
		expect(listReach(list(1, "a", ["10.2.0.0/16"]), place)).toBe("some");
		expect(listReach(list(1, "a", ["10.0.0.0/8"]), place)).toBe("open");
		expect(listReach(list(1, "a", ["10.3.0.0/16"]), place)).toBe("closed");
	});

	it("finds the closest name of a visitor", () => {
		const names = [netbird, phone];
		const nameOf = (address: string) => {
			const place = placeOfAddress(address, names);
			return place?.label ?? place?.kind;
		};
		expect(nameOf("100.106.3.4")).toBe("My phone");
		expect(nameOf("100.106.3.5")).toBe("NetBird");
		expect(nameOf("100.107.0.1")).toBe("tailnet");
		expect(nameOf("203.0.113.7")).toBe("internet");
	});

	it("only names a rule for exactly that range", () => {
		expect(placeOfRange("100.106.7.7/16", [netbird])?.label).toBe("NetBird");
		expect(placeOfRange("100.106.0.0/17", [netbird])).toBeNull();
		expect(placeOfRange("100.64.0.0/10", [netbird])?.kind).toBe("tailnet");
		expect(placeOfRange("all", [netbird])).toBeNull();
	});
});

describe("who gets in, with places inside each other", () => {
	const tailnetOnly = list(1, "tailnet", ["100.64.0.0/10"]);
	const netbirdOnly = list(2, "netbird", ["100.106.0.0/16"]);

	it("doesn't promise the tailnet for a part of it", () => {
		expect(about(netbirdOnly, [tailnetOnly], [netbird])).toBe("NetBird");
		expect(about(netbirdOnly, [tailnetOnly], [])).toBe("100.106.0.0/16");
	});

	it("doesn't repeat what is inside a place that is let in", () => {
		expect(about(tailnetOnly, [netbirdOnly], [netbird, phone])).toBe("your tailnet");
	});

	it("names both when they are apart", () => {
		const both = list(3, "both", ["100.106.0.0/16", "192.168.1.0/24"]);
		expect(about(both, [], [netbird])).toBe("your local network and NetBird");
	});
});
