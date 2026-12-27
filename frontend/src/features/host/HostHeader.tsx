import { IconExternalLink, IconFileText, IconPower, IconTrash } from "@tabler/icons-react";
import { useState } from "react";
import type { ProxyHost } from "src/api/backend";
import { Button } from "src/components/ui/button";
import { Confirm } from "src/components/ui/confirm";
import { AppIcon } from "src/features/hosts/AppIcon";
import { cn } from "src/lib/utils";
import { T } from "src/locale";
import { LogsPanel } from "./LogsPanel";
import type { HostDraft } from "./lib/draft";

// Fits all four on one line
const compact = "gap-1.5 px-3";

interface Props {
	host: ProxyHost | null;
	draft: HostDraft;
	canManage: boolean;
	busy: boolean;
	onToggle: () => void;
	onDelete: () => void;
}

/** Name and icon of the host, and what can be done with it as a whole */
export function HostHeader({ host, draft, canManage, busy, onToggle, onDelete }: Props) {
	const [showing, setShowing] = useState<"logs" | "delete" | null>(null);
	const domain = draft.domainNames[0] ?? "";
	const name = domain.startsWith("*.") ? domain : domain.split(".")[0];
	const saved = host?.domainNames[0] ?? "";
	const site = saved && !saved.startsWith("*") ? `${host?.certificateId ? "https" : "http"}://${saved}` : null;

	return (
		<div>
			<div className="flex items-center gap-4 lg:flex-col lg:items-start lg:gap-5">
				<div style={{ viewTransitionName: "host-icon" }}>
					<AppIcon
						name={name}
						forwardHost={draft.forwardHost}
						domain={domain}
						className="size-16 rounded-[18px] text-3xl sm:size-19 lg:size-26 lg:rounded-[27px] lg:text-[44px]"
					/>
				</div>
				<h1
					style={{ viewTransitionName: "host-name" }}
					className="wrap-anywhere min-w-0 font-semibold text-[clamp(2rem,7vw,3.4rem)] leading-[1.02] tracking-[-0.04em]"
				>
					{name || <T id="ui.host.add-title" />}
				</h1>
			</div>
			{host ? (
				<div className="mt-4 flex flex-wrap gap-1.5">
					{site ? (
						<Button asChild className={compact}>
							<a href={site} target="_blank" rel="noreferrer">
								<IconExternalLink size={16} aria-hidden="true" />
								<T id="ui.host.open" />
							</a>
						</Button>
					) : null}
					{canManage ? (
						<>
							<Button className={compact} onClick={() => setShowing("logs")}>
								<IconFileText size={16} aria-hidden="true" />
								<T id="action.logs" />
							</Button>
							<Button className={compact} disabled={busy} onClick={onToggle}>
								<IconPower size={16} aria-hidden="true" />
								<T id={host.enabled ? "ui.host.turn-off" : "ui.host.turn-on"} />
							</Button>
							<Button
								disabled={busy}
								className={cn(compact, "text-bad")}
								onClick={() => setShowing("delete")}
							>
								<IconTrash size={16} aria-hidden="true" />
								<T id="action.delete" />
							</Button>
						</>
					) : null}
				</div>
			) : null}
			{host && showing === "logs" ? (
				<LogsPanel id={host.id} name={saved} onClose={() => setShowing(null)} />
			) : null}
			<Confirm
				open={showing === "delete"}
				title={<T id="ui.host.delete" data={{ name: saved }} />}
				confirm={<T id="action.delete" />}
				cancel={<T id="cancel" />}
				busy={busy}
				onConfirm={() => {
					setShowing(null);
					onDelete();
				}}
				onCancel={() => setShowing(null)}
			>
				<T id="ui.host.delete.text" />
			</Confirm>
		</div>
	);
}
