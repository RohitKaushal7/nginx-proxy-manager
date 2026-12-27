import { IconBan, IconCheck, IconDevices, IconKey, IconQuestionMark } from "@tabler/icons-react";
import { type ReactNode, useId } from "react";
import type { AccessList } from "src/api/backend";
import { cn } from "src/lib/utils";
import { T } from "src/locale";
import { HostTile } from "./HostTile";
import type { HostGroup } from "./lib/groups";
import { listReach, type Place, type Reach } from "./lib/reach";

const GATES: Record<Reach, { icon: typeof IconCheck; label: string }> = {
	open: { icon: IconCheck, label: "ui.gate.open" },
	login: { icon: IconKey, label: "ui.gate.login" },
	closed: { icon: IconBan, label: "ui.gate.closed" },
	some: { icon: IconDevices, label: "ui.gate.some" },
	unknown: { icon: IconQuestionMark, label: "ui.gate.unknown" },
};

export const groupReach = (group: HostGroup, place: Place): Reach =>
	group.kind === "list" ? listReach(group.list, place) : "open";

const describe = ({ kind, tone, hidden, list }: HostGroup): string => {
	if (kind !== "list") {
		return `ui.group.${kind}.about`;
	}
	if (hidden) {
		return "ui.group.hidden.about";
	}
	if (tone === "ip") {
		return list?.items?.length ? "ui.group.ip-pw.about" : "ui.group.ip.about";
	}
	if (tone === "pw" && list?.clients?.length) {
		return "ui.group.either.about";
	}
	return tone === "pw" ? "ui.group.pw.about" : "ui.group.public.about";
};

interface Props {
	group: HostGroup;
	lists: Map<number, AccessList>;
	place: Place;
	/** Shown when the group has no hosts */
	empty?: ReactNode;
}

export function HostGroupCard({ group, lists, place, empty }: Props) {
	const id = useId();
	const reach = groupReach(group, place);
	const { icon: Icon, label } = GATES[reach];
	const closed = reach === "closed";

	return (
		<section
			aria-labelledby={id}
			style={{ "--tone": `var(--${group.tone})` } as React.CSSProperties}
			className={cn(
				"relative rounded-[18px] bg-(--tone)/7 py-3 ps-6 pe-2 transition-colors duration-300 sm:ps-6.5 sm:pe-3",
				closed && "bg-up/55",
			)}
		>
			<span
				data-gate={group.id}
				className={cn(
					"absolute -start-4 top-3 grid size-8.5 place-items-center rounded-full bg-(--tone) text-bg transition-colors duration-300",
					closed && "bg-up2 text-mute",
				)}
			>
				<Icon size={18} stroke={2.4} aria-hidden="true" />
			</span>
			<div className="flex min-h-9 flex-wrap items-baseline gap-x-2.5 px-1.5 pt-0.5 pb-2">
				<h2 id={id} className="min-w-0 break-words font-semibold text-[17px] tracking-[-0.01em]">
					{group.kind === "list" ? (
						group.listName || <T id="ui.group.unnamed" />
					) : (
						<T id={`ui.group.${group.kind}`} />
					)}
				</h2>
				<p className="text-mute text-sm">
					<T id={describe(group)} />
				</p>
				<p
					className={cn(
						"w-full font-semibold text-(--tone) text-sm sm:ms-auto sm:w-auto",
						closed && "text-mute",
					)}
				>
					<T id={label} />
				</p>
			</div>
			{group.hosts.length ? (
				<div
					className={cn(
						"grid grid-cols-[repeat(auto-fill,minmax(min(100%,8.25rem),1fr))] gap-0.5 transition-opacity duration-300 sm:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))]",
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
