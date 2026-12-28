import type { AccessList, AccessListClient, ProxyHost } from "src/api/backend";
import { changesWithin, decidesAccess, opensPaths } from "./accessConfig";
import { contains, parseRange, type Range, sizeOf, split } from "./address";
import type { AddressName, NamedRange } from "./names";

/** What happens to a visitor at an access list. "some" means it differs within the place. */
export type Reach = "open" | "login" | "closed" | "some" | "unknown";

/** "path": a part of the site gives another result. "custom": the host's own config replaces the access list. */
export type HostReach = Reach | "path" | "custom";

/** Somewhere a visit can come from. The internet stands for any address no rule names. */
export interface Place {
	id: string;
	kind: "internet" | "tailnet" | "local" | "named" | "address";
	label?: string;
	ranges?: Range[];
}

const range = (address: string) => parseRange(address) as Range;

/** The addresses of Tailscale, which has a name from the start. IPv4 comes first. */
export const TAILNET: NamedRange[] = ["100.64.0.0/10", "fd7a:115c:a1e0::/48"].map((address) => ({
	address,
	range: range(address),
}));
const PRIVATE = ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "fc00::/7"].map(range);
// All of IPv4, and the part of IPv6 that is used on the internet
const INTERNET = ["0.0.0.0/0", "2000::/3"].map(range);

const LOOPBACK = ["127.0.0.0/8", "::1"].map(range);

const keyOf = ({ v, from, to }: Range) => `${v}:${from}-${to}`;

export const isSameRange = (a: Range, b: Range) => keyOf(a) === keyOf(b);

const LOCAL = [...PRIVATE, ...LOOPBACK];

/** Where a visitor is, by address alone. The closest name counts. Null if it isn't an address. */
export const placeOfAddress = (address: string, names: AddressName[] = []): Place | null => {
	const at = parseRange(address);
	if (!at) {
		return null;
	}
	const known = [
		...names.flatMap((name) => name.ranges.map((part) => ({ place: toPlace(name), range: part.range }))),
		...TAILNET.map((part) => ({ place: { id: "tailnet", kind: "tailnet" } as Place, range: part.range })),
	].filter((part) => contains(part.range, at));
	if (known.length) {
		return known.reduce((best, part) => (sizeOf(part.range) < sizeOf(best.range) ? part : best)).place;
	}
	const kind = LOCAL.some((outer) => contains(outer, at)) ? "local" : "internet";
	return { id: kind, kind };
};

/** The place that is called exactly this range, if it has a name */
export const placeOfRange = (address: string, names: AddressName[]): Place | null => {
	const rule = parseRange(address);
	const has = (ranges: NamedRange[]) => !!rule && ranges.some((part) => isSameRange(part.range, rule));
	const name = names.find(({ ranges }) => has(ranges));
	if (name) {
		return toPlace(name);
	}
	return has(TAILNET) ? { id: "tailnet", kind: "tailnet" } : null;
};

const toPlace = ({ id, name, ranges }: AddressName): Place => ({
	id: `name-${id}`,
	kind: "named",
	label: name,
	ranges: ranges.map((part) => part.range),
});

/** A network rather than a handful of devices */
const isSubnet = (r: Range) => sizeOf(r) >= (r.v === 4 ? 16n : 1n << 64n);

/** The internet, then every place the allow rules are about, and everything that was given a name */
export const getPlaces = (lists: AccessList[], names: AddressName[] = []): Place[] => {
	const named = new Map<string, { address: string; range: Range }>();
	for (const { address, directive } of lists.flatMap((list) => list.clients ?? [])) {
		const parsed = directive === "allow" && !address.endsWith("/0") ? parseRange(address) : null;
		if (parsed && !named.has(keyOf(parsed))) {
			named.set(keyOf(parsed), { address, range: parsed });
		}
	}

	for (const { ranges } of names) {
		for (const part of ranges) {
			named.delete(keyOf(part.range));
		}
	}
	const tailnets = TAILNET.map((part) => part.range).filter((r) => named.delete(keyOf(r)));
	const places = [...named.values()]
		.sort((a, b) => a.address.localeCompare(b.address, "en", { numeric: true }))
		.map((place): Place => ({ id: place.address, kind: "address", label: place.address, ranges: [place.range] }));

	const subnets = places.filter(({ ranges }) =>
		ranges?.every((r) => isSubnet(r) && PRIVATE.some((p) => contains(p, r))),
	);
	const local = subnets.length === 1 ? subnets[0] : undefined;

	return [
		{ id: "internet", kind: "internet" },
		...(local ? [{ id: local.id, kind: "local", ranges: local.ranges } as const] : []),
		...(tailnets.length ? [{ id: "tailnet", kind: "tailnet", ranges: tailnets } as const] : []),
		...names.map(toPlace),
		...places.filter((place) => place !== local),
	];
};

