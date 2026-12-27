import { IconExternalLink, IconFileText, IconPower, IconTrash } from "@tabler/icons-react";
import { useState } from "react";
import { Button } from "src/components/ui/button";
import { Confirm } from "src/components/ui/confirm";
import { AppIcon } from "src/features/hosts/AppIcon";
import type { ChosenIcon } from "src/features/hosts/lib/appIcon";
import type { HostType } from "src/features/hosts/lib/groups";
import { cn } from "src/lib/utils";
import { T } from "src/locale";
import { IconPicker } from "./IconPicker";
import { LogsPanel } from "./LogsPanel";

// Fits all four on one line. On a phone they are bigger, with the name below the icon.
const compact =
	"gap-1.5 px-3 max-sm:h-16 max-sm:min-w-0 max-sm:flex-col max-sm:gap-1 max-sm:whitespace-normal max-sm:rounded-2xl max-sm:px-1 max-sm:text-center max-sm:text-[13px] max-sm:leading-tight max-sm:[&_svg]:size-5.5";

interface Props {
	type: HostType;
	/** The domain or port, also while it's being typed */
	title: string;
	/** Helps to find the icon of the app */
	forwardHost?: string;
	/** Null for a new host */
	host: { id: number; enabled: boolean } | null;
	/** The domain or port as it is saved */
	savedTitle: string;
	/** Address to open, if there is one */
	site: string | null;
	canManage: boolean;
	isAdmin: boolean;
	busy: boolean;
	icon: ChosenIcon;
	onIcon: (icon: ChosenIcon) => void;
	onToggle: () => void;
	onDelete: () => void;
}

/** Name and icon of the host, and what can be done with it as a whole */
export function HostHeader(props: Props) {
	const {
		type,
		title,
		forwardHost,
		host,
		savedTitle,
		site,
		canManage,
		isAdmin,
		busy,
		icon,
		onIcon,
		onToggle,
		onDelete,
	} = props;
	const [showing, setShowing] = useState<"logs" | "delete" | null>(null);
	const name = title.startsWith("*.") ? title : title.split(".")[0];

	const picture = (
		<AppIcon
			name={name}
			forwardHost={forwardHost}
			domain={title}
			icon={icon}
			className="size-16 rounded-[18px] text-3xl sm:size-19 lg:size-26 lg:rounded-[27px] lg:text-[44px]"
		/>
	);

	return (
		<div>
			<div className="flex items-center gap-4 lg:flex-col lg:items-start lg:gap-5">
				<div style={{ viewTransitionName: "host-icon" }}>
					{host && canManage ? (
						<IconPicker name={name} forwardHost={forwardHost} domain={title} value={icon} onChange={onIcon}>
							{picture}
						</IconPicker>
					) : (
						picture
					)}
				</div>
				<h1
					style={{ viewTransitionName: "host-name" }}
					className="wrap-anywhere min-w-0 font-semibold text-[clamp(2rem,7vw,3.4rem)] leading-[1.02] tracking-[-0.04em]"
				>
					{name || <T id={`ui.new.${type}`} />}
				</h1>
			</div>
			{host ? (
				<div className="mt-4 flex flex-wrap gap-1.5 max-sm:mt-6 max-sm:grid max-sm:auto-cols-fr max-sm:grid-flow-col max-sm:gap-2">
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
							{type === "proxy" || isAdmin ? (
								<Button className={compact} onClick={() => setShowing("logs")}>
									<IconFileText size={16} aria-hidden="true" />
									<T id="action.logs" />
								</Button>
							) : null}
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
				<LogsPanel
					type={type}
					id={host.id}
					name={savedTitle}
					isAdmin={isAdmin}
					onClose={() => setShowing(null)}
				/>
			) : null}
			<Confirm
				open={showing === "delete"}
				title={<T id={`ui.host.delete${type === "stream" ? ".stream" : ""}`} data={{ name: savedTitle }} />}
				confirm={<T id="action.delete" />}
				cancel={<T id="cancel" />}
				busy={busy}
				onConfirm={() => {
					setShowing(null);
					onDelete();
				}}
				onCancel={() => setShowing(null)}
			>
				<T id={`ui.host.delete${type === "stream" ? ".stream" : ""}.text`} />
			</Confirm>
		</div>
	);
}
