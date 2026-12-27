import { Link, useViewTransitionState } from "react-router-dom";
import type { AccessList } from "src/api/backend";
import { HoverCard } from "src/components/ui/hover-card";
import { cn } from "src/lib/utils";
import { T } from "src/locale";
import { AppIcon } from "./AppIcon";
import { HostCard } from "./HostCard";
import { hostState } from "./hostState";
import type { HostItem } from "./lib/groups";
import type { Place } from "./lib/reach";
import { SecurityIcon } from "./SecurityIcon";

export interface HostProps {
	host: HostItem;
	lists: Map<number, AccessList>;
	place: Place;
}

export function HostTile({ host, lists, place }: HostProps) {
	const { name, suffix, spelled, extra, to, domains, href, enabled, broken, proxy, security } = host;
	const state = hostState(host, lists, place);
	// Icon and name move to the host's page and back
	const moving = useViewTransitionState(href);

	return (
		<HoverCard card={<HostCard host={host} lists={lists} place={place} />}>
			<Link
				to={href}
				viewTransition
				className={cn(
					"flex min-w-0 items-center gap-2 rounded-xl p-1 transition-colors hover:bg-(--tone)/16 sm:gap-2.5 sm:p-1.5",
					!enabled && "opacity-55",
				)}
			>
				<span style={moving ? { viewTransitionName: "host-icon" } : undefined}>
					<AppIcon
						name={name}
						forwardHost={proxy?.forwardHost}
						domain={domains[0]}
						className="max-sm:size-8"
					/>
				</span>
				<span className="min-w-0 leading-tight">
					<span className="flex gap-1.5">
						<span
							style={moving ? { viewTransitionName: "host-name" } : undefined}
							className={cn(
								"relative font-semibold text-[15.5px] tracking-[-0.01em]",
								spelled ? "wrap-anywhere" : "truncate",
							)}
							dir="ltr"
						>
							{name}
							<span className="sr-only">{suffix}</span>
						</span>
						{extra ? <span className="text-mute">+{extra}</span> : null}
					</span>
					<span className="flex items-center gap-1 text-[12.5px] text-mute">
						{security ? <SecurityIcon security={security} size={13} /> : null}
						<span className={cn("truncate", broken && "font-semibold text-bad")}>
							{state ? <T id={state} /> : <bdi>{to || suffix.slice(1)}</bdi>}
						</span>
					</span>
				</span>
			</Link>
		</HoverCard>
	);
}
