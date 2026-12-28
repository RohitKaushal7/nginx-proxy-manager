import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { type AccessList, deleteAccessList } from "src/api/backend";
import { Button } from "src/components/ui/button";
import { Confirm } from "src/components/ui/confirm";
import { FindAndAdd } from "src/components/ui/find-and-add";
import { Note } from "src/features/host/Step";
import { describeList } from "src/features/hosts/lib/groups";
import type { AddressName } from "src/features/hosts/lib/names";
import { placeOfRange } from "src/features/hosts/lib/reach";
import { placeName } from "src/features/hosts/PlaceIcon";
import { useHostMap } from "src/features/hosts/useHostMap";
import { usePermissions } from "src/features/usePermissions";
import { getLocale, intl, T } from "src/locale";
import { ACCESS_LISTS, isAdmin, MANAGE, VIEW } from "src/modules/Permissions";
import { Loading, NoPermission } from "src/shell/Message";
import { LoadFailed, PageTitle, SplitPage } from "src/shell/SplitPage";
import { usePane } from "src/shell/usePane";
import { ListCard, ListRow } from "./ListCard";
import { ListPanel } from "./ListPanel";
import { type ListUses, usesOfList } from "./lib/lists";
import { NamePanel } from "./NamePanel";
import { Names } from "./Names";

/** Every access list, who it lets in and what is behind it */
export default function AccessPage() {
	const { id } = useParams();
	const [params] = useSearchParams();
	const pane = usePane("/access");
	const { me, may, roles } = usePermissions();
	const { lists, names, places, groups, proxyHosts, errors, isLoading, listsLoaded } = useHostMap();
	const [query, setQuery] = useState("");
	const [opened, setOpened] = useState<AccessList | null>(null);
	const [openedName, setOpenedName] = useState<AddressName | null>(null);

	if (isLoading) {
		return <Loading />;
	}

	if (me.data && !may(ACCESS_LISTS, VIEW)) {
		return <NoPermission />;
	}

	const canEdit = may(ACCESS_LISTS, MANAGE);
	// Otherwise there can be uses of a list this user doesn't see
	const complete = proxyHosts !== null && me.data?.permissions?.visibility !== "user";
	const all = [...lists.values()];
	const uses = (list: AccessList) => usesOfList(list, proxyHosts ?? []);
	const itemsOf = (list: AccessList) => groups.find((group) => group.id === `list-${list.id}`)?.hosts ?? [];

	const text = query.trim().toLowerCase();
	const matches = (list: AccessList) =>
		[
			list.name,
			...(list.items ?? []).map(({ username }) => username),
			...(list.clients ?? []).flatMap(({ address }) => {
				const place = placeOfRange(address, names);
				return place ? [address, placeName(place)] : address;
			}),
			...itemsOf(list).map((host) => host.search),
		].some((part) => part.toLowerCase().includes(text));
	const shown = all
		.filter(matches)
		.sort(
			(a, b) =>
				describeList(a).rank - describeList(b).rank || a.name.localeCompare(b.name, "en", { numeric: true }),
		);

	// A list that disappears while it is open stays there, because it can hold changes
	const found = lists.get(Number(id));
	if (found && found !== opened) {
		setOpened(found);
	}
	const chosen = found ?? (opened?.id === Number(id) ? opened : undefined);
	const foundName = names.find((name) => !name.inUse && name.id === Number(id));
	if (foundName && foundName !== openedName) {
		setOpenedName(foundName);
	}
	const chosenName = foundName ?? (!found && openedName?.id === Number(id) ? openedName : undefined);
	const guarded = groups.filter(({ kind }) => kind === "list").flatMap(({ hosts }) => hosts).length;
	// Without its lists the page has nothing to say about hosts
	const failed = errors.filter(({ type }) => type !== "redirection" && type !== "stream" && type !== "dead");

	const add = canEdit && id === "new" ? <ListPanel lists={all} onClose={pane.close} onSaved={pane.saved} /> : null;
	const edit =
		canEdit && chosen ? (
			<EditPanel
				key={pane.keyOf(Number(chosen.id))}
				list={chosen}
				lists={all}
				uses={uses(chosen)}
				complete={complete}
				gone={!found}
				justSaved={pane.justSaved(Number(chosen.id))}
				onClose={pane.close}
				onSaved={pane.saved}
				onDeleted={pane.leave}
			/>
		) : null;
	const address = params.get("address") ?? "";
	const addName =
		canEdit && id === "new-name" ? (
			<NamePanel key={address} address={address} names={names} onClose={pane.close} onSaved={pane.saved} />
		) : null;
	const editName =
		canEdit && chosenName ? (
			<NamePanel
				key={pane.keyOf(chosenName.id)}
				name={chosenName}
				names={names}
				gone={!foundName}
				justSaved={pane.justSaved(chosenName.id)}
				onClose={pane.close}
				onSaved={pane.saved}
				onDeleted={pane.leave}
			/>
		) : null;
	const picked = add ?? addName ?? edit ?? editName;

	return (
		<SplitPage
			glow="ip"
			pane={picked}
			aside={
				<>
					<PageTitle
						title={
							!listsLoaded ? (
								<T id="ui.error.lists" />
							) : proxyHosts?.length && all.length ? (
								<T id="ui.access.title" data={{ guarded, total: proxyHosts.length }} />
							) : (
								<T id="ui.access.title.lists" data={{ count: all.length }} />
							)
						}
					>
						<T id="ui.access.about" />
					</PageTitle>
					{all.length || canEdit ? (
						<FindAndAdd
							value={query}
							onChange={setQuery}
							label={intl.formatMessage({ id: "ui.access.find" })}
							add={canEdit ? { to: "/access/new", label: <T id="ui.step.access.new" /> } : undefined}
						/>
					) : null}
				</>
			}
		>
			<div className="grid min-w-0 content-start gap-3 lg:pt-6">
				{failed.map(({ type, message, retry }) => (
					<LoadFailed
						key={type}
						title={<T id={`ui.error.${type}`} />}
						message={message}
						retry={
							<Button onClick={retry}>
								<T id="ui.retry" />
							</Button>
						}
					/>
				))}
				{listsLoaded && id && !/^new(-name)?$/.test(id) && !chosen && !chosenName ? (
					<div role="alert">
						<Note>
							<T id="ui.access.unknown" />
						</Note>
					</div>
				) : null}
				{shown.map((list) => {
					const { hosts, paths, unseen } = uses(list);
					if (picked) {
						return (
							<ListRow
								key={list.id}
								list={list}
								places={places}
								uses={hosts.length + paths.length + unseen}
							/>
						);
					}
					return (
						<ListCard
							key={list.id}
							list={list}
							lists={lists}
							names={names}
							places={places}
							hosts={itemsOf(list)}
							paths={paths}
							unseen={unseen}
							complete={complete}
							owner={list.owner && list.owner.id !== me.data?.id ? list.owner.name : undefined}
							canEdit={canEdit}
							canConfigure={isAdmin(roles)}
						/>
					);
				})}
				{listsLoaded && !all.length ? (
					<p className="py-2 text-lg text-mute">
						<T id={canEdit ? "ui.access.empty.add" : "ui.access.empty"} />
					</p>
				) : null}
				{all.length && !shown.length ? (
					<p className="py-6 text-lg text-mute">
						<T id="ui.access.nothing" />
					</p>
				) : null}
				{listsLoaded ? <Names names={names} lists={all} search={text} canEdit={canEdit} /> : null}
			</div>
		</SplitPage>
	);
}

