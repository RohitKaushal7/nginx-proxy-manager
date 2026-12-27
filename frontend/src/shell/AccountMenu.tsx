import {
	IconChevronLeft,
	IconChevronRight,
	IconLanguage,
	IconLogout,
	IconMoon,
	IconSun,
	IconUser,
} from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "src/components/ui/dropdown-menu";
import { useAuthState, useTheme } from "src/context";
import { useCheckVersion, useHealth, useUser } from "src/hooks";
import { cn } from "src/lib/utils";
import { intl, T } from "src/locale";
import { Languages } from "./Languages";

const RELEASES = "https://github.com/NginxProxyManager/nginx-proxy-manager/releases";

/** Ours is the version of NPM it was made for, with a dash and a number of our own */
const ownVersion = (npm: string) =>
	`v${__APP_VERSION__}`.startsWith(`${npm}-`) ? `v${__APP_VERSION__}` : `${npm} · UI ${__APP_VERSION__}`;

export function AccountMenu({ className }: { className?: string }) {
	const navigate = useNavigate();
	const { data: user } = useUser("me");
	const { actingAs } = useAuthState();
	const { theme, toggleTheme } = useTheme();
	const { data: health } = useHealth();
	const { data: update } = useCheckVersion();
	// In the same menu, because on a phone there is no room for another one next to it
	const [picking, setPicking] = useState(false);
	const name = user?.nickname || user?.name || "";
	const version = health && `v${health.version.major}.${health.version.minor}.${health.version.revision}`;

	return (
		<DropdownMenu onOpenChange={() => setPicking(false)}>
			<DropdownMenuTrigger
				className={cn(
					"flex size-10 shrink-0 items-center justify-center rounded-full bg-up2 font-semibold pointer-coarse:size-11",
					className,
				)}
				aria-label={intl.formatMessage({ id: "ui.account.menu" })}
			>
				{name.charAt(0).toUpperCase() || <IconUser size={18} />}
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-64">
				{picking ? (
					<LanguageMenu onBack={() => setPicking(false)} />
				) : (
					<>
						<div className="px-3 pt-2 pb-2.5">
							<div className="truncate font-semibold">{name}</div>
							<div className="truncate text-mute text-sm">{user?.email}</div>
						</div>
						<DropdownMenuSeparator />
						<DropdownMenuItem onSelect={() => navigate("/account")}>
							<IconUser />
							<T id="ui.account" />
						</DropdownMenuItem>
						<DropdownMenuItem
							onSelect={(e) => {
								e.preventDefault();
								toggleTheme();
							}}
						>
							{theme === "dark" ? <IconSun /> : <IconMoon />}
							<T id={theme === "dark" ? "ui.theme.light" : "ui.theme.dark"} />
						</DropdownMenuItem>
						<DropdownMenuItem
							onSelect={(e) => {
								e.preventDefault();
								setPicking(true);
							}}
						>
							<IconLanguage />
							<T id="ui.language" />
							<IconChevronRight aria-hidden="true" className="ms-auto rtl:rotate-180" />
						</DropdownMenuItem>
						<DropdownMenuSeparator />
						<DropdownMenuItem onSelect={() => navigate("/sign-out")}>
							<IconLogout />
							<T id={actingAs ? "ui.acting.back" : "user.logout"} />
						</DropdownMenuItem>
						{version ? (
							<DropdownMenuItem asChild>
								<a
									href={update?.updateAvailable ? `${RELEASES}/latest` : `${RELEASES}/tag/${version}`}
									target="_blank"
									rel="noopener noreferrer"
									className="text-mute text-sm"
								>
									<span dir="ltr">{ownVersion(version)}</span>
									{update?.updateAvailable ? (
										<span className="text-text">
											{" "}
											<T id="ui.update" data={{ version: update.latest ?? "" }} />
										</span>
									) : null}
								</a>
							</DropdownMenuItem>
						) : null}
					</>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

function LanguageMenu({ onBack }: { onBack: () => void }) {
	const list = useRef<HTMLDivElement>(null);

	// The item that was used is gone, and with it the keyboard
	useEffect(() => {
		list.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
	}, []);

	return (
		<div ref={list}>
			<DropdownMenuItem
				onSelect={(e) => {
					e.preventDefault();
					onBack();
				}}
			>
				<IconChevronLeft aria-hidden="true" className="rtl:rotate-180" />
				<T id="ui.language" />
			</DropdownMenuItem>
			<DropdownMenuSeparator />
			<Languages />
		</div>
	);
}
