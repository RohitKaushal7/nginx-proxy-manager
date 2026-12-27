import { IconPlugConnectedX } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Button } from "src/components/ui/button";
import { useHealth, useUser } from "src/hooks";
import { cn } from "src/lib/utils";
import { intl, T } from "src/locale";
import { AccountMenu } from "./AccountMenu";
import { ActingBanner } from "./ActingBanner";
import { Logo } from "./Logo";
import { Message } from "./Message";
import { getNavigation, isCurrent, type NavItem } from "./navigation";
import { BarEdge, BarTitle } from "./ScreenBar";
import { TabBar } from "./TabBar";
import { useScrolled } from "./useScrolled";

export function AppShell({ children }: { children: ReactNode }) {
	const { data: user, error, refetch } = useUser("me");
	const { pathname } = useLocation();
	const items = getNavigation(user);

	return (
		<div className="app-shell flex min-h-dvh flex-col">
			<ActingBanner />
			<div className="relative isolate mx-auto w-full max-w-[1560px] flex-1">
				<TopBar items={items} />
				<Offline />
				{/* Without knowing who this is, no page can say what they may do */}
				<main>
					{error && !user && pathname !== "/sign-out" ? (
						<NoAccount message={error.message} onRetry={() => refetch()} />
					) : (
						children
					)}
				</main>
			</div>
			{items.length > 1 ? <TabBar items={items} /> : null}
		</div>
	);
}

/** The page stays when the server goes away, because someone can be in the middle of something */
function Offline() {
	const { isError } = useHealth();
	return (
		<div role="status" className="pointer-events-none sticky top-(--bar) z-30 -mb-10 grid h-10 place-items-center">
			{isError ? (
				<span className="save-bar flex items-center gap-2 rounded-full bg-solid px-4 py-2 text-on-solid shadow-black/20 shadow-lg">
					<IconPlugConnectedX size={18} aria-hidden="true" />
					<T id="ui.offline" />
				</span>
			) : null}
		</div>
	);
}

/** The session can be of a server that was set up anew. Only signing in again helps then. */
function NoAccount({ message, onRetry }: { message: string; onRetry: () => void }) {
	return (
		<Message
			title={<T id="ui.error.user" />}
			action={
				<div className="flex flex-wrap gap-2">
					<Button variant="solid" onClick={onRetry}>
						<T id="ui.retry" />
					</Button>
					<Button asChild>
						<Link to="/sign-out">
							<T id="ui.error.user.sign-in" />
						</Link>
					</Button>
				</div>
			}
		>
			{message}
		</Message>
	);
}

/** Stays in view, and the page disappears softly under it */
function TopBar({ items }: { items: NavItem[] }) {
	const { pathname } = useLocation();
	const scrolled = useScrolled(4);
	const current = items.find((item) => isCurrent(item, pathname));

	return (
		<header className="top-bar pointer-events-none sticky top-0 z-30 h-(--bar) pt-[env(safe-area-inset-top)]">
			<BarEdge shown={scrolled} />
			<div
				style={{ viewTransitionName: "app-bar" }}
				className="pointer-events-auto relative flex h-full items-center gap-3 px-4 sm:px-6 lg:px-9"
			>
				<NavLink
					to="/"
					className="grid size-10 place-items-center rounded-full max-lg:-ms-1.5 lg:-ms-2"
					aria-label="Nginx Proxy Manager"
				>
					<Logo className="size-7" />
				</NavLink>
				<BarTitle>{current ? <T id={current.label} /> : null}</BarTitle>
				<nav className="ms-auto hidden gap-0.5 md:flex" aria-label={intl.formatMessage({ id: "ui.nav" })}>
					{items.map((item) => (
						<Link
							key={item.to}
							to={item.to}
							aria-current={item === current ? "page" : undefined}
							className={cn(
								"flex items-center rounded-full px-3 py-2 transition-colors pointer-coarse:min-h-11",
								item === current ? "bg-up2" : "text-mute hover:text-text",
							)}
						>
							<T id={item.label} />
						</Link>
					))}
				</nav>
				<AccountMenu className="md:ms-1" />
			</div>
		</header>
	);
}
