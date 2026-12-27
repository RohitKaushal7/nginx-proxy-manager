import { IconAlertTriangle, IconPower } from "@tabler/icons-react";
import type { AccessList } from "src/api/backend";
import { cn } from "src/lib/utils";
import { T } from "src/locale";
import { AppIcon } from "./AppIcon";
import { GATES } from "./describe";
import type { HostProps } from "./HostTile";
import { hostState } from "./hostState";
import { describeList } from "./lib/groups";
import { hostReach, mainListId, type Reach } from "./lib/reach";
import { customPaths } from "./lib/url";
import { placeName } from "./PlaceIcon";
import { RouteLines } from "./RouteLines";
import { SecurityIcon } from "./SecurityIcon";

const toneOf = (listId: number, lists: Map<number, AccessList>) =>
	listId ? describeList(lists.get(listId)).tone : "pub";

/** Everything worth knowing about a host before opening it */
export function HostCard({ host, lists, place }: HostProps) {
	const { type, name, domains, target, security, proxy, enabled, broken } = host;
	const state = hostState(host, lists, place);
	const reach = proxy ? hostReach(proxy, lists, place) : "open";
	const listId = proxy ? mainListId(proxy) : 0;
	const listName = lists.get(listId)?.name ?? (proxy?.accessListId === listId ? proxy?.accessList?.name : undefined);
	const works = enabled && !broken;
	const Gate = reach === "path" || reach === "custom" ? GATES.some.icon : GATES[reach].icon;

	return (
		<div style={{ "--tone": `var(--${toneOf(listId, lists)})` } as React.CSSProperties}>
			<div className="flex items-center gap-3 px-4 pt-4 pb-3">
				<AppIcon
					name={name}
					forwardHost={proxy?.forwardHost}
					domain={domains[0]}
					className="size-11 rounded-xl bg-up2 text-lg"
				/>
				<div className="min-w-0">
					<p className="wrap-anywhere font-semibold text-lg leading-tight tracking-[-0.02em]" dir="auto">
						{name}
					</p>
					{proxy ? (
						<p className="wrap-anywhere text-mute text-sm">
							{listId ? listName || <T id="ui.group.unnamed" /> : <T id="ui.group.public" />}
						</p>
					) : (
						<p className="text-mute text-sm">
							<T id={`ui.group.${type}`} />
						</p>
					)}
				</div>
			</div>
			<div className="px-4 pb-4">
				<RouteLines
					arrives={works && reach !== "closed" && reach !== "unknown"}
					route={{
						from: domains.length ? domains : [name],
						security,
						paths: proxy ? customPaths(proxy) : [],
						target: type === "dead" ? null : target,
					}}
				/>
			</div>
			<ul className="grid gap-1.5 border-t px-4 py-3 text-sm">
				{security ? (
					<li className="flex items-center gap-2">
						<SecurityIcon security={security} size={16} />
						<span aria-hidden="true">
							<T id={`ui.security.${security}`} />
						</span>
					</li>
				) : null}
				{works && proxy ? (
					<li className="flex items-center gap-2">
						<Gate
							size={16}
							stroke={2.2}
							aria-hidden="true"
							className={cn("shrink-0", reach === "closed" ? "text-mute" : "text-(--tone)")}
						/>
						<span>
							{placeName(place)}: <T id={state ?? GATES[reach as Reach].label} />
						</span>
					</li>
				) : null}
				{works && !proxy ? (
					<li className="text-mute">
						<T id={`ui.group.${type}.about`} />
					</li>
				) : null}
				{enabled ? null : (
					<li className="flex items-center gap-2">
						<IconPower size={16} stroke={2.2} aria-hidden="true" className="shrink-0 text-mute" />
						<T id="ui.host.off.about" />
					</li>
				)}
				{broken ? (
					<li className="flex gap-2 text-bad">
						<IconAlertTriangle size={16} stroke={2.2} aria-hidden="true" className="mt-0.5 shrink-0" />
						<span className="font-semibold">
							<T id="ui.host.broken.about" />
						</span>
					</li>
				) : null}
			</ul>
		</div>
	);
}
