import { Link, useLocation } from "react-router-dom";
import { cn } from "src/lib/utils";
import { intl, T } from "src/locale";
import { isCurrent, type NavItem } from "./navigation";
import { BarEdge } from "./ScreenBar";

/** The menu on a phone, where a thumb gets to it */
export function TabBar({ items }: { items: NavItem[] }) {
	const { pathname } = useLocation();
	const current = items.findIndex((item) => isCurrent(item, pathname));

	return (
		<nav
			aria-label={intl.formatMessage({ id: "ui.nav" })}
			className="tab-bar not-typing fixed inset-x-0 bottom-0 z-30 px-3 pb-(--under-tabs) md:hidden"
		>
			<BarEdge side="bottom" />
			<div
				style={{ viewTransitionName: "app-tabs", "--tab": current } as React.CSSProperties}
				className="relative mx-auto flex h-15 max-w-md rounded-full border bg-up p-1 shadow-black/15 shadow-lg"
			>
				{current < 0 ? null : (
					<span
						aria-hidden="true"
						className="tab-mark absolute inset-y-1 start-1 rounded-full bg-up2"
						style={{ width: `calc((100% - 0.5rem) / ${items.length})` }}
					/>
				)}
				{items.map((item, index) => (
					<Link
						key={item.to}
						to={item.to}
						aria-current={index === current ? "page" : undefined}
						onClick={(e) => {
							// The tab you are on takes you back up
							if (index === current && !e.metaKey && !e.ctrlKey) {
								e.preventDefault();
								const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
								window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
							}
						}}
						className={cn(
							"relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full transition-colors",
							index === current ? "font-semibold" : "text-mute",
						)}
					>
						<item.icon size={22} stroke={index === current ? 2.2 : 1.8} aria-hidden="true" />
						<span className="max-w-full truncate px-0.5 text-[clamp(10px,2.9vw,11px)] leading-[1.25] tracking-[-0.01em]">
							<T id={item.label} />
						</span>
					</Link>
				))}
			</div>
		</nav>
	);
}