type Result = "allow" | "deny" | "mixed";

/** How much of a range gets in. The first match wins, and NPM ends any list that has rules with "deny all". */
const allowedPart = (rules: AccessListClient[], whole: Range): bigint => {
	let allowed = 0n;
	let rest: Range[] = [whole];
	for (const { address, directive } of rules) {
		const rule = parseRange(address);
		const { inside, outside } = address === "all" ? { inside: rest, outside: [] } : rule ? split(rest, rule) : {};
		if (inside && outside) {
			if (directive === "allow") {
				allowed = inside.reduce((sum, r) => sum + sizeOf(r), allowed);
			}
			rest = outside;
		}
	}
	return allowed;
};

const placeResult = (rules: AccessListClient[], whole: Range): Result => {
	const allowed = allowedPart(rules, whole);
	if (allowed === 0n) {
		return "deny";
	}
	return allowed === sizeOf(whole) ? "allow" : "mixed";
};

/** For the internet a few named addresses don't count, so blocking or allowing one device changes nothing */
const internetResult = (rules: AccessListClient[]): Result => {
	const results = INTERNET.map((whole): Result => {
		const percent = Number((allowedPart(rules, whole) * 1000n) / sizeOf(whole)) / 10;
		if (percent < 1) {
			return "deny";
		}
		return percent > 99 ? "allow" : "mixed";
	});
	return results[0] === results[1] ? results[0] : "mixed";
};

const addressResult = (rules: AccessListClient[], { kind, ranges }: Place): Result => {
	if (!ranges?.length) {
		return internetResult(rules);
	}
	const results = ranges.map((whole) => placeResult(rules, whole));
	const [first] = results;
	// A tailnet uses IPv4 when it can. Only allowed over IPv6, some devices will get in.
	if (results.every((result) => result === first) || (kind === "tailnet" && first !== "deny")) {
		return first;
	}
	return "mixed";
};

export const listReach = (list: AccessList | undefined, place: Place): Reach => {
	if (!list?.clients || !list.items) {
		return "unknown";
	}
	const hasLogins = list.items.length > 0;
	if (!list.clients.length) {
		return hasLogins ? "login" : "open";
	}

	const result = addressResult(list.clients, place);
	if (result === "mixed") {
		return "some";
	}
	if (!hasLogins) {
		return result === "allow" ? "open" : "closed";
	}
	if (list.satisfyAny) {
		return result === "allow" ? "open" : "login";
	}
	return result === "allow" ? "login" : "closed";
};

const covers = (outer: Place, inner: Place) =>
	!!inner.ranges?.every((part) => outer.ranges?.some((whole) => contains(whole, part)));

/**
 * The places a list lets in, for `lets` what they get there. Places can be inside each other: one that is let in as a
 * whole speaks for those inside it, and also for the larger one around it that is only partly let in.
 */
export const placesLetIn = (
	list: AccessList | undefined,
	places: Place[],
	lets: (reach: Reach) => boolean,
): Place[] => {
	const all = places
		.filter(({ kind }) => kind !== "internet")
		.map((place) => ({ place, reach: listReach(list, place) }))
		.filter(({ reach }) => lets(reach));
	const whole = all.filter(({ reach }) => reach !== "some");
	return all
		.filter(({ place, reach }, index) =>
			reach === "some"
				? !whole.some((other) => covers(place, other.place))
				: !whole.some(
						(other) =>
							other.place !== place &&
							covers(other.place, place) &&
							(!covers(place, other.place) || all.indexOf(other) < index),
					),
		)
		.map(({ place }) => place);
};

/** The access list NPM applies to most of the host. A custom path "/" replaces the host's own. */
export const mainListId = (host: ProxyHost): number =>
	host.locations?.find((path) => path.path === "/")?.accessListId || host.accessListId || 0;

export const hostReach = (host: ProxyHost, lists: Map<number, AccessList>, place: Place): HostReach => {
	const decides = (config?: string) => decidesAccess(config ?? "");
	const root = host.locations?.find((path) => path.path === "/");
	// The config of a path comes before its access list, so its rules are the first to match
	if (decides(host.advancedConfig) || decides(root?.advancedConfig)) {
		return "custom";
	}
	const reach = (id: number) => (id ? listReach(lists.get(id), place) : "open");
	const main = reach(mainListId(host));
	const differs =
		(main !== "open" && opensPaths(host.advancedConfig ?? "")) ||
		host.locations?.some(
			(path) =>
				changesWithin(path.advancedConfig ?? "") ||
				(path !== root &&
					(decides(path.advancedConfig) || reach(path.accessListId || host.accessListId || 0) !== main)),
		);
	return differs ? "path" : main;
};
