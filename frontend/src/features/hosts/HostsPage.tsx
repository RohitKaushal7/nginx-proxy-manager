import { useState } from "react";
import { Button } from "src/components/ui/button";
import { cn } from "src/lib/utils";
import { T } from "src/locale";
import { Loading } from "src/shell/Message";
import { FindField } from "./FindField";
import { Headline } from "./Headline";
import { HostGroupCard, isGated } from "./HostGroupCard";
import { HostMap } from "./HostMap";
import { HostsView, useStoredView, ViewSwitch } from "./HostsView";
import { parseAdd } from "./lib/addInput";
import { countHosts, filterGroups, type HostGroup, hasManyDomains } from "./lib/groups";
import { PlaceSwitch } from "./PlaceSwitch";
import { type LoadError, useHostMap } from "./useHostMap";
import { usePlace } from "./usePlace";

const nothingYet: HostGroup = { id: "public", kind: "public", tone: "pub", hidden: false, hosts: [] };

export default function HostsPage() {
	const { groups, lists, places, errors, canAdd, isLoading } = useHostMap();
	const [place, setPlace] = usePlace(places);
	const [moves, setMoves] = useState(0);
	const [query, setQuery] = useState("");
	const [view, setView] = useStoredView();

	if (isLoading) {
		return <Loading />;
	}

	const hosts = groups.flatMap((group) => group.hosts);
	const isEmpty = !hosts.length && !errors.length;
	// The map stays as it is while a new host is typed
	const isAdding = canAdd.includes("proxy") && parseAdd(query) !== null;
	const shown = isAdding ? groups : filterGroups(groups, query);
	const gated = shown.filter(isGated);
	const others = shown.filter((group) => !isGated(group));

	return (
		<div className="grid gap-x-10 px-4 pb-10 sm:px-6 lg:grid-cols-[minmax(0,23rem)_minmax(0,1fr)] lg:px-9 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
			<div
				aria-hidden="true"
				className="pointer-events-none absolute -top-16 -z-10 h-190 w-full max-w-190 overflow-hidden bg-[radial-gradient(closest-side_at_30%_50%,var(--pub),transparent)] opacity-(--glow) [inset-inline-start:0]"
			/>
			<div className="relative z-10 grid content-start gap-4 pt-3 pb-7 lg:sticky lg:top-0 lg:self-start lg:pt-6">
				<Headline
					counts={countHosts(groups, lists, place)}
					place={place}
					hosts={hosts.length}
					failed={errors.length > 0}
					fix={hosts.find((host) => host.broken)?.href}
				/>
				{places.length > 1 ? (
					<PlaceSwitch
						places={places}
						place={place}
						onChange={(id) => {
							setPlace(id);
							setMoves(moves + 1);
						}}
					/>
				) : null}
				{hosts.length || canAdd.length ? (
					<FindField
						value={query}
						onChange={setQuery}
						firstMatch={shown[0]?.hosts[0]?.href}
						canAdd={canAdd}
						autoFocus={isEmpty}
					/>
				) : null}
				{hosts.length ? <ViewSwitch value={view} onChange={setView} /> : null}
			</div>
			<HostsView value={{ view, showDomain: hasManyDomains(groups) }}>
				<div className="grid min-w-0 content-start gap-3 lg:pt-6">
					{errors.map((error) => (
						<ErrorNote key={error.type} {...error} />
					))}
					{isEmpty ? (
						<HostMap
							groups={[nothingYet]}
							lists={lists}
							place={place}
							places={places}
							moves={0}
							empty={<T id={canAdd.includes("proxy") ? "ui.empty.add" : "ui.empty"} />}
						/>
					) : null}
					{gated.length ? (
						<HostMap groups={gated} lists={lists} place={place} places={places} moves={moves} />
					) : null}
					{others.length ? (
						<div
							className={cn(
								"grid gap-3 sm:ps-28 lg:ps-32",
								view === "tiles" && "sm:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))]",
							)}
						>
							{others.map((group) => (
								<HostGroupCard
									key={group.id}
									group={group}
									lists={lists}
									place={place}
									places={places}
								/>
							))}
						</div>
					) : null}
					{hosts.length && !shown.length ? (
						<p className="py-6 text-lg text-mute">
							<T id="ui.find.nothing" />
						</p>
					) : null}
				</div>
			</HostsView>
		</div>
	);
}

function ErrorNote({ type, message, retry }: LoadError) {
	return (
		<div role="alert" className="flex flex-wrap items-center gap-3 rounded-[18px] bg-bad/14 p-4">
			<p className="min-w-0 flex-1">
				<b className="block">
					<T id={`ui.error.${type}`} />
				</b>
				{message}
			</p>
			<Button onClick={retry}>
				<T id="ui.retry" />
			</Button>
		</div>
	);
}
