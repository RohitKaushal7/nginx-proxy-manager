import type { AccessListClient, ProxyHost } from "src/api/backend";
import { parseRange, type Range, split } from "src/features/hosts/lib/address";
import { listReach, type Place, type Reach } from "src/features/hosts/lib/reach";

type Rule = Pick<AccessListClient, "address" | "directive">;

// All addresses there are
const EVERYTHING = ["0.0.0.0/0", "::/0"].map((address) => parseRange(address) as Range);

/** Positions of the rules that never match, because the ones above already cover all of their addresses */
export const unusedRules = (rules: Rule[]): Set<number> => {
	const unused = new Set<number>();
	let rest = EVERYTHING;
	rules.forEach(({ address }, index) => {
		const rule = parseRange(address);
		if (address.trim() === "all") {
			if (!rest.length) {
				unused.add(index);
			}
			rest = [];
		} else if (rule) {
			const { inside, outside } = split(rest, rule);
			if (!inside.length) {
				unused.add(index);
			}
			rest = outside;
		}
	});
	return unused;
};

const MAX_PLACES = 4;

export interface PlaceReach {
	place: Place;
	reach: Reach;
}

/** What happens to visitors from each place. With many places, only those that differ from the internet. */
export const reachByPlace = (list: Parameters<typeof listReach>[0], places: Place[]): PlaceReach[] => {
	const all = places.map((place) => ({ place, reach: listReach(list, place) }));
	const [internet, ...others] = all;
	if (all.length <= MAX_PLACES || !internet) {
		return all;
	}
	return [internet, ...others.filter(({ reach }) => reach !== internet.reach)];
};

export interface ListUses {
	/** Hosts that would be open to everyone without the list */
	hosts: ProxyHost[];
	/** Hosts that only use it for some of their paths */
	paths: ProxyHost[];
}

export const usesOfList = (id: number, hosts: ProxyHost[]): ListUses => ({
	hosts: hosts.filter((host) => host.accessListId === id),
	paths: hosts.filter((host) => host.accessListId !== id && host.locations?.some((path) => path.accessListId === id)),
});
