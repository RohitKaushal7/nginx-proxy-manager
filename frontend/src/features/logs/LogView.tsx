import { IconDownload, IconRefresh } from "@tabler/icons-react";
import { useDeferredValue, useMemo, useState } from "react";
import type { LogChannel } from "src/api/backend";
import { Button } from "src/components/ui/button";
import { Input } from "src/components/ui/input";
import { Pills } from "src/components/ui/pills";
import { Select } from "src/components/ui/select";
import { NamePanel } from "src/features/access/NamePanel";
import { placeOfAddress } from "src/features/hosts/lib/reach";
import { placeName } from "src/features/hosts/PlaceIcon";
import { useAddressNames } from "src/features/hosts/useAddressNames";
import { usePermissions } from "src/features/usePermissions";
import { cn } from "src/lib/utils";
import { intl, T } from "src/locale";
import { ACCESS_LISTS, MANAGE } from "src/modules/Permissions";
import { LoadFailed } from "src/shell/SplitPage";
import { DayName } from "./DayName";
import { formatBytes, LogRow } from "./LogRow";
import { byDay } from "./lib/days";
import { OUTCOMES, type Outcome, TONES } from "./lib/outcome";
import { parseLog } from "./lib/parse";
import { fileOf, type Source } from "./lib/sources";
import { useLog } from "./useLog";

const AMOUNTS = [100, 200, 500, 1000];

const saveAs = (text: string, name: string) => {
	const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
	const link = document.createElement("a");
	link.href = url;
	link.download = name;
	link.click();
	URL.revokeObjectURL(url);
};

interface Props {
	source: Source;
	isAdmin: boolean;
}

