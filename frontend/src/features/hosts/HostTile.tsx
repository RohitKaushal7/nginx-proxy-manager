import { Link, useViewTransitionState } from "react-router-dom";
import type { AccessList } from "src/api/backend";
import { cn } from "src/lib/utils";
import { T } from "src/locale";
import { AppIcon } from "./AppIcon";
import type { HostItem } from "./lib/groups";
import { hostReach, type Place } from "./lib/reach";

interface Props {
	host: HostItem;
	lists: Map<number, AccessList>;
	place: Place;
}

export function HostTile({ host, lists, place }: Props) {
	const { name, suffix, spelled, extra, to, domains, href, enabled, broken, proxy } = host;
	// Icon and name move to the host's page and back
	const moving = useViewTransitionState(href);
	const reach = proxy ? hostReach(proxy, lists, place) : "open";

	let detail = <>{to}</>;
	if (!enabled) {
		detail = <T id="ui.host.off" />;
	} else if (broken) {
		detail = <T id="ui.host.broken" />;
	} else if (reach === "path" || reach === "custom") {
		detail = <T id={`ui.host.${reach}`} />;
	}

	return (
		<Link
			to={href}
			viewTransition
			title={domains.join("\n") || undefined}
			className={cn(
				"flex min-w-0 items-center gap-2 rounded-xl p-1 sm:gap-2.5 sm:p-1.5 transition-colors hover:bg-(--tone)/16",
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
				<span className={cn("block truncate text-[12.5px] text-mute", broken && "font-semibold text-bad")}>
					{detail}
				</span>
			</span>
		</Link>
	);
}
