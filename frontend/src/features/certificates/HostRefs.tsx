import { IconArrowsExchange2 } from "@tabler/icons-react";
import { Link } from "react-router-dom";
import { AppIcon } from "src/features/hosts/AppIcon";
import { SECTIONS } from "src/features/hosts/useHostMap";
import { usePermissions } from "src/features/usePermissions";
import { cn } from "src/lib/utils";
import { intl, T } from "src/locale";
import { VIEW } from "src/modules/Permissions";
import type { CertificateHost } from "./lib/certificates";

const labelOf = ({ type, name }: CertificateHost) =>
	type === "stream" ? intl.formatMessage({ id: "ui.cert.port" }, { port: name }) : name;

function HostIcon({ host, className }: { host: CertificateHost; className?: string }) {
	if (host.type === "stream") {
		return (
			<span className={cn("grid size-9 shrink-0 place-items-center rounded-[10px] bg-tile", className)}>
				<IconArrowsExchange2 size={18} aria-hidden="true" />
			</span>
		);
	}
	return (
		<AppIcon
			name={host.name}
			domain={host.name}
			forwardHost={host.forwardHost}
			icon={host.icon}
			className={cn("text-sm", className)}
		/>
	);
}

const MAX_ICONS = 3;

/** The hosts as a small pile of icons */
export function HostPile({ hosts }: { hosts: CertificateHost[] }) {
	if (!hosts.length) {
		return (
			<span className="text-mute text-sm">
				<T id="ui.cert.unused" />
			</span>
		);
	}
	// One more icon takes as much room as saying how many are left out
	const shown = hosts.length > MAX_ICONS + 1 ? hosts.slice(0, MAX_ICONS) : hosts;
	return (
		<span className="flex items-center">
			<span className="sr-only">
				<T id="ui.cert.hosts" data={{ count: hosts.length }} />
			</span>
			{shown.map((host, index) => (
				<span
					key={`${host.type}-${host.id}`}
					className={cn("rounded-[11px] ring-2 ring-bg", index > 0 && "-ms-1.5")}
				>
					<HostIcon host={host} className="size-8" />
				</span>
			))}
			{hosts.length > shown.length ? (
				<span aria-hidden="true" className="ms-1.5 shrink-0 text-mute text-sm">
					+{hosts.length - shown.length}
				</span>
			) : null}
		</span>
	);
}

/** The hosts by name, with a link to those this user may open */
export function HostLinks({ hosts }: { hosts: CertificateHost[] }) {
	const { may } = usePermissions();
	return (
		<ul className="grid gap-0.5">
			{hosts.map((host) => {
				const content = (
					<>
						<HostIcon host={host} />
						<span className="wrap-anywhere min-w-0">
							<span className="block font-semibold leading-tight">{labelOf(host)}</span>
							{host.type === "proxy" ? null : (
								<span className="text-mute text-sm">
									<T id={`ui.group.${host.type}`} />
								</span>
							)}
						</span>
					</>
				);
				const row = "flex min-w-0 items-center gap-3 rounded-xl p-1.5";
				return (
					<li key={`${host.type}-${host.id}`}>
						{may(SECTIONS[host.type], VIEW) ? (
							<Link
								to={`/hosts/${host.type}/${host.id}`}
								className={cn(row, "transition-colors hover:bg-up2")}
							>
								{content}
							</Link>
						) : (
							<span className={row}>{content}</span>
						)}
					</li>
				);
			})}
		</ul>
	);
}
