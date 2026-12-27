import type { AccessList, ProxyHost } from "src/api/backend";
import { decidesAccess } from "src/features/hosts/lib/accessConfig";
import { type HostReach, hostReach, type Place } from "src/features/hosts/lib/reach";
import type { HostDraft } from "./draft";

export type StepId = "address" | "encryption" | "exploits" | "paths" | "access" | "extras" | "destination";

export interface Journey {
	/** What a visitor gets. "choose": no access list picked yet. */
	verdict:
		| HostReach
		| "off"
		| "broken"
		| "choose"
		| "redirected"
		| "listed"
		| "missing"
		| "page"
		| "files"
		| "connected"
		| "override";
	/** The step where the visit ends, or null when it reaches the app */
	stop: StepId | null;
}

interface Args {
	draft: HostDraft;
	/** The host as it is saved, or null for a new one */
	host: ProxyHost | null;
	lists: Map<number, AccessList>;
	place: Place;
}

/** Why a visit doesn't even get past nginx, or null when it does */
export const stopsAtDoor = (host: { enabled: boolean; meta?: Record<string, any> } | null): Journey | null => {
	if (host && !host.enabled) {
		return { verdict: "off", stop: "address" };
	}
	// nginx removes the config it refuses, so nothing of the host is reachable. Without a word about nginx
	// the host was never set up, which happens when its certificate request fails.
	if (host && host.meta?.nginxOnline !== true) {
		return { verdict: "broken", stop: "address" };
	}
	return null;
};

/** What happens to a visit of a site without an access list. Its own nginx config can change that. */
export const plainJourney = (
	host: Parameters<typeof stopsAtDoor>[0],
	verdict: Journey["verdict"],
	advancedConfig = "",
): Journey => stopsAtDoor(host) ?? { verdict: decidesAccess(advancedConfig) ? "override" : verdict, stop: null };

/** What happens to a visit from a place, with the draft's settings */
export const journey = ({ draft, host, lists, place }: Args): Journey => {
	const atDoor = stopsAtDoor(host);
	if (atDoor) {
		return atDoor;
	}
	if (draft.accessListId === null) {
		return { verdict: "choose", stop: "access" };
	}
	const verdict = hostReach({ ...draft } as unknown as ProxyHost, lists, place);
	return { verdict, stop: verdict === "closed" || verdict === "unknown" ? "access" : null };
};
