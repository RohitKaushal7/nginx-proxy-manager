import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { type AccessList, deleteAccessList } from "src/api/backend";
import { Button } from "src/components/ui/button";
import { Confirm } from "src/components/ui/confirm";
import { FindAndAdd } from "src/components/ui/find-and-add";
import { Note } from "src/features/host/Step";
import { describeList } from "src/features/hosts/lib/groups";
import { useHostMap } from "src/features/hosts/useHostMap";
import { usePermissions } from "src/features/usePermissions";
import { getLocale, intl, T } from "src/locale";
import { ACCESS_LISTS, MANAGE } from "src/modules/Permissions";
import { Loading } from "src/shell/Message";
import { LoadFailed, PageTitle, SplitPage } from "src/shell/SplitPage";
import { ListCard } from "./ListCard";
import { ListPanel } from "./ListPanel";
import { type ListUses, usesOfList } from "./lib/lists";

/** Every access list, who it lets in and what is behind it */
export default function AccessPage() {
	const { id } = useParams();
	const navigate = useNavigate();
	const { me, may } = usePermissions();
	const { lists, places, groups, proxyHosts, errors, isLoading, listsLoaded } = useHostMap();
	const [query, setQuery] = useState("");

	if (isLoading) {
		return <Loading />;
	}

	const canEdit = may(ACCESS_LISTS, MANAGE);
	const all = [...lists.values()];
	const uses = (list: AccessList) => usesOfList(Number(list.id), proxyHosts ?? []);
	const itemsOf = (list: AccessList) => groups.find((group) => group.id === `list-${list.id}`)?.hosts ?? [];

	const text = query.trim().toLowerCase();
	const matches = (list: AccessList) =>
		[
			list.name,
			...(list.items ?? []).map(({ username }) => username),
			...(list.clients ?? []).map(({ address }) => address),
			...itemsOf(list).map((host) => host.search),
		].some((part) => part.toLowerCase().includes(text));
	const shown = all
		.filter(matches)
		.sort(
			(a, b) =>
				describeList(a).rank - describeList(b).rank || a.name.localeCompare(b.name, "en", { numeric: true }),
		);

	const chosen = lists.get(Number(id));
	const close = () => navigate("/access", { replace: true, preventScrollReset: true });
	const guarded = groups.filter(({ kind }) => kind === "list").flatMap(({ hosts }) => hosts).length;
	// Without its lists the page has nothing to say about hosts
	const failed = errors.filter(({ type }) => type !== "redirection" && type !== "stream" && type !== "dead");

	return (
		<SplitPage
			glow="ip"
			aside={
				<>
					<PageTitle
						title={
							proxyHosts?.length && all.length ? (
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
				{shown.map((list) => {
					const { hosts, paths } = uses(list);
					return (
						<ListCard
							key={list.id}
							list={list}
							lists={lists}
							places={places}
							hosts={itemsOf(list)}
							paths={paths.filter((host) => !itemsOf(list).some((item) => item.id === host.id))}
							unseen={Math.max(Number(list.proxyHostCount ?? 0) - hosts.length, 0)}
							owner={list.owner && list.owner.id !== me.data?.id ? list.owner.name : undefined}
							canEdit={canEdit}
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
			</div>
			{canEdit && id === "new" ? <ListPanel lists={all} onClose={close} onSaved={close} /> : null}
			{canEdit && chosen ? <EditPanel list={chosen} lists={all} uses={uses(chosen)} onClose={close} /> : null}
		</SplitPage>
	);
}

interface EditProps {
	list: AccessList;
	lists: AccessList[];
	uses: ListUses;
	onClose: () => void;
}

function EditPanel({ list, lists, uses, onClose }: EditProps) {
	const queryClient = useQueryClient();
	const [asking, setAsking] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const count = Math.max(Number(list.proxyHostCount ?? 0), uses.hosts.length);
	const unseen = count - uses.hosts.length;
	const names = (hosts: ListUses["hosts"], more = 0) =>
		new Intl.ListFormat(getLocale(), { type: "conjunction" }).format([
			...hosts.map((host) => host.domainNames[0]),
			...(more ? [intl.formatMessage({ id: "ui.list.others" }, { count: more })] : []),
		]);

	const remove = async () => {
		setBusy(true);
		setError(null);
		try {
			await deleteAccessList(Number(list.id));
			onClose();
		} catch (failure) {
			setError((failure as Error).message);
			setBusy(false);
		} finally {
			for (const key of ["access-lists", "proxy-hosts", "proxy-host", "audit-logs", "host-report"]) {
				queryClient.invalidateQueries({ queryKey: [key] });
			}
		}
	};

	let effect: ReactNode = <T id="ui.list.delete.unused" />;
	if (count) {
		effect = (
			<Note tone="bad">
				<T id="ui.list.delete.public" data={{ count, hosts: names(uses.hosts, unseen) }} />
			</Note>
		);
	}

	return (
		<>
			<ListPanel
				key={list.id}
				list={list}
				lists={lists}
				hosts={count + uses.paths.length}
				onClose={onClose}
				onSaved={onClose}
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
				{count || !uses.paths.length ? effect : null}
				{uses.paths.length ? (
					<p className="mt-3">
						<T id="ui.list.delete.paths" data={{ count: uses.paths.length, hosts: names(uses.paths) }} />
					</p>
				) : null}
				{error ? (
					<p role="alert" className="wrap-anywhere mt-3 font-medium text-bad">
						{error}
					</p>
				) : null}
			</Confirm>
		</>
	);
}
