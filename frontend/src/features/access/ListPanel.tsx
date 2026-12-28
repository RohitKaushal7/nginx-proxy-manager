import { IconArrowUp, IconMapPin, IconShield, IconTrash, IconX } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import {
	type AccessList,
	type AccessListClient,
	createAccessList,
	getAccessList,
	updateAccessList,
} from "src/api/backend";
import { Button } from "src/components/ui/button";
import { useDiscard } from "src/components/ui/discard";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "src/components/ui/dropdown-menu";
import { Input } from "src/components/ui/input";
import { Select } from "src/components/ui/select";
import { Sheet } from "src/components/ui/sheet";
import { onlyChanges } from "src/features/host/lib/draft";
import type { Problem } from "src/features/host/lib/validate";
import { Option, Options } from "src/features/host/Option";
import { Note } from "src/features/host/Step";
import { aboutList } from "src/features/hosts/describe";
import { parseRange } from "src/features/hosts/lib/address";
import { describeList } from "src/features/hosts/lib/groups";
import type { AddressName } from "src/features/hosts/lib/names";
import { getPlaces, isSameRange, placeOfRange, TAILNET } from "src/features/hosts/lib/reach";
import { placeName } from "src/features/hosts/PlaceIcon";
import { useAddressNames } from "src/features/hosts/useAddressNames";
import { cn } from "src/lib/utils";
import { intl, T } from "src/locale";
import { Pane, type PaneProps } from "src/shell/Pane";
import { GateDrawing } from "./GateDrawing";
import { unusedRules } from "./lib/lists";

interface Login {
	username: string;
	/** Empty keeps the password that is stored for this username */
	password: string;
	/** The username as it is stored */
	saved?: string;
}

type Rule = Pick<AccessListClient, "address" | "directive">;

interface ListDraft {
	name: string;
	satisfyAny: boolean;
	passAuth: boolean;
	items: Login[];
	clients: Rule[];
}

const toDraft = (list?: AccessList): ListDraft => ({
	name: list?.name ?? "",
	satisfyAny: !!list?.satisfyAny,
	passAuth: !!list?.passAuth,
	items: (list?.items ?? []).map(({ username }) => ({ username, password: "", saved: username })),
	clients: (list?.clients ?? []).map(({ address, directive }) => ({ address, directive })),
});

/** Without the lines that were added but never filled in */
const clean = (draft: ListDraft): ListDraft => ({
	...draft,
	name: draft.name.trim(),
	items: draft.items.filter(({ username, password, saved }) => username.trim() || password || saved),
	clients: draft.clients
		.map((rule) => ({ ...rule, address: rule.address.trim() }))
		.filter(({ address }) => address !== ""),
});

const check = ({ name, items, clients }: ListDraft): Problem | null => {
	if (!name) {
		return { id: "ui.list.problem.name" };
	}
	if (!items.length && !clients.length) {
		return { id: "ui.list.problem.empty" };
	}
	// The password is stored with the username, so NPM would drop a login that only gets another name
	const renamed = items.find(({ username, password, saved }) => saved && saved !== username && !password);
	if (renamed?.username.trim()) {
		return { id: "ui.list.problem.renamed", data: { name: renamed.saved ?? "" } };
	}
	if (
		items.some(({ username, password, saved }) => !/^[^:\p{Cc}]+$/u.test(username) || !(password || saved)) ||
		items.some(({ username }) => !username.trim())
	) {
		return { id: "ui.list.problem.login" };
	}
	if (new Set(items.map(({ username }) => username)).size !== items.length) {
		return { id: "ui.list.problem.login-twice" };
	}
	const wrong = clients.find(({ address }) => address !== "all" && !parseRange(address));
	return wrong ? { id: "ui.list.problem.address", data: { address: wrong.address } } : null;
};

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

interface Props {
	/** Leave out for a new one */
	list?: AccessList;
	/** All lists, to name the places visitors come from */
	lists: AccessList[];
	/** What is known about the hosts that use it */
	about?: ReactNode;
	/** Someone else deleted it while it was open */
	gone?: boolean;
	/** On top of a page that is being edited itself, instead of in the pane */
	overlay?: boolean;
	justSaved?: boolean;
	onClose: () => void;
	onSaved: (id: number) => void;
	onDelete?: () => void;
}

