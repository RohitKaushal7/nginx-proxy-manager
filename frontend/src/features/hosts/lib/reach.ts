import type { AccessList, AccessListClient, ProxyHost } from "src/api/backend";
import { contains, parseRange, type Range, split } from "./address";

/** What happens to a visitor at an access list. "some" means it differs within the place. */
export type Reach = "open" | "login" | "closed" | "some" | "unknown";

/** "path": a custom path gives another result. "custom": the host's own config replaces the access list. */
export type HostReach = Reach | "path" | "custom";

/** Somewhere a visit can come from. The internet stands for any address no rule names. */
export interface Place {
	id: string;
	kind: "internet" | "tailnet" | "local" | "address";
	label?: string;
	range?: Range;
}

const TAILNET = "100.64.0.0/10";
const TAILNET_V6 = "fd7a:115c:a1e0::/48";
const PRIVATE = ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "fc00::/7"].map((a) => parseRange(a) as Range);

const isEveryone = (address: string) => address === "all" || /^[\d.:a-f]+\/0$/i.test(address);

/** The internet, then every place the allow rules name */
export const getPlaces = (lists: AccessList[]): Place[] => {
	const addresses = new Set(
		lists
			.flatMap((list) => list.clients ?? [])
			.filter((rule) => rule.directive === "allow" && !isEveryone(rule.address) && parseRange(rule.address))
			.map((rule) => rule.address),
	);
	const tailnet = addresses.has(TAILNET) ? TAILNET : TAILNET_V6;
	const hasTailnet = addresses.has(tailnet);
	addresses.delete(TAILNET);
	addresses.delete(TAILNET_V6);

	const places = [...addresses]
		.sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
		.map(
			(address): Place => ({ id: address, kind: "address", label: address, range: parseRange(address) as Range }),
		);

	const privatePlaces = places.filter((place) => PRIVATE.some((p) => contains(p, place.range as Range)));
	const local = privatePlaces.length === 1 ? privatePlaces[0] : undefined;

	return [
		{ id: "internet", kind: "internet" },
		...(local ? [{ id: local.id, kind: "local", range: local.range } as Place] : []),
		...(hasTailnet ? [{ id: tailnet, kind: "tailnet", range: parseRange(tailnet) as Range } as Place] : []),
		...places.filter((place) => place !== local),
	];
};

/** Address rules only: the first match wins, and NPM ends any list that has rules with "deny all" */
const addressResult = (rules: AccessListClient[], place: Place): "allow" | "deny" | "mixed" => {
	if (!place.range) {
		return rules.find((rule) => isEveryone(rule.address))?.directive ?? "deny";
	}

	const results = new Set<"allow" | "deny">();
	let rest: Range[] = [place.range];
	for (const { address, directive } of rules) {
		if (address === "all") {
			if (rest.length) {
				results.add(directive);
			}
			rest = [];
			break;
		}
		const range = parseRange(address);
		if (range) {
			const { inside, outside } = split(rest, range);
			if (inside.length) {
				results.add(directive);
			}
			rest = outside;
		}
	}
	if (rest.length) {
		results.add("deny");
	}
	return results.size > 1 ? "mixed" : ([...results][0] ?? "deny");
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

// Same check as advancedConfigHasDefaultLocation in backend/internal/nginx.js
const OWN_LOCATION = /^(?:.*;)?\s*?location\s*?\/\s*?{/im;

export const hostReach = (host: ProxyHost, lists: Map<number, AccessList>, place: Place): HostReach => {
	if (OWN_LOCATION.test(host.advancedConfig ?? "")) {
		return "custom";
	}
	const reach = (id: number) => (id ? listReach(lists.get(id), place) : "open");
	const main = reach(host.accessListId);
	const differs = host.locations?.some((path) => path.accessListId && reach(path.accessListId) !== main);
	return differs ? "path" : main;
};
