import type { AccessList } from "src/api/backend";
import type { HostItem } from "./lib/groups";
import { hostReach, type Place } from "./lib/reach";

/** What stands out about a host, or null when it does what its group says */
export const hostState = (host: HostItem, lists: Map<number, AccessList>, place: Place): string | null => {
	if (!host.enabled) {
		return "ui.host.off";
	}
	if (host.broken) {
		return "ui.host.broken";
	}
	if (host.exception) {
		return host.exception;
	}
	const reach = host.proxy ? hostReach(host.proxy, lists, place) : "open";
	return reach === "path" || reach === "custom" ? `ui.host.${reach}` : null;
};
