import { IconMapPin, IconPlus, IconShield } from "@tabler/icons-react";
import { type ReactNode, useId } from "react";
import { Link, NavLink } from "react-router-dom";
import type { AccessList } from "src/api/backend";
import { Button } from "src/components/ui/button";
import { parseRange } from "src/features/hosts/lib/address";
import type { AddressName, NamedRange } from "src/features/hosts/lib/names";
import { isSameRange, TAILNET } from "src/features/hosts/lib/reach";
import { getLocale, T } from "src/locale";
import { usePaneLink } from "src/shell/usePane";

/** The lists with a rule for exactly one of these ranges */
const listsWith = (ranges: NamedRange[], lists: AccessList[]) =>
	lists.filter((list) =>
		list.clients?.some(({ address }) => {
			const rule = parseRange(address);
			return !!rule && ranges.some((part) => isSameRange(part.range, rule));
		}),
	);

interface Props {
	names: AddressName[];
	lists: AccessList[];
	/** What is searched for, in lower case */
	search: string;
	canEdit: boolean;
}

/** What addresses are called, and a way to give one a name */
export function Names({ names, lists, search, canEdit }: Props) {
	const id = useId();
	const link = usePaneLink();
	const matches = (name: string, ranges: NamedRange[]) =>
		[name, ...ranges.map(({ address }) => address)].some((part) => part.toLowerCase().includes(search));
	const shown = names.filter(({ name, ranges, inUse }) => !inUse && matches(name, ranges));
	// Someone can have another word for all of it
	const isRenamed = TAILNET.every((part) =>
		names.some(({ ranges }) => ranges.some((own) => isSameRange(own.range, part.range))),
	);
	const tailnet = !isRenamed && matches("tailnet", TAILNET);

	if (!shown.length && (search ? !tailnet : !canEdit)) {
		return null;
	}

	return (
		<section aria-labelledby={id} className="@container mt-6">
			<div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 px-1">
				<div className="min-w-0 flex-1 basis-64">
					<h2 id={id} className="font-semibold text-xl leading-tight tracking-[-0.02em]">
						<T id="ui.names" />
					</h2>
					<p className="text-mute">
						<T id="ui.names.text" />
					</p>
				</div>
				{canEdit ? (
					<Button asChild>
						<Link to="/access/new-name" {...link}>
							<IconPlus size={16} aria-hidden="true" />
							<T id="ui.names.add" />
						</Link>
					</Button>
				) : null}
			</div>
			<ul className="grid @2xl:grid-cols-2 gap-2">
				{shown.map(({ id: key, name, ranges }) => {
					const content = (
						<Row icon={IconMapPin} name={name} ranges={ranges}>
							<Uses lists={listsWith(ranges, lists)} />
						</Row>
					);
					return (
						<li key={key} className="min-w-0">
							{canEdit ? (
								<NavLink
									to={`/access/${key}`}
									{...link}
									className="block h-full rounded-2xl bg-up transition-colors hover:bg-up2 aria-[current=page]:bg-up2"
								>
									{content}
								</NavLink>
							) : (
								<div className="h-full rounded-2xl bg-up">{content}</div>
							)}
						</li>
					);
				})}
				{tailnet ? (
					<li className="min-w-0 rounded-2xl border border-dashed">
						<Row icon={IconShield} name={<T id="ui.place.tailnet" />} ranges={TAILNET}>
							<T id="ui.names.built-in" />
						</Row>
					</li>
				) : null}
			</ul>
		</section>
	);
}

function Uses({ lists }: { lists: AccessList[] }) {
	const names = new Intl.ListFormat(getLocale(), { type: "conjunction" }).format(lists.map(({ name }) => name));
	return <T id={lists.length ? "ui.names.lists" : "ui.names.lists.none"} data={{ lists: names }} />;
}

interface RowProps {
	icon: typeof IconMapPin;
	name: ReactNode;
	ranges: NamedRange[];
	children: ReactNode;
}

function Row({ icon: Icon, name, ranges, children }: RowProps) {
	return (
		<div className="flex items-start gap-3 px-3.5 py-3">
			<span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-tile text-mute">
				<Icon size={18} />
			</span>
			<div className="wrap-anywhere min-w-0">
				<b className="block font-semibold text-[17px] leading-tight tracking-[-0.01em]">
					<bdi>{name}</bdi>
				</b>
				<span className="block text-sm">
					{ranges.map(({ address }, index) => (
						<span key={address}>
							{index ? ", " : null}
							<bdi>{address}</bdi>
						</span>
					))}
				</span>
				<span className="block text-mute text-sm">{children}</span>
			</div>
		</div>
	);
}
