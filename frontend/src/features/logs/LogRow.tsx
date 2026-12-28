import { IconChevronDown, IconTag } from "@tabler/icons-react";
import { memo, type ReactNode, useId, useState } from "react";
import { Button } from "src/components/ui/button";
import type { AddressName } from "src/features/hosts/lib/names";
import { placeOfAddress } from "src/features/hosts/lib/reach";
import { PlaceIcon, placeName } from "src/features/hosts/PlaceIcon";
import { cn } from "src/lib/utils";
import { getLocale, T } from "src/locale";
import { formatClock, formatMoment } from "./lib/days";
import { TONES } from "./lib/outcome";
import type { Entry } from "./lib/parse";

export const formatBytes = (bytes: number): string => {
	const units = ["byte", "kilobyte", "megabyte", "gigabyte"];
	const step = Math.min(units.length - 1, Math.floor(Math.log10(Math.max(bytes, 1)) / 3));
	return new Intl.NumberFormat(getLocale(), {
		style: "unit",
		unit: units[step],
		unitDisplay: step ? "short" : "long",
		maximumFractionDigits: 1,
	}).format(bytes / 1000 ** step);
};

/** A host in the address only helps when it isn't clear already */
const titleOf = ({ visit, connection, message }: Entry, showHost: boolean): string => {
	if (visit) {
		return `${showHost ? visit.host : ""}${visit.uri}` || "–";
	}
	return connection ? connection.target || "–" : (message?.text ?? "").split("\n")[0];
};

interface Props {
	entry: Entry;
	showHost: boolean;
	/** Shows only what this visitor did */
	onVisitor: (address: string) => void;
	names: AddressName[];
	/** Gives the visitor a name. Left out when this user may not. */
	onName?: (address: string) => void;
}

