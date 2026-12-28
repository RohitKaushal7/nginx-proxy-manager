import { IconTrash, IconX } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import {
	type AccessList,
	createAccessList,
	deleteAccessList,
	getAccessList,
	getProxyHosts,
	type ProxyHost,
	updateAccessList,
} from "src/api/backend";
import { Button } from "src/components/ui/button";
import { Confirm } from "src/components/ui/confirm";
import { useDiscard } from "src/components/ui/discard";
import { Input } from "src/components/ui/input";
import type { Problem } from "src/features/host/lib/validate";
import { Note } from "src/features/host/Step";
import { parseRange } from "src/features/hosts/lib/address";
import { type AddressName, readName, toStoredName } from "src/features/hosts/lib/names";
import { isSameRange } from "src/features/hosts/lib/reach";
import { usePermissions } from "src/features/usePermissions";
import { cn } from "src/lib/utils";
import { intl, T } from "src/locale";
import { PROXY_HOSTS, VIEW } from "src/modules/Permissions";
import { Pane } from "src/shell/Pane";
import { Overlay } from "./ListPanel";

interface NameDraft {
	name: string;
	addresses: string[];
}

const toDraft = (name?: AddressName | null, address = ""): NameDraft => ({
	name: name?.name ?? "",
	addresses: name?.ranges.map((part) => part.address) ?? [address],
});

const clean = ({ name, addresses }: NameDraft): NameDraft => ({
	name: name.trim(),
	addresses: addresses.map((address) => address.trim()).filter(Boolean),
});

const isSame = (a: NameDraft, b: NameDraft) => JSON.stringify(a) === JSON.stringify(b);

const check = ({ name, addresses }: NameDraft, others: AddressName[]): Problem | null => {
	if (!name) {
		return { id: "ui.name.problem.name" };
	}
	if (others.some((other) => other.name.toLowerCase() === name.toLowerCase())) {
		return { id: "ui.name.problem.taken", data: { name } };
	}
	if (!addresses.length) {
		return { id: "ui.name.problem.empty" };
	}
	const ranges = addresses.map((address) => ({ address, range: parseRange(address) }));
	for (const [index, { address, range }] of ranges.entries()) {
		if (!range) {
			return { id: "ui.list.problem.address", data: { address } };
		}
		if (/\/0+$/.test(address)) {
			return { id: "ui.name.problem.everything", data: { address } };
		}
		if (ranges.slice(0, index).some((before) => before.range && isSameRange(before.range, range))) {
			return { id: "ui.name.problem.twice", data: { address } };
		}
		const other = others.find(({ ranges: known }) => known.some((part) => isSameRange(part.range, range)));
		if (other) {
			return { id: "ui.name.problem.named", data: { address, name: other.name } };
		}
	}
	return null;
};

interface Props {
	/** Leave out for a new one */
	name?: AddressName;
	/** What a new one is for */
	address?: string;
	/** Every name there is */
	names: AddressName[];
	/** Someone else deleted it while it was open */
	gone?: boolean;
	/** On top of the page, instead of in the pane */
	overlay?: boolean;
	justSaved?: boolean;
	onClose: () => void;
	onSaved: (id: number) => void;
	onDeleted?: () => void;
}

