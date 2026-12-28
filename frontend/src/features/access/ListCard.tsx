import { IconBan, IconCheck, IconKey, IconPencil, IconTag, IconUser } from "@tabler/icons-react";
import { type ReactNode, useId } from "react";
import { Link, NavLink } from "react-router-dom";
import type { AccessList, ProxyHost } from "src/api/backend";
import { Button } from "src/components/ui/button";
import { aboutList, GATES } from "src/features/hosts/describe";
import { HostTile } from "src/features/hosts/HostTile";
import { describeList, type HostItem } from "src/features/hosts/lib/groups";
import type { AddressName } from "src/features/hosts/lib/names";
import { listReach, type Place, placeOfRange } from "src/features/hosts/lib/reach";
import { placeName } from "src/features/hosts/PlaceIcon";
import { cn } from "src/lib/utils";
import { intl, T } from "src/locale";
import { usePaneLink } from "src/shell/usePane";
import { GateDrawing } from "./GateDrawing";
import { LoginPages } from "./LoginPages";

interface Props {
	list: AccessList;
	lists: Map<number, AccessList>;
	names: AddressName[];
	places: Place[];
	/** The hosts it decides for */
	hosts: HostItem[];
	/** Hosts that only use it for some of their paths */
	paths: ProxyHost[];
	/** Hosts this user can't see */
	unseen: number;
	/** Every use of the list is known */
	complete: boolean;
	/** Set when the list belongs to someone else */
	owner?: string;
	canEdit: boolean;
	/** Whether this user may change the login page of the hosts */
	canConfigure: boolean;
}

/** An access list as a gate: who comes from where, what they get, and what is behind it */
export function ListCard(props: Props) {
	const { list, lists, names, places, hosts, paths, unseen, complete, owner, canEdit, canConfigure } = props;
	const id = useId();
	const link = usePaneLink();
	const about = describeList(list);
	const items = list.items ?? [];
	const clients = list.clients ?? [];
	const sites = hosts.flatMap(({ proxy }) => proxy ?? []);
	// Without an allowed address there is still the login
	const either = !!list.satisfyAny && items.length > 0;

	return (
		<section
			aria-labelledby={id}
			style={{ "--tone": `var(--${about.tone})` } as React.CSSProperties}
			className="@container min-w-0 rounded-[18px] bg-(--tone)/7 px-4 py-3.5 sm:px-5"
		>
			<div className="flex items-start gap-3">
				<div className="min-w-0 flex-1 pt-1">
					<h2 id={id} className="wrap-anywhere font-semibold text-xl leading-tight tracking-[-0.02em]">
						{list.name}
					</h2>
					<p className="text-mute">
						<T {...aboutList({ ...about, list }, places)} />
						{owner ? (
							<>
								{" · "}
								<T id="ui.owner" data={{ name: owner }} />
							</>
						) : null}
					</p>
				</div>
				{canEdit ? (
					<Button asChild className="bg-(--tone)/12 hover:bg-(--tone)/22">
						<Link
							to={`/access/${list.id}`}
							{...link}
							aria-label={intl.formatMessage({ id: "ui.list.edit" }, { name: list.name })}
						>
							<IconPencil size={16} aria-hidden="true" />
							<T id="action.edit" />
						</Link>
					</Button>
				) : null}
			</div>
			<div className="mt-3 grid @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-x-8 gap-y-4">
				<div className="grid content-start gap-3.5">
					<GateDrawing list={list} places={places} />
					{items.length ? (
						<Facts title="ui.list.logins">
							{items.map(({ username }) => (
								<Chip key={username} icon={IconUser}>
									{username}
								</Chip>
							))}
						</Facts>
					) : null}
					{items.length && sites.length ? (
						<LoginPages hosts={sites} lists={lists} canEdit={canConfigure} />
					) : null}
					{clients.length ? (
						<Facts title="ui.list.rules" ordered>
							{clients.map(({ address, directive }, index) => (
								<Chip
									key={index}
									icon={directive === "allow" ? IconCheck : IconBan}
									label={`action.${directive}`}
									muted={directive === "deny"}
								>
									<Address address={address} names={names} canName={canEdit && address !== "all"} />
								</Chip>
							))}
							{clients.some(({ address }) => address === "all") ? null : (
								<Chip
									icon={either ? IconKey : IconBan}
									label={either ? "ui.gate.login" : "action.deny"}
									muted={!either}
								>
									<T id="ui.list.rest" />
								</Chip>
							)}
						</Facts>
					) : null}
				</div>
				<div className="min-w-0">
					{hosts.length ? (
						<ul className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-0.5">
							{hosts.map((host) => (
								<li key={host.id} className="min-w-0">
									<HostTile host={host} lists={lists} place={places[0]} />
								</li>
							))}
						</ul>
					) : null}
					{unseen ? (
						<p className="px-1.5 py-1 text-mute">
							<T id={hosts.length ? "ui.list.unseen.more" : "ui.list.unseen"} data={{ count: unseen }} />
						</p>
					) : null}
					{paths.length ? (
						<p className="wrap-anywhere px-1.5 py-1 text-mute text-sm">
							<T id="ui.list.paths" />{" "}
							{paths.map((host, index) => (
								<span key={host.id}>
									{index ? ", " : null}
									<Link
										to={`/hosts/proxy/${host.id}`}
										viewTransition
										className="text-text underline decoration-line underline-offset-3 hover:decoration-text"
									>
										{host.domainNames[0]}
									</Link>
								</span>
							))}
						</p>
					) : null}
					{hosts.length || unseen || paths.length ? null : (
						<p className="px-1.5 py-1 text-mute">
							<T id={complete ? "ui.list.no-hosts" : "ui.list.no-hosts.seen"} />
						</p>
					)}
				</div>
			</div>
		</section>
	);
}

