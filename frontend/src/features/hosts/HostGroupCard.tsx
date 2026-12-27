import { IconBan, IconCheck, IconDevices, IconKey, IconQuestionMark } from "@tabler/icons-react";
import { type ReactNode, useId } from "react";
import type { AccessList } from "src/api/backend";
import { cn } from "src/lib/utils";
import { getLocale, T } from "src/locale";
import { HostTile } from "./HostTile";
import type { HostGroup } from "./lib/groups";
import { listReach, type Place, type Reach } from "./lib/reach";
import { placePhrase } from "./PlaceIcon";

const GATES: Record<Reach, { icon: typeof IconCheck; label: string }> = {
	open: { icon: IconCheck, label: "ui.gate.open" },
	login: { icon: IconKey, label: "ui.gate.login" },
	closed: { icon: IconBan, label: "ui.gate.closed" },
	some: { icon: IconDevices, label: "ui.gate.some" },
	unknown: { icon: IconQuestionMark, label: "ui.gate.unknown" },
};

/** Redirects, streams and 404 pages have no access list in NPM, so they have no gate either */
export const isGated = ({ kind }: HostGroup) => kind === "public" || kind === "list";

export const groupReach = (group: HostGroup, place: Place): Reach =>
	group.kind === "list" ? listReach(group.list, place) : "open";

const MAX_NAMES = 3;

/** Who gets in, in words */
const describe = (
	{ kind, tone, hidden, list }: HostGroup,
	places: Place[],
): { id: string; data?: { places: string } } => {
	if (kind !== "list") {
		return { id: `ui.group.${kind}.about` };
	}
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

interface Props {
	group: HostGroup;
	lists: Map<number, AccessList>;
	place: Place;
	places: Place[];
	/** Shown when the group has no hosts */
	empty?: ReactNode;
}

export function HostGroupCard({ group, lists, place, places, empty }: Props) {
	const id = useId();
	const reach = groupReach(group, place);
	const { icon: Icon, label } = GATES[reach];
	const closed = reach === "closed";
	const gated = isGated(group);

	return (
		<section
			aria-labelledby={id}
			style={{ "--tone": `var(--${group.tone})` } as React.CSSProperties}
			className={cn(
				"relative min-w-0 rounded-[18px] bg-(--tone)/7 py-3 pe-2 transition-colors duration-300 sm:pe-3",
				gated ? "ps-6 sm:ps-6.5" : "ps-2 sm:ps-3",
				closed && "bg-up/55",
			)}
		>
			{gated ? (
				<span
					data-gate={group.id}
					className={cn(
						"absolute -start-4 top-3 grid size-8.5 place-items-center rounded-full bg-(--tone) text-bg transition-colors duration-300",
						closed && "bg-up2 text-mute",
					)}
				>
					<Icon size={18} stroke={2.4} aria-hidden="true" />
				</span>
			) : null}
			<div className="flex min-h-9 flex-wrap items-baseline gap-x-2.5 px-1.5 pt-0.5 pb-2">
				<h2 id={id} className="min-w-0 break-words font-semibold text-[17px] tracking-[-0.01em]">
					{group.kind === "list" ? (
						group.listName || <T id="ui.group.unnamed" />
					) : (
						<T id={`ui.group.${group.kind}`} />
					)}
				</h2>
				<p className="text-mute text-sm">
					<T {...describe(group, places)} />
				</p>
				{gated ? (
					<p
						className={cn(
							"w-full font-semibold text-(--tone) text-sm sm:ms-auto sm:w-auto",
							closed && "text-mute",
						)}
					>
						<T id={label} />
					</p>
				) : null}
			</div>
			{group.hosts.length ? (
				<div
					className={cn(
						"grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-0.5 transition-opacity duration-300 sm:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))]",
						closed && "opacity-55 focus-within:opacity-100 hover:opacity-100",
					)}
				>
					{group.hosts.map((host) => (
						<HostTile key={host.id} host={host} lists={lists} place={place} />
					))}
				</div>
			) : (
				<p className="px-1.5 pb-2 text-mute">{empty}</p>
			)}
		</section>
	);
}