/** Makes an access list, or changes one, and shows right away who would get in */
export function ListPanel({ list, lists, about, gone, overlay, justSaved, onClose, onSaved, onDelete }: Props) {
	const id = useId();
	const queryClient = useQueryClient();
	const [saved, setSaved] = useState(() => toDraft(list));
	const [draft, setDraft] = useState(saved);
	const [problem, setProblem] = useState<ReactNode>(null);
	const [busy, setBusy] = useState(false);
	// Closed in the meantime: the list is saved, but nothing else happens
	const shown = useRef(true);
	useEffect(() => {
		shown.current = true;
		return () => {
			shown.current = false;
		};
	}, []);

	const { names } = useAddressNames();
	const { items, clients } = draft;
	const cleaned = clean(draft);
	const change = (patch: Partial<ListDraft>) => setDraft({ ...draft, ...patch });
	const text = (name: string, number: number) => intl.formatMessage({ id: `ui.list.${name}` }, { number });
	const { close, question } = useDiscard({ dirty: !isSame(cleaned, clean(saved)), busy, overlay, onClose });

	const save = async () => {
		const found = check(cleaned);
		if (found) {
			setProblem(<T {...found} />);
			return;
		}
		setBusy(true);
		setProblem(null);
		if (list) {
			// Someone else can have closed a door in the meantime. Saving all of it would open that again.
			const now = await getAccessList(Number(list.id), ["items", "clients"]).then(
				toDraft,
				(error: Error) => error,
			);
			if (now instanceof Error || !isSame(now, saved)) {
				setBusy(false);
				if (now instanceof Error) {
					setProblem(now.message);
					return;
				}
				setDraft({ ...now, ...onlyChanges(draft, saved) });
				setSaved(now);
				setProblem(<T id="ui.list.clash" />);
				return;
			}
		}
		const values = {
			name: cleaned.name,
			satisfyAny: cleaned.satisfyAny,
			passAuth: cleaned.passAuth,
			items: cleaned.items.map(({ username, password }) => ({ username, password })),
			clients: cleaned.clients,
		} as AccessList;
		try {
			const result = list ? await updateAccessList({ ...values, id: list.id }) : await createAccessList(values);
			await queryClient.invalidateQueries({ queryKey: ["access-lists"] });
			if (shown.current) {
				onSaved(Number(result.id));
			}
		} catch (error) {
			setProblem((error as Error).message);
			setBusy(false);
		} finally {
			// Also after an error, because NPM can store a list and fail later on
			for (const key of ["access-lists", "access-list", "proxy-hosts", "proxy-host", "audit-logs"]) {
				queryClient.invalidateQueries({ queryKey: [key] });
			}
		}
	};

	const Frame = overlay ? Overlay : Pane;
	return (
		<Frame
			onClose={close}
			saved={justSaved}
			title={list ? <bdi>{list.name}</bdi> : <T id="ui.list.new" />}
			description={about ?? <T id="ui.list.new.text" />}
			footer={
				<div className="flex w-full flex-wrap items-center justify-end gap-3">
					{problem ? (
						<p role="alert" className="wrap-anywhere min-w-0 flex-1 basis-56 font-medium text-bad text-sm">
							{problem}
						</p>
					) : null}
					{onDelete && !gone ? (
						<Button disabled={busy} className={cn("text-bad", !problem && "me-auto")} onClick={onDelete}>
							<IconTrash size={16} aria-hidden="true" />
							<T id="action.delete" />
						</Button>
					) : null}
					<Button variant="solid" disabled={busy || gone} onClick={save}>
						<T id={busy ? "ui.save.busy" : list ? "save" : "ui.list.create"} />
					</Button>
				</div>
			}
		>
			{gone ? (
				<div role="alert" className="mb-4">
					<Note tone="bad">
						<T id="ui.list.gone" />
					</Note>
				</div>
			) : null}
			<Preview draft={cleaned} lists={lists.filter((other) => other.id !== list?.id)} names={names} />

			<label htmlFor={id} className="mt-6 mb-1.5 block text-mute text-sm">
				<T id="ui.list.name" />
			</label>
			<Input
				id={id}
				autoComplete="off"
				maxLength={255}
				value={draft.name}
				onChange={(e) => change({ name: e.target.value })}
			/>

			<Part title="ui.list.logins" about="ui.list.logins.text">
				{items.map((item, index) => {
					const replace = (next: Login[]) =>
						change({ items: [...items.slice(0, index), ...next, ...items.slice(index + 1)] });
					const keeps = !!item.saved && item.saved === item.username;
					return (
						<div key={index} className="flex gap-2">
							<Input
								className="h-11 flex-1 rounded-xl"
								autoComplete="off"
								placeholder={intl.formatMessage({ id: "username" })}
								aria-label={text("login.user", index + 1)}
								value={item.username}
								onChange={(e) => replace([{ ...item, username: e.target.value }])}
							/>
							<Input
								className="h-11 flex-1 rounded-xl"
								type="password"
								autoComplete="new-password"
								placeholder={intl.formatMessage({
									id: keeps ? "ui.list.login.unchanged" : "password",
								})}
								aria-label={text("login.password", index + 1)}
								value={item.password}
								onChange={(e) => replace([{ ...item, password: e.target.value }])}
							/>
							<Small icon={IconX} label={text("login.remove", index + 1)} onClick={() => replace([])} />
						</div>
					);
				})}
				<Button
					className="justify-self-start"
					onClick={() => change({ items: [...items, { username: "", password: "" }] })}
				>
					<T id="ui.list.login.add" />
				</Button>
			</Part>

			<Part title="ui.list.rules" about="ui.list.rules.text">
				<Rules rules={clients} names={names} onChange={(next) => change({ clients: next })} />
				<div className="flex flex-wrap gap-2">
					<Button onClick={() => change({ clients: [...clients, { directive: "allow", address: "" }] })}>
						<T id="ui.list.address.add" />
					</Button>
					<AddNamed
						names={names}
						rules={clients}
						onAdd={(added) => change({ clients: [...cleaned.clients, ...added] })}
					/>
				</div>
			</Part>

			{items.length ? (
				<div className="mt-4">
					<Options>
						{clients.length ? (
							<Option
								title="ui.list.any"
								text="ui.list.any.text"
								checked={draft.satisfyAny}
								onChange={(satisfyAny) => change({ satisfyAny })}
							/>
						) : null}
						<Option
							title="ui.list.pass"
							text="ui.list.pass.text"
							checked={draft.passAuth}
							onChange={(passAuth) => change({ passAuth })}
						/>
					</Options>
				</div>
			) : null}
			{question}
		</Frame>
	);
}

