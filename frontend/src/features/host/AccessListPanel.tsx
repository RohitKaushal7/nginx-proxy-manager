import { IconX } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { type AccessList, type AccessListClient, createAccessList } from "src/api/backend";
import { Button } from "src/components/ui/button";
import { Input } from "src/components/ui/input";
import { Select } from "src/components/ui/select";
import { Sheet } from "src/components/ui/sheet";
import { parseRange } from "src/features/hosts/lib/address";
import { intl, T } from "src/locale";
import type { Problem } from "./lib/validate";
import { Option, Options } from "./Option";

interface Login {
	username: string;
	password: string;
}

type Rule = Pick<AccessListClient, "address" | "directive">;

interface ListDraft {
	name: string;
	satisfyAny: boolean;
	passAuth: boolean;
	items: Login[];
	clients: Rule[];
}

const empty: ListDraft = { name: "", satisfyAny: false, passAuth: false, items: [], clients: [] };

/** Without the lines that were added but never filled in */
const clean = (draft: ListDraft): ListDraft => ({
	...draft,
	name: draft.name.trim(),
	items: draft.items.filter(({ username, password }) => username.trim() || password),
	clients: draft.clients
		.map((rule) => ({ ...rule, address: rule.address.trim() }))
		.filter(({ address }) => address !== ""),
});

const check = ({ name, items, clients }: ListDraft): Problem | null => {
	if (!name) {
		return { id: "ui.list.problem.name" };
	}
	if (!items.length && !clients.length) {
		return { id: "error.access.at-least-one" };
	}
	if (items.some(({ username, password }) => !/^[^:\p{Cc}]+$/u.test(username) || !password)) {
		return { id: "ui.list.problem.login" };
	}
	if (new Set(items.map(({ username }) => username)).size !== items.length) {
		return { id: "error.access.duplicate-usernames" };
	}
	const wrong = clients.find(({ address }) => address !== "all" && !parseRange(address));
	return wrong ? { id: "ui.list.problem.address", data: { address: wrong.address } } : null;
};

interface Props {
	open: boolean;
	onClose: () => void;
	onCreated: (id: number) => void;
}

/** Makes an access list without leaving the host */
export function AccessListPanel(props: Props) {
	// Starts empty every time it opens
	return props.open ? <Panel {...props} /> : null;
}

function Panel({ open, onClose, onCreated }: Props) {
	const id = useId();
	const queryClient = useQueryClient();
	const [draft, setDraft] = useState(empty);
	const [problem, setProblem] = useState<ReactNode>(null);
	const [busy, setBusy] = useState(false);
	// Closed in the meantime: the list is made, but no longer picked
	const shown = useRef(true);
	useEffect(() => {
		shown.current = true;
		return () => {
			shown.current = false;
		};
	}, []);
	const { items, clients } = draft;
	const change = (patch: Partial<ListDraft>) => setDraft({ ...draft, ...patch });
	const text = (name: string, number: number) => intl.formatMessage({ id: `ui.list.${name}` }, { number });

	const create = async () => {
		const cleaned = clean(draft);
		const found = check(cleaned);
		if (found) {
			setProblem(<T {...found} />);
			return;
		}
		setBusy(true);
		setProblem(null);
		try {
			const created = await createAccessList(cleaned as AccessList);
			await queryClient.invalidateQueries({ queryKey: ["access-lists"] });
			queryClient.invalidateQueries({ queryKey: ["audit-logs"] });
			if (shown.current) {
				onCreated(Number(created.id));
			}
		} catch (error) {
			setProblem((error as Error).message);
			setBusy(false);
		}
	};

	return (
		<Sheet
			open={open}
			onClose={onClose}
			title={<T id="ui.list.new" />}
			description={<T id="ui.list.new.text" />}
			footer={
				<div className="flex w-full flex-wrap items-center justify-end gap-3">
					{problem ? (
						<p role="alert" className="wrap-anywhere min-w-0 flex-1 basis-56 font-medium text-bad text-sm">
							{problem}
						</p>
					) : null}
					<Button variant="solid" disabled={busy} onClick={create}>
						<T id="ui.list.create" />
					</Button>
				</div>
			}
		>
			<label htmlFor={id} className="mb-1.5 block text-mute text-sm">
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
								placeholder={intl.formatMessage({ id: "password" })}
								aria-label={text("login.password", index + 1)}
								value={item.password}
								onChange={(e) => replace([{ ...item, password: e.target.value }])}
							/>
							<Remove label={text("login.remove", index + 1)} onClick={() => replace([])} />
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
				{clients.map((rule, index) => {
					const replace = (next: Rule[]) =>
						change({ clients: [...clients.slice(0, index), ...next, ...clients.slice(index + 1)] });
					return (
						<div key={index} className="flex gap-2">
							<Select<Rule["directive"]>
								className="w-28 shrink-0"
								aria-label={text("rule", index + 1)}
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
								aria-label={text("address", index + 1)}
								value={rule.address}
								onChange={(e) => replace([{ ...rule, address: e.target.value }])}
							/>
							<Remove label={text("address.remove", index + 1)} onClick={() => replace([])} />
						</div>
					);
				})}
				<Button
					className="justify-self-start"
					onClick={() => change({ clients: [...clients, { directive: "allow", address: "" }] })}
				>
					<T id="ui.list.address.add" />
				</Button>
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
		</Sheet>
	);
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

function Remove({ label, onClick }: { label: string; onClick: () => void }) {
	return (
		<Button variant="ghost" size="icon" className="-me-2 w-9 self-center" aria-label={label} onClick={onClick}>
			<IconX size={18} />
		</Button>
	);
}
