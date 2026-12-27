import { IconLanguage, IconLogout, IconMoon, IconSun, IconUser } from "@tabler/icons-react";
import { useNavigate } from "react-router-dom";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from "src/components/ui/dropdown-menu";
import { useAuthState, useTheme } from "src/context";
import { useCheckVersion, useHealth, useUser } from "src/hooks";
import { cn } from "src/lib/utils";
import { intl, T } from "src/locale";
import { Languages } from "./Languages";

const RELEASES = "https://github.com/NginxProxyManager/nginx-proxy-manager/releases";

export function AccountMenu({ className }: { className?: string }) {
	const navigate = useNavigate();
	const { data: user } = useUser("me");
	const { actingAs } = useAuthState();
	const { theme, toggleTheme } = useTheme();
	const { data: health } = useHealth();
	const { data: update } = useCheckVersion();
	const name = user?.nickname || user?.name || "";
	const version = health && `v${health.version.major}.${health.version.minor}.${health.version.revision}`;

	return (
		<DropdownMenu>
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
				<LanguageMenu />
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
							{version}
							<span dir="ltr">{` · UI ${__APP_VERSION__}`}</span>
							{update?.updateAvailable ? (
								<span className="text-text">
									{" "}
									<T id="ui.update" data={{ version: update.latest ?? "" }} />
								</span>
							) : null}
						</a>
					</DropdownMenuItem>
				) : null}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

function LanguageMenu() {
	return (
		<DropdownMenuSub>
			<DropdownMenuSubTrigger>
				<IconLanguage />
				<T id="ui.language" />
			</DropdownMenuSubTrigger>
			<DropdownMenuSubContent>
				<Languages />
			</DropdownMenuSubContent>
		</DropdownMenuSub>
	);
}