/** The same in a panel on top of the page */
export const Overlay = ({ saved: _, ...props }: PaneProps) => <Sheet open {...props} />;

/** Who gets in with the rules as they are now, before anything is saved */
function Preview({ draft, lists, names }: { draft: ListDraft; lists: AccessList[]; names: AddressName[] }) {
	const list = draft as unknown as AccessList;
	const about = describeList(list);
	const empty = !draft.items.length && !draft.clients.length;
	const places = getPlaces([list, ...lists], names);
	return (
		<section
			aria-label={intl.formatMessage({ id: "ui.list.preview" })}
			style={{ "--tone": `var(--${empty ? "mute" : about.tone})` } as React.CSSProperties}
			className="rounded-[18px] bg-(--tone)/9 px-4 py-3"
		>
			<p className={cn("font-semibold", !empty && "mb-1.5")} role="status">
				<T {...(empty ? { id: "ui.list.preview.empty" } : aboutList({ ...about, list }, places))} />
			</p>
			{empty ? null : <GateDrawing list={list} places={places} />}
		</section>
	);
}

interface AddNamedProps {
	names: AddressName[];
	rules: Rule[];
	onAdd: (rules: Rule[]) => void;
}

/** Adds the addresses of a name, without typing them */
function AddNamed({ names, rules, onAdd }: AddNamedProps) {
	const known = rules.flatMap(({ address }) => parseRange(address) ?? []);
	const options = [
		...names.map(({ id, name, ranges }) => ({ id: String(id), name, ranges, icon: IconMapPin })),
		{ id: "tailnet", name: intl.formatMessage({ id: "ui.place.tailnet" }), ranges: TAILNET, icon: IconShield },
	]
		.map((option) => ({
			...option,
			missing: option.ranges.filter((part) => !known.some((rule) => isSameRange(rule, part.range))),
		}))
		.filter(({ missing }) => missing.length);

	return options.length ? (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button>
					<T id="ui.list.address.named" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start">
				{options.map(({ id, name, icon: Icon, missing }) => (
					<DropdownMenuItem
						key={id}
						onSelect={() => onAdd(missing.map(({ address }) => ({ directive: "allow", address })))}
					>
						<Icon aria-hidden="true" />
						<span className="wrap-anywhere min-w-0">
							<bdi className="block">{name}</bdi>
							<bdi className="block text-[13px] text-mute leading-snug">
								{missing.map(({ address }) => address).join(", ")}
							</bdi>
						</span>
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	) : null;
}

interface RulesProps {
	rules: Rule[];
	names: AddressName[];
	onChange: (rules: Rule[]) => void;
}

/** Address rules in the order nginx goes through them */
function Rules({ rules, names, onChange }: RulesProps) {
	const id = useId();
	const unused = unusedRules(rules);
	const label = (name: string, index: number) => intl.formatMessage({ id: `ui.list.${name}` }, { number: index + 1 });

	return rules.map((rule, index) => {
		const replace = (next: Rule[]) => onChange([...rules.slice(0, index), ...next, ...rules.slice(index + 1)]);
		const place = placeOfRange(rule.address, names);
		const notes = [
			place && placeName(place),
			unused.has(index) && intl.formatMessage({ id: "ui.list.rule.unused" }),
		];
		const note = notes.filter(Boolean).join(" · ");
		return (
			<div key={index}>
				<div className="flex gap-2">
					<Select<Rule["directive"]>
						className="w-26 shrink-0"
						aria-label={label("rule", index)}
						options={[
							{ value: "allow", label: intl.formatMessage({ id: "action.allow" }) },
							{ value: "deny", label: intl.formatMessage({ id: "action.deny" }) },
						]}
						value={rule.directive}
						onChange={(directive) => replace([{ ...rule, directive }])}
					/>
					<Input
						className="h-11 flex-1 rounded-xl"
						dir="ltr"
						autoComplete="off"
						placeholder="192.168.1.0/24"
						aria-label={label("address", index)}
						aria-describedby={note ? `${id}-${index}` : undefined}
						value={rule.address}
						onChange={(e) => replace([{ ...rule, address: e.target.value }])}
					/>
					{rules.length > 1 ? (
						<Small
							icon={IconArrowUp}
							label={label("rule.up", index)}
							disabled={!index}
							onClick={() =>
								onChange([
									...rules.slice(0, index - 1),
									rule,
									rules[index - 1],
									...rules.slice(index + 1),
								])
							}
						/>
					) : null}
					<Small icon={IconX} label={label("address.remove", index)} onClick={() => replace([])} />
				</div>
				{note ? (
					<p id={`${id}-${index}`} className="mt-1 mb-1.5 text-mute text-sm">
						{note}
					</p>
				) : null}
			</div>
		);
	});
}

function Part({ title, about, children }: { title: string; about: string; children: ReactNode }) {
	return (
		<section className="mt-7">
			<h3 className="font-semibold text-lg tracking-[-0.015em]">
				<T id={title} />
			</h3>
			<p className="mb-3 text-mute text-sm">
				<T id={about} />
			</p>
			<div className="grid gap-2">{children}</div>
		</section>
	);
}

interface SmallProps {
	icon: typeof IconX;
	label: string;
	disabled?: boolean;
	onClick: () => void;
}

function Small({ icon: Icon, label, ...props }: SmallProps) {
	return (
		<Button variant="ghost" size="icon" className="-me-2 w-8 self-center" aria-label={label} {...props}>
			<Icon size={18} aria-hidden="true" />
		</Button>
	);
}
