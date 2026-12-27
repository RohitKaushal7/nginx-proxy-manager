import { IconArrowRight } from "@tabler/icons-react";
import { Fragment } from "react";
import { Link, useViewTransitionState } from "react-router-dom";
import { HoverCard } from "src/components/ui/hover-card";
import { cn } from "src/lib/utils";
import { T } from "src/locale";
import { AppIcon } from "./AppIcon";
import { HostCard } from "./HostCard";
import type { HostProps } from "./HostTile";
import { hostState } from "./hostState";
import { schemeOf } from "./lib/url";
import { SecurityIcon } from "./SecurityIcon";

/** One line per host: its full address, and where it goes */
export function HostRow({ host, lists, place }: HostProps) {
	const { name, domains, extra, target, href, enabled, broken, security } = host;
	const state = hostState(host, lists, place);
	const moving = useViewTransitionState(href);
	const address = domains[0] ?? name;
	const dot = domains.length && !address.startsWith("*.") ? address.indexOf(".") : -1;
	const [first, rest] = dot > 0 ? [address.slice(0, dot), address.slice(dot)] : [address, ""];

	const row = (
		<Link
			to={href}
			viewTransition
			className={cn(
				"grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-0.5 rounded-lg px-1.5 py-2 transition-colors hover:bg-(--tone)/16",
				"@xl:grid-cols-[auto_minmax(0,1.05fr)_minmax(0,1fr)]",
				!enabled && "opacity-55",
			)}
		>
			<span className="@max-xl:row-span-2" style={moving ? { viewTransitionName: "host-icon" } : undefined}>
				<AppIcon
					icon={host.icon}
					name={name}
					forwardHost={host.forwardHost}
					domain={domains[0]}
					className="size-8 rounded-[9px] text-sm"
				/>
			</span>
			<span className="flex min-w-0 items-center gap-1.5">
				{security ? <SecurityIcon security={security} size={15} /> : null}
				<span className="wrap-anywhere min-w-0 leading-snug" dir="ltr">
					{security ? (
						<span className={cn("@max-sm:sr-only", security === "https" && "text-mute")}>
							{schemeOf(security)}://
						</span>
					) : null}
					<span className="font-semibold" style={moving ? { viewTransitionName: "host-name" } : undefined}>
						{first}
					</span>
					{/* Breaks between the parts of a domain rather than inside them */}
					{rest.split(/(?=\.)/).map((part, index) => (
						<Fragment key={index}>
							<wbr />
							{part}
						</Fragment>
					))}
				</span>
				{security === "both" ? (
					<span className="shrink-0 rounded-full bg-up2 px-2 text-[12.5px]">
						<T id="ui.security.both.short" />
					</span>
				) : null}
				{extra ? <span className="shrink-0 text-mute">+{extra}</span> : null}
			</span>
			<span className="flex min-w-0 flex-wrap items-center gap-x-3 text-mute @max-xl:text-sm">
				{target ? (
					<span className="flex min-w-0 items-center gap-1.5">
						<IconArrowRight size={16} aria-hidden="true" className="shrink-0 rtl:rotate-180" />
						<span className="sr-only">
							<T id="ui.host.goes-to" />{" "}
						</span>
						<span className="wrap-anywhere min-w-0" dir="ltr">
							{target}
						</span>
					</span>
				) : null}
				{state ? (
					<span className={cn("text-sm @xl:ms-auto", broken ? "font-semibold text-bad" : "text-text")}>
						<T id={state} />
					</span>
				) : null}
			</span>
		</Link>
	);
	// Most rows already say everything
	const hasMore = extra > 0 || broken || host.paths.length > 0;
	return hasMore ? <HoverCard card={<HostCard host={host} lists={lists} place={place} />}>{row}</HoverCard> : row;
}