/** One log, newest first, with ways to find something in it. Give it the id of the source as key. */
export function LogView({ source, isAdmin }: Props) {
	const isHost = "hostId" in source;
	const [channel, setChannel] = useState<LogChannel>("access");
	const [amount, setAmount] = useState(200);
	const [live, setLive] = useState(true);
	const [query, setQuery] = useState("");
	const [outcome, setOutcome] = useState<Outcome | "all">("all");
	const { data, error, isFetching, refetch } = useLog({ source, channel, lines: amount, live, isAdmin });

	const { names } = useAddressNames();
	const { may } = usePermissions();
	const [naming, setNaming] = useState<string | null>(null);

	const visits = isHost && channel === "access";
	const text = useDeferredValue(query.trim().toLowerCase());
	const entries = useMemo(() => parseLog(data?.lines ?? [], visits), [data?.lines, visits]);
	const found = useMemo(() => {
		if (!text) {
			return entries;
		}
		const isNamed = names.some(({ name }) => name.toLowerCase().includes(text));
		const nameOf = (client: string) => {
			const place = placeOfAddress(client, names);
			return place?.kind === "named" ? placeName(place).toLowerCase() : "";
		};
		return entries.filter(
			({ raw, client }) =>
				raw.toLowerCase().includes(text) || (isNamed && !!client && nameOf(client).includes(text)),
		);
	}, [entries, text, names]);
	const counts = new Map<Outcome, number>();
	for (const entry of found) {
		counts.set(entry.outcome, (counts.get(entry.outcome) ?? 0) + 1);
	}
	const shown = outcome === "all" ? found : found.filter((entry) => entry.outcome === outcome);
	const several = new Set(entries.map(({ visit }) => visit?.host).filter(Boolean)).size > 1;
	const file = fileOf(source, channel);

	return (
		<div className="@container min-w-0">
			<div className="flex flex-wrap items-center gap-2">
				{isHost ? (
					<Pills<LogChannel>
						label={intl.formatMessage({ id: "ui.logs.pick" })}
						options={[
							{ value: "access", label: <T id="ui.logs.access" /> },
							{ value: "error", label: <T id="ui.logs.error" /> },
						]}
						value={channel}
						onChange={(next) => {
							setChannel(next);
							setOutcome("all");
						}}
					/>
				) : null}
				<div className="ms-auto flex items-center gap-1.5">
					<Button aria-pressed={live} className="gap-2 px-3.5" onClick={() => setLive(!live)}>
						<span
							aria-hidden="true"
							className={cn("size-2 rounded-full", live ? "bg-text" : "border-[1.5px] border-mute")}
						/>
						<T id="ui.logs.live" />
					</Button>
					<Button
						size="icon"
						disabled={isFetching}
						aria-label={intl.formatMessage({ id: "ui.logs.refresh" })}
						onClick={() => refetch()}
					>
						<IconRefresh size={18} aria-hidden="true" />
					</Button>
					<Button
						size="icon"
						disabled={!shown.length}
						aria-label={intl.formatMessage({ id: "ui.logs.download" })}
						onClick={() =>
							saveAs(
								`${[...shown]
									.reverse()
									.map(({ raw }) => raw)
									.join("\n")}\n`,
								`${source.id}${isHost ? `-${channel}` : ""}.log`,
							)
						}
					>
						<IconDownload size={18} aria-hidden="true" />
					</Button>
				</div>
			</div>
			<div className="mt-3 flex items-center gap-2">
				<Input
					type="search"
					className="h-11 flex-1 rounded-xl"
					enterKeyHint="search"
					value={query}
					placeholder={intl.formatMessage({ id: "ui.logs.find" })}
					aria-label={intl.formatMessage({ id: "ui.logs.find" })}
					autoComplete="off"
					autoCapitalize="none"
					spellCheck={false}
					onChange={(e) => setQuery(e.target.value)}
				/>
				<Select
					className="w-auto shrink-0"
					aria-label={intl.formatMessage({ id: "ui.logs.amount" })}
					options={AMOUNTS.map((value) => ({
						value,
						label: intl.formatMessage({ id: "ui.logs.lines" }, { count: value }),
					}))}
					value={amount}
					onChange={setAmount}
				/>
			</div>
			{counts.size > 1 || outcome !== "all" ? (
				<Pills<Outcome | "all">
					scrolls
					className="mt-3"
					label={intl.formatMessage({ id: "ui.logs.filter" })}
					options={[
						{ value: "all", label: <Chip name="ui.logs.all" count={found.length} /> },
						...OUTCOMES.filter((one) => counts.has(one) || one === outcome).map((one) => ({
							value: one,
							label: (
								<Chip name={`ui.logs.outcome.${one}`} count={counts.get(one) ?? 0} tone={TONES[one]} />
							),
						})),
					]}
					value={outcome}
					onChange={setOutcome}
				/>
			) : null}
			{error ? (
				<div className="mt-4">
					<LoadFailed
						title={<T id="ui.logs.failed" />}
						message={error.message}
						retry={
							<Button onClick={() => refetch()}>
								<T id="ui.retry" />
							</Button>
						}
					/>
				</div>
			) : null}
			{!data && !error ? (
				<p role="status" className="py-8 text-mute">
					<T id="loading" />
				</p>
			) : null}
			{data && !entries.length ? (
				<p className="py-8 text-lg text-mute">
					<T id={isHost && channel === "error" ? "ui.logs.empty.errors" : "ui.logs.empty"} />
				</p>
			) : null}
			{entries.length && !shown.length ? (
				<p className="py-8 text-lg text-mute">
					<T id="ui.logs.nothing" />
				</p>
			) : null}
			{byDay(shown, ({ time }) => time).map(({ day, items }, index) => (
				<section key={`${day?.toDateString()} ${index}`} className="mt-5">
					{day ? <DayName day={day} /> : null}
					<ul className="divide-y divide-bg overflow-hidden rounded-2xl bg-up">
						{items.map((entry) => (
							<LogRow
								key={entry.key}
								entry={entry}
								showHost={several}
								onVisitor={setQuery}
								names={names}
								onName={may(ACCESS_LISTS, MANAGE) ? setNaming : undefined}
							/>
						))}
					</ul>
				</section>
			))}
			{entries.length ? (
				<p className="wrap-anywhere mt-4 text-mute text-sm">
					<T
						id={(data?.lines?.length ?? 0) >= amount || data?.truncated ? "ui.logs.end" : "ui.logs.whole"}
						data={{ count: data?.lines?.length ?? 0 }}
					/>{" "}
					{isAdmin ? (
						<T
							id={data?.size ? "ui.logs.file.size" : "ui.logs.file"}
							data={{ file, size: formatBytes(data?.size ?? 0) }}
						/>
					) : null}{" "}
					{entries.some(({ serverTime }) => serverTime) ? <T id="ui.logs.server-time" /> : null}
				</p>
			) : null}
			{naming ? (
				<NamePanel
					overlay
					address={naming}
					names={names}
					onClose={() => setNaming(null)}
					onSaved={() => setNaming(null)}
				/>
			) : null}
		</div>
	);
}

function Chip({ name, count, tone }: { name: string; count: number; tone?: string }) {
	return (
		<span className="flex items-center gap-2">
			{tone ? (
				<span aria-hidden="true" className="size-2 rounded-full" style={{ background: `var(--${tone})` }} />
			) : null}
			<T id={name} />
			<span className="opacity-70">{count}</span>
		</span>
	);
}
