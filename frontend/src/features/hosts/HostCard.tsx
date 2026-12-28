import { IconAlertTriangle, IconArrowsSplit2, IconCode, IconPower } from "@tabler/icons-react";
import type { AccessList } from "src/api/backend";
import { cn } from "src/lib/utils";
import { intl, T } from "src/locale";
import { AppIcon } from "./AppIcon";
import { aboutList, GATES } from "./describe";
import type { HostProps } from "./HostTile";
import { hostState } from "./hostState";
import { describeList } from "./lib/groups";
import { getPlaces, hostReach, mainListId, type Reach } from "./lib/reach";
import { placeName } from "./PlaceIcon";
import { RouteLines } from "./RouteLines";
import { SecurityIcon } from "./SecurityIcon";
import { useAddressNames } from "./useAddressNames";

const toneOf = (listId: number, lists: Map<number, AccessList>) =>
	listId ? describeList(lists.get(listId)).tone : "pub";

/** Everything worth knowing about a host before opening it */
export function HostCard({ host, lists, place }: HostProps) {
	const { type, name, domains, target, security, proxy, enabled, broken } = host;
	const state = hostState(host, lists, place);
	const reach = proxy ? hostReach(proxy, lists, place) : "open";
	const listId = proxy ? mainListId(proxy) : 0;
	const list = lists.get(listId);
	const listName = list?.name ?? (proxy?.accessListId === listId ? proxy?.accessList?.name : undefined);
	const { names } = useAddressNames();
	const works = enabled && !broken;
	const StateIcon = reach === "path" ? IconArrowsSplit2 : reach === "custom" ? IconCode : null;
	// The icon says what someone at the chosen place gets
	const Gate = works ? GATES[StateIcon ? "some" : (reach as Reach)].icon : GATES.closed.icon;

	return (
		<div style={{ "--tone": `var(--${toneOf(listId, lists)})` } as React.CSSProperties}>
			<div className="flex items-center gap-3 px-4 pt-4 pb-3">
				<AppIcon
					icon={host.icon}
					name={name}
					forwardHost={host.forwardHost}
					domain={domains[0]}
					className="size-11 rounded-xl bg-up2 text-lg"
				/>
				<div className="min-w-0">
					<p className="wrap-anywhere font-semibold text-lg leading-tight tracking-[-0.02em]" dir="auto">
						{name}
					</p>
					{proxy ? null : (
						<p className="text-mute text-sm">
							<T id={`ui.group.${type}`} />
						</p>
					)}
				</div>
			</div>
			<div className="px-4 pb-4">
				<RouteLines
					arrives={works && reach !== "closed" && reach !== "unknown"}
					isLive={(domain) => works && security !== null && !domain.includes("*")}
					route={{
						from: domains.length ? domains : [name],
						security,
						paths: host.paths,
						target,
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
				{proxy ? (
					<li className="flex gap-2">
						<Gate
							size={16}
							stroke={2.2}
							role="img"
							aria-label={`${placeName(place)}: ${intl.formatMessage({ id: state ?? GATES[reach as Reach].label })}`}
							className={cn(
								"mt-0.5 shrink-0",
								!works || reach === "closed" || reach === "unknown" ? "text-mute" : "text-(--tone)",
							)}
						/>
						<span className="wrap-anywhere min-w-0">
							<b className="font-semibold">
								{listId ? listName || <T id="ui.group.unnamed" /> : <T id="ui.group.public" />}
							</b>{" "}
							<span className="text-mute">
								<T
									{...(listId
										? aboutList(
												{ ...describeList(list), list },
												getPlaces([...lists.values()], names),
											)
										: { id: "ui.group.public.about" })}
								/>
							</span>
						</span>
					</li>
				) : null}
				{works && StateIcon && state ? (
					<li className="flex items-center gap-2">
						<StateIcon size={16} stroke={2.2} aria-hidden="true" className="shrink-0 text-mute" />
						<T id={state} />
					</li>
				) : null}
				{works && !proxy ? (
					<li className="text-mute">
						<T id={state ?? `ui.group.${type}.about`} />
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
