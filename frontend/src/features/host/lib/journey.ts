import type { AccessList, ProxyHost } from "src/api/backend";
import { type HostReach, hostReach, type Place } from "src/features/hosts/lib/reach";
import type { HostDraft } from "./draft";

export type StepId = "address" | "encryption" | "exploits" | "paths" | "access" | "extras" | "destination";

export interface Journey {
	/** What a visitor gets. "choose": no access list picked yet. */
	verdict: HostReach | "off" | "broken" | "choose";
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

/** What happens to a visit from a place, with the draft's settings */
export const journey = ({ draft, host, lists, place }: Args): Journey => {
	if (host && !host.enabled) {
		return { verdict: "off", stop: "address" };
	}
	// nginx removes the config it refuses, so nothing of the host is reachable. Without a word about nginx
	// the host was never set up, which happens when its certificate request fails.
	if (host && host.meta?.nginxOnline !== true) {
		return { verdict: "broken", stop: "address" };
	}
	if (draft.accessListId === null) {
		return { verdict: "choose", stop: "access" };
	}
	const verdict = hostReach({ ...draft } as ProxyHost, lists, place);
	return { verdict, stop: verdict === "closed" || verdict === "unknown" ? "access" : null };
};