/** The same in one line, for when one of them is open next to it */
export function ListRow({ list, places, uses }: { list: AccessList; places: Place[]; uses: number }) {
	const link = usePaneLink();
	const about = describeList(list);
	const { icon: Icon } = GATES[listReach(list, places[0])];
	return (
		<NavLink
			to={`/access/${list.id}`}
			{...link}
			style={{ "--tone": `var(--${about.tone})` } as React.CSSProperties}
			className="flex items-center gap-3 rounded-2xl bg-(--tone)/7 px-3.5 py-3 transition-colors hover:bg-(--tone)/14 aria-[current=page]:bg-(--tone)/22"
		>
			<span
				aria-hidden="true"
				className="grid size-9 shrink-0 place-items-center rounded-full bg-(--tone)/18 text-(--tone)"
			>
				<Icon size={18} stroke={2.2} />
			</span>
			<span className="wrap-anywhere min-w-0">
				<b className="block font-semibold text-[17px] leading-tight tracking-[-0.01em]">{list.name}</b>
				<span className="text-mute text-sm">
					<T {...aboutList({ ...about, list }, places)} />
					{" · "}
					<T id="ui.cert.hosts" data={{ count: uses }} />
				</span>
			</span>
		</NavLink>
	);
}

function Facts({ title, ordered, children }: { title: string; ordered?: boolean; children: ReactNode }) {
	const id = useId();
	const List = ordered ? "ol" : "ul";
	return (
		<div>
			<h3 id={id} className="mb-1.5 text-mute text-sm">
				<T id={title} />
			</h3>
			<List aria-labelledby={id} className="flex flex-wrap gap-1.5">
				{children}
			</List>
		</div>
	);
}

interface AddressProps {
	address: string;
	names: AddressName[];
	canName: boolean;
}

/** An address with its name, or a way to give it one */
function Address({ address, names, canName }: AddressProps) {
	const link = usePaneLink();
	const place = placeOfRange(address, names);
	if (place) {
		return (
			<>
				<bdi className="font-medium">{placeName(place)}</bdi> <bdi className="text-mute">{address}</bdi>
			</>
		);
	}
	if (!canName) {
		return <bdi>{address}</bdi>;
	}
	return (
		<Link
			to={`/access/new-name?address=${encodeURIComponent(address)}`}
			{...link}
			aria-label={intl.formatMessage({ id: "ui.name.this" }, { address })}
			className="group/name -me-1 flex min-h-7.5 pointer-coarse:min-h-11 items-center gap-1.5"
		>
			<bdi>{address}</bdi>
			<IconTag
				size={15}
				aria-hidden="true"
				className="shrink-0 text-mute transition-colors group-hover/name:text-text"
			/>
		</Link>
	);
}

interface ChipProps {
	icon: typeof IconUser;
	/** What the icon says */
	label?: string;
	muted?: boolean;
	children: ReactNode;
}

function Chip({ icon: Icon, label, muted, children }: ChipProps) {
	return (
		<li
			className={cn(
				"wrap-anywhere flex min-h-7.5 min-w-0 items-center gap-1.5 rounded-lg bg-(--tone)/12 px-2.5 text-sm",
				muted && "bg-up2 text-mute",
			)}
		>
			<Icon size={15} stroke={2.2} aria-hidden="true" className={cn("shrink-0", !muted && "text-(--tone)")} />
			{label ? (
				<span className="sr-only">
					<T id={label} />
				</span>
			) : null}
			<span className="min-w-0">{children}</span>
		</li>
	);
}