/** One line of a log, and everything in it once it is opened */
export const LogRow = memo(function LogRow({ entry, showHost, onVisitor, names, onName }: Props) {
	const id = useId();
	const [open, setOpen] = useState(false);
	const { time, outcome, client, visit, connection, message } = entry;
	const status = visit?.status ?? connection?.status;
	const place = client ? placeOfAddress(client, names) : null;

	return (
		<li
			style={{ "--tone": `var(--${TONES[outcome] ?? "mute"})` } as React.CSSProperties}
			className="[contain-intrinsic-size:auto_2.75rem] [content-visibility:auto]"
		>
			<button
				type="button"
				aria-expanded={open}
				aria-controls={open ? id : undefined}
				onClick={() => setOpen(!open)}
				className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-3 px-3.5 py-2 text-start transition-colors hover:bg-up2 focus-visible:outline-offset-[-2px] @2xl:grid-cols-[5.75rem_auto_minmax(0,1fr)_minmax(0,14rem)_auto]"
			>
				<span className="order-4 col-start-2 whitespace-nowrap text-mute text-sm @2xl:order-none @2xl:col-start-auto">
					{time ? formatClock(time) : ""}
				</span>
				<span
					className={cn(
						"order-1 flex min-w-9 items-center justify-center rounded-md px-1.5 py-0.5 text-sm @2xl:order-none",
						outcome === "info" ? "text-mute" : "bg-(--tone)/16 font-semibold",
						TONES[outcome] && "text-(--tone)",
					)}
				>
					{status ?? <T id={`ui.logs.level.${outcome}`} />}
				</span>
				<span
					className={cn("order-2 col-span-2 min-w-0 truncate @2xl:order-none", client && "@2xl:col-span-1")}
				>
					{visit ? <span className="text-mute">{visit.method} </span> : null}
					{connection ? <span className="text-mute">{connection.protocol} </span> : null}
					{message?.about && !client ? <span className="text-mute">{message.about} </span> : null}
					<bdi dir="ltr">{titleOf(entry, showHost)}</bdi>
				</span>
				{client ? (
					<span className="order-5 col-span-2 col-start-3 flex min-w-0 items-center justify-end gap-1.5 text-mute text-sm @2xl:order-none @2xl:col-span-1 @2xl:col-start-auto">
						{place ? <PlaceIcon place={place} size={15} /> : null}
						{place?.kind === "named" ? (
							<>
								<bdi className="max-w-28 shrink-0 truncate font-medium text-text">
									{placeName(place)}
								</bdi>
								<bdi className="min-w-0 truncate @max-md:sr-only">{client}</bdi>
							</>
						) : (
							<bdi className="truncate">{client}</bdi>
						)}
					</span>
				) : null}
				<IconChevronDown
					size={16}
					aria-hidden="true"
					className={cn(
						"order-3 justify-self-end text-mute transition-transform @2xl:order-none",
						open && "rotate-180",
					)}
				/>
			</button>
			{open ? (
				<div id={id} className="border-bg border-t-2 bg-up2/50 px-3.5 pt-2.5 pb-4">
					<dl className="grid gap-x-5 gap-y-1.5 @lg:grid-cols-[auto_minmax(0,1fr)]">
						{time ? <Detail name="time">{formatMoment(time)}</Detail> : null}
						{visit ? <VisitDetails visit={visit} outcome={outcome} /> : null}
						{connection ? (
							<>
								<Detail name="status">
									{connection.status} – <T id={`ui.logs.outcome.${outcome}`} />
								</Detail>
								<Detail name="target">{connection.target}</Detail>
								<Detail name="sent">{formatBytes(connection.sent)}</Detail>
								<Detail name="received">{formatBytes(connection.received)}</Detail>
								<Detail name="duration">
									<T
										id="ui.logs.seconds"
										data={{ seconds: connection.seconds.toLocaleString(getLocale()) }}
									/>
								</Detail>
							</>
						) : null}
						{message?.about ? <Detail name={client ? "address" : "part"}>{message.about}</Detail> : null}
						{client ? (
							<Detail name="visitor">
								<span className="flex flex-wrap items-center gap-x-3 gap-y-1">
									{client}
									{place ? <bdi className="text-mute">{placeName(place)}</bdi> : null}
									<Button className="h-7 px-2.5 text-sm" onClick={() => onVisitor(client)}>
										<T id="ui.logs.only-visitor" />
									</Button>
									{place && place.kind !== "named" && onName ? (
										<Button className="h-7 px-2.5 text-sm" onClick={() => onName(client)}>
											<IconTag size={15} aria-hidden="true" />
											<T id="ui.logs.name-visitor" />
										</Button>
									) : null}
								</span>
							</Detail>
						) : null}
					</dl>
					<pre
						dir="ltr"
						className="wrap-anywhere mt-3 max-h-96 overflow-y-auto whitespace-pre-wrap rounded-xl bg-bg p-3 font-mono text-[12.5px] leading-relaxed"
					>
						{entry.raw}
					</pre>
				</div>
			) : null}
		</li>
	);
});

function VisitDetails({ visit, outcome }: { visit: NonNullable<Entry["visit"]>; outcome: string }) {
	const { status, scheme, host, uri, bytes, agent, referer } = visit;
	return (
		<>
			<Detail name="status">
				{status} – <T id={`ui.logs.outcome.${outcome}`} />
			</Detail>
			<Detail name="address">{host ? `${scheme}://${host}${uri}` : uri}</Detail>
			<Detail name="agent">{agent}</Detail>
			<Detail name="referer">{referer}</Detail>
			<Detail name="sent">{bytes === null ? "" : formatBytes(bytes)}</Detail>
		</>
	);
}

function Detail({ name, children }: { name: string; children: ReactNode }) {
	return children ? (
		<>
			<dt className="text-mute max-@lg:mt-1">
				<T id={`ui.logs.detail.${name}`} />
			</dt>
			<dd className="wrap-anywhere">{children}</dd>
		</>
	) : null;
}
