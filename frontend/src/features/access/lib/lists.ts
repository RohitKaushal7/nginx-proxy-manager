import type { AccessList, AccessListClient, ProxyHost } from "src/api/backend";
import { parseRange, type Range, split } from "src/features/hosts/lib/address";
import { listReach, mainListId, type Place, type Reach } from "src/features/hosts/lib/reach";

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
	/** Hosts it decides for */
	hosts: ProxyHost[];
	/** Hosts where it only decides for some paths */
	paths: ProxyHost[];
	/** How many hosts have it that this user can't see. NPM doesn't count paths. */
	unseen: number;
	/** What no list guards any more once this one is gone: whole hosts, and single paths as "example.com/admin" */
	opened: { hosts: ProxyHost[]; paths: string[] };
	/** Hosts where another list takes over */
	moved: ProxyHost[];
}

/** The lists that decide on a host: one for the site, then one for each path that goes its own way */
const listsOf = (host: ProxyHost) => [
	{ path: null, id: mainListId(host) },
	...(host.locations ?? [])
		.filter(({ path }) => path !== "/")
		.map(({ path, accessListId }) => ({ path, id: accessListId || host.accessListId || 0 })),
];

/** What NPM does when it deletes a list: everything that named it no longer names one */
const without = (host: ProxyHost, id: number): ProxyHost => ({
	...host,
	accessListId: host.accessListId === id ? 0 : host.accessListId,
	locations: host.locations?.map((path) => (path.accessListId === id ? { ...path, accessListId: 0 } : path)),
});

const nameOf = (host: ProxyHost) => host.domainNames?.[0] ?? `#${host.id}`;

export const usesOfList = (list: AccessList, hosts: ProxyHost[]): ListUses => {
	const id = Number(list.id);
	const uses: ListUses = {
		hosts: [],
		paths: [],
		unseen: Math.max(Number(list.proxyHostCount ?? 0) - hosts.filter((h) => h.accessListId === id).length, 0),
		opened: { hosts: [], paths: [] },
		moved: [],
	};
	for (const host of hosts) {
		const before = listsOf(host);
		const after = listsOf(without(host, id));
		const changed = before
			.map((part, index) => ({ ...part, next: after[index].id }))
			.filter((part) => part.id === id);
		if (!changed.length) {
			continue;
		}
		const whole = changed.some(({ path }) => path === null);
		(whole ? uses.hosts : uses.paths).push(host);
		const opened = changed.filter(({ next }) => !next);
		if (opened.some(({ path }) => path === null)) {
			uses.opened.hosts.push(host);
		} else {
			uses.opened.paths.push(
				...opened.map(({ path }) => `${nameOf(host)}${path?.startsWith("/") ? "" : " "}${path}`),
			);
		}
		if (opened.length < changed.length) {
			uses.moved.push(host);
		}
	}
	return uses;
};
