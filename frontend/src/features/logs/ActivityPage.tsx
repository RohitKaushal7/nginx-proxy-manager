import { useState } from "react";
import { NavLink, useParams } from "react-router-dom";
import { Button } from "src/components/ui/button";
import { FindAndAdd } from "src/components/ui/find-and-add";
import { usePermissions } from "src/features/usePermissions";
import { useAuditLogs } from "src/hooks";
import { cn } from "src/lib/utils";
import { intl, parseDate, T } from "src/locale";
import { isAdmin } from "src/modules/Permissions";
import { Loading, NoPermission } from "src/shell/Message";
import { LoadFailed, PageTitle, SplitPage } from "src/shell/SplitPage";
import { usePane, usePaneLink } from "src/shell/usePane";
import { DayName } from "./DayName";
import { EntryPanel } from "./EntryPanel";
import { LogsNav } from "./LogsNav";
import { nameOf } from "./lib/activity";
import { byDay, formatClock } from "./lib/days";
import { ObjectIcon, searchText, sentence, typeName } from "./objects";

/** The most the server gives */
const LIMIT = 100;

/** Who changed what in NPM */
export default function ActivityPage() {
	const { id } = useParams();
	const { close } = usePane("/logs/activity");
	const link = usePaneLink();
	const { me, roles } = usePermissions();
	const admin = isAdmin(roles);
	const { data, error, refetch, isLoading } = useAuditLogs(["user"], { enabled: admin, retry: 1 });
	const [query, setQuery] = useState("");

	if (me.isLoading || isLoading) {
		return <Loading />;
	}
	if (!admin) {
		return <NoPermission />;
	}

	const all = data ?? [];
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	const shown = all.filter((entry) => {
		const text = words.length ? searchText(entry, all) : "";
		return words.every((word) => text.includes(word));
	});
	const chosen = all.find((entry) => entry.id === Number(id));

	return (
		<SplitPage
			glow="ip"
			pane={chosen ? <EntryPanel key={chosen.id} entry={chosen} all={all} onClose={close} /> : null}
			aside={
				<>
					<LogsNav />
					<PageTitle title={<T id="ui.activity.title" />}>
						<T
							id={all.length >= LIMIT ? "ui.activity.text.last" : "ui.activity.text"}
							data={{ count: LIMIT }}
						/>
					</PageTitle>
					<FindAndAdd
						value={query}
						onChange={setQuery}
						label={intl.formatMessage({ id: "ui.activity.find" })}
					/>
				</>
			}
		>
			<div className="grid min-w-0 content-start gap-6 lg:pt-6">
				{error ? (
					<LoadFailed
						title={<T id="ui.activity.failed" />}
						message={error.message}
						retry={
							<Button onClick={() => refetch()}>
								<T id="ui.retry" />
							</Button>
						}
					/>
				) : null}
				{data && id && !chosen ? (
					<p role="alert" className="text-mute">
						<T id="ui.activity.unknown" />
					</p>
				) : null}
				{byDay(shown, ({ createdOn }) => parseDate(createdOn)).map(({ day, items }, index) => (
					<section key={`${day?.toDateString()} ${index}`}>
						{day ? <DayName day={day} /> : null}
						<ol className="relative">
							{items.map((entry, position) => {
								const time = parseDate(entry.createdOn);
								return (
									<li key={entry.id} className="relative ps-13">
										{position < items.length - 1 ? (
											<span
												aria-hidden="true"
												className="absolute start-[17px] top-10 -bottom-2 w-0.5 bg-line"
											/>
										) : null}
										<span
											aria-hidden="true"
											className={cn(
												"absolute start-0 top-2 grid size-9 place-items-center rounded-full bg-up text-mute",
												entry.action === "created" && "bg-solid text-on-solid",
											)}
										>
											<ObjectIcon type={entry.objectType} size={18} />
										</span>
										<NavLink
											to={`/logs/activity/${entry.id}`}
											{...link}
											className="-mx-2 flex items-baseline gap-4 rounded-xl px-2 py-2.5 transition-colors hover:bg-up aria-[current=page]:bg-up2"
										>
											<span className="wrap-anywhere min-w-0 flex-1">
												{sentence(
													entry,
													<bdi key="name" className="font-semibold">
														{nameOf(entry, all)}
													</bdi>,
												)}
												<span className="block text-mute text-sm">{typeName(entry)}</span>
											</span>
											<span className="shrink-0 text-mute text-sm">
												{time ? formatClock(time, false) : ""}
											</span>
										</NavLink>
									</li>
								);
							})}
						</ol>
					</section>
				))}
				{data && !shown.length ? (
					<p className="py-6 text-lg text-mute">
						<T id={all.length ? "ui.activity.nothing" : "ui.activity.empty"} />
					</p>
				) : null}
				{/* A time without a zone is the clock of the server */}
				{all.length && !/Z$|[+-]\d\d:?\d\d$/.test(all[0].createdOn) ? (
					<p className="text-mute text-sm">
						<T id="ui.logs.server-time" />
					</p>
				) : null}
			</div>
		</SplitPage>
	);
}
