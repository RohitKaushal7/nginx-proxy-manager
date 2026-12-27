import { Link, useViewTransitionState } from "react-router-dom";
import type { AccessList } from "src/api/backend";
import { cn } from "src/lib/utils";
import { T } from "src/locale";
import { AppIcon } from "./AppIcon";
import { useHostsView } from "./HostsView";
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
	const { type, name, suffix, spelled, extra, to, target, domains, href, enabled, broken, proxy, security } = host;
	const { showDomain } = useHostsView();
	const state = hostState(host, lists, place);
	// Icon and name move to the host's page and back
	const moving = useViewTransitionState(href);
	// With several domains, the one it's on says more than the destination. A redirect is about where it goes.
	const about = showDomain && suffix && type !== "redirection" ? suffix.slice(1) : to;
	const stateText = state ? (
		<span className={broken ? "font-semibold text-bad" : undefined}>
			<T id={state} />
		</span>
	) : null;

	return (
		<Link
			to={href}
			viewTransition
			title={[domains.join("\n"), target].filter(Boolean).join("\n→ ") || undefined}
			className={cn(
				"flex min-w-0 items-center gap-2 rounded-xl p-1 transition-colors hover:bg-(--tone)/16 sm:gap-2.5 sm:p-1.5",
				!enabled && "opacity-55",
			)}
		>
			<span style={moving ? { viewTransitionName: "host-icon" } : undefined}>
				<AppIcon name={name} forwardHost={proxy?.forwardHost} domain={domains[0]} className="max-sm:size-8" />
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
					<span className="truncate">{showDomain || !state ? <bdi>{about}</bdi> : stateText}</span>
				</span>
				{showDomain && state ? <span className="block truncate text-[12.5px]">{stateText}</span> : null}
			</span>
		</Link>
	);
}
