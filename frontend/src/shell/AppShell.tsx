import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { useUser } from "src/hooks";
import { cn } from "src/lib/utils";
import { intl, T } from "src/locale";
import { AccountMenu } from "./AccountMenu";
import { ActingBanner } from "./ActingBanner";
import { Logo } from "./Logo";
import { getNavigation } from "./navigation";

export function AppShell({ children }: { children: ReactNode }) {
	const { data: user } = useUser("me");

	return (
		<>
			<ActingBanner />
			<div className="relative isolate mx-auto min-h-dvh max-w-[1560px]">
				<header className="flex items-center gap-3 px-4 py-3.5 sm:px-6 lg:px-9 lg:py-5">
					<NavLink to="/" className="rounded-lg" aria-label="Nginx Proxy Manager">
						<Logo className="size-7" />
					</NavLink>
					<nav className="ms-auto hidden gap-0.5 md:flex" aria-label={intl.formatMessage({ id: "ui.nav" })}>
						{getNavigation(user).map(({ to, label }) => (
							<NavLink
								key={to}
								to={to}
								className={({ isActive }) =>
									cn(
										"rounded-full px-3 py-2 transition-colors",
										isActive ? "bg-up2" : "text-mute hover:text-text",
									)
								}
							>
								<T id={label} />
							</NavLink>
						))}
					</nav>
					<AccountMenu className="ms-auto md:ms-1" />
				</header>
				<main>{children}</main>
			</div>
		</>
	);
}