/** Gives a name to one or more addresses, or changes it */
export function NamePanel(props: Props) {
	const { name, address, names, gone, overlay, justSaved, onClose, onSaved, onDeleted } = props;
	const id = useId();
	const queryClient = useQueryClient();
	const { may } = usePermissions();
	const [saved, setSaved] = useState(() => toDraft(name, address));
	const [draft, setDraft] = useState(saved);
	const [problem, setProblem] = useState<ReactNode>(null);
	const [busy, setBusy] = useState(false);
	const [asking, setAsking] = useState(false);
	// Closed in the meantime: the name is saved, but nothing else happens
	const shown = useRef(true);
	useEffect(() => {
		shown.current = true;
		return () => {
			shown.current = false;
		};
	}, []);

	const { addresses } = draft;
	const cleaned = clean(draft);
	const { close, question } = useDiscard({ dirty: !isSame(cleaned, clean(saved)), busy, overlay, onClose });

	const refresh = () =>
		Promise.all(
			["access-lists", "access-list", "audit-logs"].map((key) =>
				queryClient.invalidateQueries({ queryKey: [key] }),
			),
		);

	/** The name as it is stored now. In another interface someone can have put it on a host, as an access list. */
	const current = async (stored: AddressName): Promise<AddressName | null> => {
		const [list, hosts] = await Promise.all([
			getAccessList(stored.id, ["items", "clients"]),
			may(PROXY_HOSTS, VIEW) ? getProxyHosts() : ([] as ProxyHost[]),
		]);
		const now = readName(list, hosts);
		return now?.inUse ? null : now;
	};

	const run = async (work: () => Promise<void>) => {
		setBusy(true);
		setProblem(null);
		try {
			await work();
		} catch (error) {
			setProblem((error as Error).message);
			setBusy(false);
			setAsking(false);
			// NPM can store something and fail later on
			refresh();
		}
	};

	/** Stops when it became something else, and hands over what someone changed */
	const isUntouched = async (stored: AddressName) => {
		const now = await current(stored);
		if (now && isSame(toDraft(now), saved)) {
			return true;
		}
		if (now) {
			const fresh = toDraft(now);
			setDraft({
				name: draft.name === saved.name ? fresh.name : draft.name,
				addresses:
					JSON.stringify(draft.addresses) === JSON.stringify(saved.addresses)
						? fresh.addresses
						: draft.addresses,
			});
			setSaved(fresh);
		}
		setProblem(<T id={now ? "ui.name.clash" : "ui.name.used"} />);
		setBusy(false);
		setAsking(false);
		refresh();
		return false;
	};

	const save = () => {
		const found = check(
			cleaned,
			names.filter((other) => other.id !== name?.id),
		);
		if (found) {
			setProblem(<T {...found} />);
			return;
		}
		run(async () => {
			if (name && !(await isUntouched(name))) {
				return;
			}
			const values = {
				name: toStoredName(cleaned.name),
				satisfyAny: false,
				passAuth: false,
				items: [],
				clients: cleaned.addresses.map((one) => ({ address: one, directive: "allow" })),
			} as unknown as AccessList;
			const result = name ? await updateAccessList({ ...values, id: name.id }) : await createAccessList(values);
			await refresh();
			if (shown.current) {
				onSaved(Number(result.id));
			}
		});
	};

	const remove = () =>
		run(async () => {
			if (name && (await isUntouched(name))) {
				await deleteAccessList(name.id);
				onDeleted?.();
				refresh();
			}
		});

	const change = (index: number, next: string[]) =>
		setDraft({ ...draft, addresses: [...addresses.slice(0, index), ...next, ...addresses.slice(index + 1)] });
	const label = (key: string, index: number) =>
		intl.formatMessage({ id: `ui.list.address${key}` }, { number: index + 1 });

	const Frame = overlay ? Overlay : Pane;
	return (
		<Frame
			onClose={close}
			saved={justSaved}
			title={name ? <bdi>{name.name}</bdi> : <T id="ui.name.new" />}
			description={<T id="ui.name.text" />}
			footer={
				<div className="flex w-full flex-wrap items-center justify-end gap-3">
					{problem ? (
						<p role="alert" className="wrap-anywhere min-w-0 flex-1 basis-56 font-medium text-bad text-sm">
							{problem}
						</p>
					) : null}
					{onDeleted && name && !gone ? (
						<Button
							disabled={busy}
							className={cn("text-bad", !problem && "me-auto")}
							onClick={() => setAsking(true)}
						>
							<IconTrash size={16} aria-hidden="true" />
							<T id="action.delete" />
						</Button>
					) : null}
					<Button variant="solid" disabled={busy || gone} onClick={save}>
						<T id={busy ? "ui.save.busy" : name ? "save" : "ui.name.create"} />
					</Button>
				</div>
			}
		>
			{gone ? (
				<div role="alert" className="mb-4">
					<Note tone="bad">
						<T id="ui.name.gone" />
					</Note>
				</div>
			) : null}
			<label htmlFor={id} className="mb-1.5 block text-mute text-sm">
				<T id="ui.list.name" />
			</label>
			<Input
				id={id}
				// The address is filled in already, so this is all there is to do
				autoFocus={overlay}
				autoComplete="off"
				maxLength={100}
				placeholder={intl.formatMessage({ id: "ui.name.example" })}
				value={draft.name}
				onChange={(e) => setDraft({ ...draft, name: e.target.value })}
				onKeyDown={(e) => {
					if (e.key === "Enter" && !e.nativeEvent.isComposing && !busy && !gone) {
						save();
					}
				}}
			/>

			<section className="mt-7">
				<h3 className="font-semibold text-lg tracking-[-0.015em]">
					<T id="ui.list.rules" />
				</h3>
				<p className="mb-3 text-mute text-sm">
					<T id="ui.name.addresses.text" />
				</p>
				<div className="grid gap-2">
					{addresses.map((one, index) => (
						<div key={index} className="flex gap-2">
							<Input
								className="h-11 flex-1 rounded-xl"
								dir="ltr"
								autoComplete="off"
								autoCapitalize="none"
								spellCheck={false}
								placeholder="192.168.1.0/24"
								aria-label={label("", index)}
								value={one}
								onChange={(e) => change(index, [e.target.value])}
							/>
							{addresses.length > 1 ? (
								<Button
									variant="ghost"
									size="icon"
									className="-me-2 w-8 self-center"
									aria-label={label(".remove", index)}
									onClick={() => change(index, [])}
								>
									<IconX size={18} aria-hidden="true" />
								</Button>
							) : null}
						</div>
					))}
					<Button className="justify-self-start" onClick={() => change(addresses.length, [""])}>
						<T id="ui.list.address.add" />
					</Button>
				</div>
			</section>
			<Confirm
				open={asking}
				title={<T id="ui.host.delete" data={{ name: name?.name ?? "" }} />}
				confirm={<T id="action.delete" />}
				cancel={<T id="cancel" />}
				busy={busy}
				onConfirm={remove}
				onCancel={() => setAsking(false)}
			>
				<T id="ui.name.delete.text" />
			</Confirm>
			{question}
		</Frame>
	);
}