interface EditProps {
	list: AccessList;
	lists: AccessList[];
	uses: ListUses;
	complete: boolean;
	gone: boolean;
	justSaved: boolean;
	onClose: () => void;
	onSaved: (id: number) => void;
	onDeleted: () => void;
}

const join = (parts: string[]) => new Intl.ListFormat(getLocale(), { type: "conjunction" }).format(parts);

function EditPanel({ list, lists, uses, complete, gone, onDeleted, ...rest }: EditProps) {
	const queryClient = useQueryClient();
	const [asking, setAsking] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const count = uses.hosts.length + uses.paths.length + uses.unseen;

	const remove = async () => {
		setBusy(true);
		setError(null);
		try {
			await deleteAccessList(Number(list.id));
			onDeleted();
		} catch (failure) {
			setError((failure as Error).message);
			setBusy(false);
		} finally {
			for (const key of ["access-lists", "proxy-hosts", "proxy-host", "audit-logs", "host-report"]) {
				queryClient.invalidateQueries({ queryKey: [key] });
			}
		}
	};

	return (
		<>
			<ListPanel
				list={list}
				lists={lists}
				about={
					<T id={count || complete ? "ui.list.edit.text" : "ui.list.edit.text.unknown"} data={{ count }} />
				}
				gone={gone}
				{...rest}
				onDelete={() => setAsking(true)}
			/>
			<Confirm
				open={asking}
				title={<T id="ui.host.delete" data={{ name: list.name }} />}
				confirm={<T id="action.delete" />}
				cancel={<T id="cancel" />}
				busy={busy}
				onConfirm={remove}
				onCancel={() => setAsking(false)}
			>
				<Consequences uses={uses} complete={complete} />
				{error ? (
					<p role="alert" className="wrap-anywhere mt-3 font-medium text-bad">
						{error}
					</p>
				) : null}
			</Confirm>
		</>
	);
}

/** What deleting a list does to the hosts behind it */
function Consequences({ uses, complete }: { uses: ListUses; complete: boolean }) {
	const { opened, moved, unseen } = uses;
	const hosts = opened.hosts.length + unseen;
	const names = [
		...opened.hosts.map((host) => host.domainNames[0]),
		...(unseen ? [intl.formatMessage({ id: "ui.list.others" }, { count: unseen })] : []),
	];
	return (
		<>
			{hosts ? (
				<Note tone="bad">
					<T id="ui.list.delete.public" data={{ count: hosts, hosts: join(names) }} />
				</Note>
			) : null}
			{opened.paths.length ? (
				<Note tone="bad">
					<T
						id="ui.list.delete.public.paths"
						data={{ count: opened.paths.length, paths: join(opened.paths) }}
					/>
				</Note>
			) : null}
			{moved.length ? (
				<p className="mt-3">
					<T id="ui.list.delete.moved" data={{ hosts: join(moved.map((host) => host.domainNames[0])) }} />
				</p>
			) : null}
			{complete ? null : (
				<Note tone="bad">
					<T id="ui.list.delete.unknown" />
				</Note>
			)}
			<p className="mt-3">
				<T
					id={
						hosts || opened.paths.length || moved.length || !complete
							? "ui.undo.not"
							: "ui.list.delete.unused"
					}
				/>
			</p>
		</>
	);
}
