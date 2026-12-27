import type { AccessList, ProxyHost } from "src/api/backend";
import { getPlaces } from "src/features/hosts/lib/reach";
import { describe, expect, it } from "vitest";
import { reachByPlace, unusedRules, usesOfList } from "./lists";

const allow = (address: string) => ({ address, directive: "allow" as const });
const deny = (address: string) => ({ address, directive: "deny" as const });

describe("unusedRules", () => {
	it("finds rules that an earlier one already decides", () => {
		expect([...unusedRules([deny("192.168.1.0/24"), allow("192.168.1.5"), allow("10.0.0.0/8")])]).toEqual([1]);
		expect([...unusedRules([allow("192.168.1.5"), deny("192.168.1.0/24")])]).toEqual([]);
	});

	it("adds up several rules, and knows that nothing comes after all", () => {
		expect([...unusedRules([allow("10.0.0.0/25"), allow("10.0.0.128/25"), deny("10.0.0.0/24")])]).toEqual([2]);
		expect([...unusedRules([deny("all"), allow("fd00::1"), allow("all")])]).toEqual([1, 2]);
	});

	it("leaves alone what isn't an address yet", () => {
		expect([...unusedRules([allow(""), allow("192.168."), allow("192.168.1.1")])]).toEqual([]);
	});
});

const list = (id: number, addresses: string[]) =>
	({ id, name: `list ${id}`, items: [], clients: addresses.map(allow) }) as unknown as AccessList;

describe("reachByPlace", () => {
	it("shows every place while there are only a few", () => {
		const lists = [list(1, ["100.64.0.0/10"]), list(2, ["192.168.1.0/24"])];
		expect(reachByPlace(lists[0], getPlaces(lists)).map(({ place, reach }) => [place.id, reach])).toEqual([
			["internet", "closed"],
			["192.168.1.0/24", "closed"],
			["tailnet", "open"],
		]);
	});

	it("leaves out places that are no different from the internet when there are many", () => {
		const lists = [1, 2, 3, 4, 5].map((id) => list(id, [`203.0.113.${id}`]));
		expect(reachByPlace(lists[2], getPlaces(lists)).map(({ place }) => place.id)).toEqual([
			"internet",
			"203.0.113.3",
		]);
	});
});

describe("usesOfList", () => {
	it("tells hosts from single paths", () => {
		const hosts = [
			{ id: 1, accessListId: 7, locations: [{ path: "/a", accessListId: 7 }] },
			{ id: 2, accessListId: 0, locations: [{ path: "/a", accessListId: 7 }] },
			{ id: 3, accessListId: 8, locations: [] },
		] as unknown as ProxyHost[];
		const uses = usesOfList(7, hosts);
		expect(uses.hosts.map(({ id }) => id)).toEqual([1]);
		expect(uses.paths.map(({ id }) => id)).toEqual([2]);
	});
});
