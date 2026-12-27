import { IconBan, IconCheck, IconDevices, IconKey, IconQuestionMark } from "@tabler/icons-react";
import type { AccessList } from "src/api/backend";
import { getLocale } from "src/locale";
import type { Tone } from "./lib/groups";
import { listReach, type Place, type Reach } from "./lib/reach";
import { placePhrase } from "./PlaceIcon";

export const GATES: Record<Reach, { icon: typeof IconCheck; label: string }> = {
	open: { icon: IconCheck, label: "ui.gate.open" },
	login: { icon: IconKey, label: "ui.gate.login" },
	closed: { icon: IconBan, label: "ui.gate.closed" },
	some: { icon: IconDevices, label: "ui.gate.some" },
	unknown: { icon: IconQuestionMark, label: "ui.gate.unknown" },
};

const MAX_NAMES = 3;

/** Who an access list lets in, in words */
export const aboutList = (
	{ tone, hidden, list }: { tone: Tone; hidden: boolean; list?: AccessList },
	places: Place[],
): { id: string; data?: { places: string } } => {
	if (hidden) {
		return { id: "ui.group.hidden.about" };
	}
	if (tone === "pub") {
		const blocks = list?.clients?.some((rule) => rule.directive === "deny");
		return { id: blocks ? "ui.group.public.except.about" : "ui.group.public.about" };
	}
	const hasLogins = !!list?.items?.length;
	if (hasLogins && !list?.clients?.length) {
		return { id: "ui.group.pw.about" };
	}

	// With satisfy any, a login works from everywhere. The places that matter are those that don't need one.
	const lets = (reach: Reach) => (tone === "pw" ? reach === "open" : reach !== "closed");
	const names = places.filter((place) => place.kind !== "internet" && lets(listReach(list, place))).map(placePhrase);
	if (!names.length && listReach(list, places[0]) !== "some") {
		return { id: tone === "pw" ? "ui.group.pw.about" : "ui.group.nobody.about" };
	}
	const about = tone === "pw" ? "either" : hasLogins ? "ip-pw" : "ip";
	// Allowed ranges can also cover a part of the internet, which has no name
	const partOfInternet = listReach(list, places[0]) === "some";
	if (partOfInternet || names.length > MAX_NAMES) {
		return { id: `ui.group.${about}.many.about` };
	}
	return {
		id: `ui.group.${about}.about`,
		data: { places: new Intl.ListFormat(getLocale(), { type: "conjunction" }).format(names) },
	};
};
