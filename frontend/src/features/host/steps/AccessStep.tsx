import { IconHelp } from "@tabler/icons-react";
import { useId, useState } from "react";
import type { AccessList } from "src/api/backend";
import { Button } from "src/components/ui/button";
import { Pills } from "src/components/ui/pills";
import { ListPanel } from "src/features/access/ListPanel";
import { aboutList, GATES } from "src/features/hosts/describe";
import { decidesAccess } from "src/features/hosts/lib/accessConfig";
import { describeList } from "src/features/hosts/lib/groups";
import { listReach, type Place } from "src/features/hosts/lib/reach";
import { placeName } from "src/features/hosts/PlaceIcon";
import { cn } from "src/lib/utils";
import { intl, T } from "src/locale";
import { type HostDraft, loginListsOf } from "../lib/draft";
import { Option, Options } from "../Option";
import { FieldProblem, Note, Step } from "../Step";
import type { StepProps } from "./props";

interface Props extends StepProps {
	lists: Map<number, AccessList>;
	listNames: Map<number, string>;
	places: Place[];
	place: Place;
	canAdd: boolean;
	/** The login page is nginx config, which only admins may change */
	canConfigure: boolean;
	saved: HostDraft;
	/** The access lists didn't load */
	failed: boolean;
}

export function AccessStep(props: Props) {
	const { draft, onChange, problems, state, lists, listNames, places, place, canAdd, canConfigure, saved, failed } =
		props;
	const id = useId();
	const [adding, setAdding] = useState(false);
	const { accessListId } = draft;
	const chosen = accessListId !== null;
	const list = accessListId ? lists.get(accessListId) : undefined;
	const name = accessListId ? listNames.get(accessListId) : undefined;
	const reach = (from: Place) => (accessListId ? listReach(list, from) : "open");
	const about = accessListId ? describeList(list) : { tone: "pub" as const, hidden: false };

	// An allowed address is enough, so not everyone has to sign in
	const either = !!list?.satisfyAny && !!list.items?.length && !!list.clients?.length && about.tone !== "pub";

	const loginLists = loginListsOf(draft, lists);
	// Someone changed the list without this page, so the login page asks for the wrong logins
	const stale = draft.loginPage && !!draft.loginList && draft.loginList !== loginLists[0];

	let title = <T id="ui.step.access.none" />;
	if (accessListId) {
		title = name ? <T id="ui.step.access.list" data={{ name }} /> : <T id="ui.step.access.unnamed" />;
	} else if (chosen) {
		title = <T id="ui.step.access.public" />;
	}

	return (
		<Step
			id="access"
			icon={chosen ? GATES[reach(place)].icon : IconHelp}
			state={state}
			title={title}
			text={
				chosen ? (
					<>
						{accessListId ? (
							<>
								<T {...aboutList({ ...about, list }, places)} />.{" "}
							</>
						) : null}
						{about.hidden ? null : <T id={`ui.step.access.${either ? "either" : about.tone}.text`} />}
					</>
				) : (
					<T id="ui.step.access.none.text" />
				)
			}
		>
			<Pills
				className="mt-3"
				label={intl.formatMessage({ id: "ui.step.access.pick" })}
				field="accessListId"
				options={[
					{ value: 0, label: <T id="ui.group.public" /> },
					...[...listNames].map(([value, label]) => ({ value, label })),
				]}
				value={accessListId}
				onChange={(next) => onChange({ accessListId: next })}
				invalid={!!problems.accessListId}
				describedBy={id}
			>
				{canAdd ? (
					<Button className="h-9.5 px-3.5 group-data-view-only/page:hidden" onClick={() => setAdding(true)}>
						<T id="ui.step.access.new" />
					</Button>
				) : null}
			</Pills>
			<FieldProblem id={id} problem={problems.accessListId} />
			{failed ? (
				<Note tone="bad">
					<T id="ui.error.lists" />
				</Note>
			) : null}
			{chosen && places.length > 1 && !about.hidden ? (
				<ul className="mt-3.5 flex flex-wrap gap-x-5 gap-y-1.5 text-[14.5px]">
					{places.map((from) => {
						const { icon: Icon, label } = GATES[reach(from)];
						const closed = reach(from) === "closed";
						return (
							<li key={from.id} className={cn("flex items-center gap-1.5", closed && "text-mute")}>
								<Icon
									size={17}
									stroke={2.2}
									aria-hidden="true"
									className={closed ? "" : "text-(--tone)"}
								/>
								<span>
									{placeName(from)}: <T id={label} />
								</span>
							</li>
						);
					})}
				</ul>
			) : null}
			{decidesAccess(draft.advancedConfig) ? (
				<Note>
					<T id="ui.step.access.config" />
				</Note>
			) : null}
			{draft.locations.some((path) => path.path.trim() === "/" && path.accessListId) ? (
				<Note>
					<T id="ui.step.access.root" />
				</Note>
			) : null}
			{loginLists.length ? (
				<div data-field="loginPage">
					<Options>
						<Option
							title="ui.login-page"
							text="ui.login-page.text"
							checked={draft.loginPage}
							// The two don't go together
							onChange={(loginPage) =>
								onChange({ loginPage, ...(loginPage ? { cachingEnabled: false } : {}) })
							}
							needs={!canConfigure && "ui.login-page.admins"}
						/>
					</Options>
					<FieldProblem id={`${id}-login-page`} problem={problems.loginPage} />
					{stale && saved.accessListId === draft.accessListId ? (
						<Note>
							<p>
								<T id="ui.login-page.stale" />
							</p>
							{canConfigure ? (
								<Button
									className="mt-2 h-9 bg-pw/20 px-3.5 hover:bg-pw/30"
									onClick={() => onChange({ loginList: loginLists[0] })}
								>
									<T id="ui.login-page.refresh" />
								</Button>
							) : null}
						</Note>
					) : null}
					{draft.loginPage && loginLists.length > 1 ? (
						<Note>
							<T id="ui.login-page.lists" />
						</Note>
					) : null}
				</div>
			) : null}
			{adding ? (
				<ListPanel
					overlay
					lists={[...lists.values()]}
					onClose={() => setAdding(false)}
					onSaved={(created) => {
						setAdding(false);
						onChange({ accessListId: created });
					}}
				/>
			) : null}
		</Step>
	);
}
