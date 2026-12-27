import { IconArrowLeft } from "@tabler/icons-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useBlocker, useNavigate, useParams, useSearchParams } from "react-router-dom";
import type { ProxyHost } from "src/api/backend";
import { Button } from "src/components/ui/button";
import { Confirm } from "src/components/ui/confirm";
import { parseAdd } from "src/features/hosts/lib/addInput";
import { describeList } from "src/features/hosts/lib/groups";
import { getPlaces } from "src/features/hosts/lib/reach";
import { usePlace } from "src/features/hosts/usePlace";
import { T } from "src/locale";
import { Loading, Message } from "src/shell/Message";
import { HostHeader } from "./HostHeader";
import { type HostDraft, isSame, normalize, onlyChanges, tidy, tlsOf, toDraft, withCertificate } from "./lib/draft";
import { journey, type StepId } from "./lib/journey";
import { readNginxError } from "./lib/nginxError";
import { findAccessList, findCertificate, newDraft } from "./lib/suggest";
import { validate } from "./lib/validate";
import { NginxNotice } from "./NginxNotice";
import { RouteSummary } from "./RouteSummary";
import { SaveBar } from "./SaveBar";
import type { StepState } from "./Step";
import { AccessStep } from "./steps/AccessStep";
import { AddressStep } from "./steps/AddressStep";
import { DestinationStep } from "./steps/DestinationStep";
import { EncryptionStep } from "./steps/EncryptionStep";
import { ExploitsStep } from "./steps/ExploitsStep";
import { ExtrasStep } from "./steps/ExtrasStep";
import { PathsStep } from "./steps/PathsStep";
import { useHandover, useHostActions } from "./useHostActions";
import { type HostData, type HostId, useHostData } from "./useHostData";
import { VisitPreview, VisitRun } from "./VisitPreview";

export default function HostPage() {
	const { id = "" } = useParams();
	return <Loader key={id} id={id === "new" ? "new" : Number(id)} />;
}

function Loader({ id }: { id: HostId }) {
	const data = useHostData(id);
	const usable = !data.error && (id === "new" || data.host !== null);
	// From then on refreshing in the background never replaces the page, which would lose what was typed
	const [ready, setReady] = useState(false);
	if (!ready && usable && !data.isLoading) {
		setReady(true);
	}

	if (!ready && data.isLoading) {
		return <Loading />;
	}
	if (!usable) {
		return (
			<Message
				title={<T id="ui.error.host" />}
				action={
					<div className="flex gap-2">
						<Button variant="solid" onClick={data.retry}>
							<T id="ui.retry" />
						</Button>
						<Button asChild>
							<Link to="/">
								<T id="ui.to-hosts" />
							</Link>
						</Button>
					</div>
				}
			>
				{data.error?.message}
			</Message>
		);
	}
	return <Editor id={id} data={data} />;
}

const ORDER: StepId[] = ["address", "encryption", "exploits", "paths", "access", "extras", "destination"];

/** What the page starts from: the host as it is saved, or an empty one */
const useStart = (host: ProxyHost | null) => {
	const [params] = useSearchParams();
	const add = params.get("add") ?? "";
	return useMemo(() => (host ? toDraft(host) : newDraft(parseAdd(add))), [host, add]);
};

function Editor({ id, data }: { id: HostId; data: HostData }) {
	const { may, host, hosts, lists, listNames, certificates } = data;
	const isNew = id === "new";
	const navigate = useNavigate();
	const arrived = useHandover(id);
	const start = useStart(host);
	// Only what was changed is kept, so everything else follows the server
	const [edits, setEdits] = useState<Partial<HostDraft>>(() =>
		arrived?.draft ? onlyChanges(arrived.draft, start) : {},
	);
	// Choices made for a new host, which suggestions leave alone
	const [byHand, setByHand] = useState({ list: false, certificate: false });
	const [checking, setChecking] = useState(false);
	const [error, setError] = useState(arrived?.error ?? null);
	const [saveFailed, setSaveFailed] = useState(!!arrived?.error);
	const [justSaved, setJustSaved] = useState(arrived?.saved ?? false);
	const [focus, setFocus] = useState<{ field: string } | null>(null);

	const suggest = (draft: HostDraft): HostDraft => {
		const domains = normalize(draft).domainNames;
		const suggested = byHand.list ? draft : { ...draft, accessListId: findAccessList(hosts, domains) };
		return byHand.certificate
			? suggested
			: withCertificate(
					suggested,
					findCertificate(certificates, domains)?.id ?? (may.addCertificates ? "new" : 0),
				);
	};

	const edited = { ...start, ...edits };
	const draft = isNew ? suggest(edited) : edited;
	const cleaned = normalize(draft, start);
	const changed = Object.keys(edits).length > 0 && !isSame(cleaned, start);
	const check = () => validate(tidy(draft, start));
	const problems = checking ? check() : {};

	const leaving = useRef(false);
	const actions = useHostActions({
		id,
		isAdmin: may.config,
		hosts,
		onLeave: () => {
			leaving.current = true;
		},
	});
	const blocker = useBlocker(
		({ currentLocation, nextLocation }) =>
			(changed || actions.busy) && !leaving.current && currentLocation.pathname !== nextLocation.pathname,
	);
	useEffect(() => {
		if (!changed && !actions.busy) {
			return;
		}
		const ask = (event: BeforeUnloadEvent) => event.preventDefault();
		window.addEventListener("beforeunload", ask);
		return () => window.removeEventListener("beforeunload", ask);
	}, [changed, actions.busy]);

	const page = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const field = focus && page.current?.querySelector<HTMLElement>(`[data-field="${focus.field}"]`);
		if (field) {
			const target = field.matches("input,button,textarea") ? field : field.querySelector("input");
			target?.focus();
		}
	}, [focus]);
	useEffect(() => {
		const timer = justSaved ? setTimeout(() => setJustSaved(false), 4000) : undefined;
		return () => clearTimeout(timer);
	}, [justSaved]);

	const lastStep = useRef<string | null>(null);
	// Buttons that are used can disappear, such as Save or the one that removes a path. Without this the
	// keyboard would start again at the top.
	// biome-ignore lint/correctness/useExhaustiveDependencies: looks after everything that can remove a button
	useEffect(() => {
		if (lastStep.current && !actions.busy && document.activeElement === document.body) {
			const step = page.current?.querySelector<HTMLElement>(`[data-step="${lastStep.current}"]`);
			(step ?? page.current?.querySelector<HTMLElement>('[data-step="extras"]'))?.focus({ preventScroll: true });
		}
	}, [edits, actions.busy]);

	const change = (patch: Partial<HostDraft>) => {
		setJustSaved(false);
		if (!isNew) {
			setEdits((before) => onlyChanges({ ...before, ...patch }, start));
			return;
		}
		const certificate = "certificateId" in patch || "meta" in patch;
		setByHand((before) => ({
			list: before.list || "accessListId" in patch,
			certificate: before.certificate || certificate,
		}));
		// What was only suggested so far becomes a choice
		const tls = certificate && !byHand.certificate ? tlsOf(draft) : {};
		setEdits((before) => ({ ...before, ...tls, ...patch }));
	};

	const save = async () => {
		const [first] = Object.keys(check());
		setError(null);
		setSaveFailed(false);
		if (first) {
			setChecking(true);
			setFocus({ field: first });
			return;
		}
		if (isNew) {
			const failed = await actions.create(cleaned);
			setError(failed);
			return;
		}
		const saved = await actions.update(cleaned);
		if (saved.error === null) {
			setEdits({});
			setChecking(false);
			setJustSaved(true);
			return;
		}
		setError(saved.error);
		setSaveFailed(true);
		const stored = saved.host && toDraft(saved.host);
		if (stored?.certificateId && cleaned.certificateId === "new" && stored.certificateId !== start.certificateId) {
			// The certificate was issued before it went wrong, so don't ask for another one
			setEdits(onlyChanges({ ...cleaned, ...tlsOf(stored) }, stored));
		} else if (stored) {
			setEdits((before) => onlyChanges(before, stored));
		}
	};

	const undo = () => {
		if (isNew) {
			navigate("/");
			return;
		}
		setEdits({});
		setChecking(false);
		setError(null);
		setSaveFailed(false);
	};

	const addPath = () => {
		const blank = {
			path: "",
			advancedConfig: "",
			forwardScheme: "http",
			forwardHost: "",
			forwardPort: 80,
			accessListId: 0,
		};
		change({ locations: [...draft.locations, blank] });
		setFocus({ field: `locations.${draft.locations.length}.path` });
	};

	const places = useMemo(() => getPlaces([...lists.values()]), [lists]);
	const [place, setPlace] = usePlace(places);
	const { verdict, stop } = journey({ draft: cleaned, host, lists, place });
	const refusal = host?.enabled ? readNginxError(host) : null;
	const neverSetUp = !!host?.enabled && host.meta?.nginxOnline === undefined;

	const { accessListId } = cleaned;
	let tone = "mute";
	if (accessListId !== null) {
		tone = accessListId ? describeList(lists.get(accessListId)).tone : "pub";
	}

	const stateOf = (step: StepId): StepState => {
		const end = stop ? ORDER.indexOf(stop) : ORDER.length;
		const at = ORDER.indexOf(step);
		if (at === end) {
			return "stops";
		}
		return at < end ? "passes" : "past";
	};
	const step = (step: StepId) => ({ draft, onChange: change, problems, state: stateOf(step) });

	let mode: React.ComponentProps<typeof SaveBar>["mode"] = null;
	if (may.manage) {
		if (isNew) {
			mode = "new";
		} else if (changed) {
			mode = "changed";
		} else if (neverSetUp || saveFailed) {
			mode = "never";
		} else if (justSaved && !refusal) {
			mode = "saved";
		}
	}

	const path = useRef<HTMLDivElement>(null);

	return (
		<div
			ref={page}
			style={{ "--tone": `var(--${tone})` } as React.CSSProperties}
			className="grid gap-x-16 px-4 pb-6 sm:px-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:px-9 xl:grid-cols-[minmax(0,25.5rem)_minmax(0,1fr)]"
		>
			<div
				aria-hidden="true"
				className="pointer-events-none absolute -top-16 -z-10 h-190 w-full max-w-190 overflow-hidden bg-[radial-gradient(closest-side_at_30%_50%,var(--tone),transparent)] opacity-(--glow) [inset-inline-start:0]"
			/>
			<div className="lg:col-span-full">
				<Link
					to="/"
					viewTransition
					className="inline-flex items-center gap-1.5 py-2 text-mute transition-colors hover:text-text"
				>
					<IconArrowLeft size={17} aria-hidden="true" className="rtl:rotate-180" />
					<T id="ui.back" />
				</Link>
			</div>
			<div className="grid min-w-0 content-start gap-7 pt-3 pb-8 lg:sticky lg:top-5 lg:self-start">
				<HostHeader
					host={host}
					draft={cleaned}
					canManage={may.manage}
					busy={actions.busy}
					onToggle={async () => setError(await actions.toggle(!host?.enabled))}
					onDelete={async () => setError(await actions.remove())}
				/>
				<div className="grid gap-4">
					<VisitPreview verdict={verdict} places={places} place={place} onPlace={setPlace} />
					<RouteSummary draft={cleaned} host={host} arrives={stop === null} />
				</div>
			</div>
			<div className="min-w-0 lg:pt-3">
				{may.manage ? null : (
					<p className="mb-6 text-mute">
						<T id="ui.view-only" />
					</p>
				)}
				{refusal ? <NginxNotice error={refusal} /> : null}
				{neverSetUp && !error ? <NginxNotice error={null} /> : null}
				<fieldset
					disabled={!may.manage || actions.busy}
					data-view-only={may.manage ? undefined : ""}
					className="group/page min-w-0"
					onFocusCapture={(e) => {
						lastStep.current = e.target.closest<HTMLElement>("[data-step]")?.dataset.step ?? null;
					}}
				>
					<div ref={path} className="relative">
						<VisitRun path={path} trigger={`${place.id} ${accessListId} ${verdict}`} />
						<AddressStep {...step("address")} />
						<EncryptionStep
							{...step("encryption")}
							refused={refusal?.step === "certificate"}
							saved={start}
							viewOnly={!may.manage}
							certificates={certificates}
							current={host?.certificate}
							lists={lists}
							canRequest={may.addCertificates}
							failed={!!data.certificatesError}
						/>
						<ExploitsStep {...step("exploits")} />
						{draft.locations.length ? (
							<PathsStep
								{...step("paths")}
								refused={refusal?.step === "paths"}
								lists={lists}
								listNames={listNames}
								canConfigure={may.config}
								onAdd={addPath}
							/>
						) : null}
						<AccessStep
							{...step("access")}
							lists={lists}
							listNames={listNames}
							places={places}
							place={place}
							canAdd={may.addLists}
							failed={!!data.listsError}
						/>
						<ExtrasStep
							{...step("extras")}
							refused={refusal?.step === "config"}
							canConfigure={may.config}
							onAddPath={draft.locations.length || !may.manage ? undefined : addPath}
						/>
						<DestinationStep {...step("destination")} />
					</div>
				</fieldset>
			</div>
			<SaveBar
				mode={mode}
				busy={actions.busy}
				requesting={cleaned.certificateId === "new"}
				error={
					error ? (
						<SaveError message={error} added={error === arrived?.error ? arrived.step : undefined} />
					) : null
				}
				onSave={save}
				onUndo={undo}
			/>
			<Confirm
				open={blocker.state === "blocked"}
				title={<T id={actions.busy ? "ui.leave.busy" : "ui.leave"} />}
				confirm={<T id="ui.leave.leave" />}
				cancel={<T id="ui.leave.stay" />}
				onConfirm={() => blocker.proceed?.()}
				onCancel={() => blocker.reset?.()}
			>
				<T id={actions.busy ? "ui.leave.busy.text" : "ui.leave.text"} />
			</Confirm>
		</div>
	);
}

interface SaveErrorProps {
	message: string;
	/** What went wrong after a new host was added */
	added?: "certificate" | "setup";
}

function SaveError({ message, added }: SaveErrorProps) {
	const box = useRef<HTMLSpanElement>(null);

	// Certbot starts with warnings and only says at the end what went wrong
	// biome-ignore lint/correctness/useExhaustiveDependencies: scroll again for a new message
	useEffect(() => {
		box.current?.scrollTo?.({ top: box.current.scrollHeight });
	}, [message]);

	return (
		<>
			<b className="block">
				<T id={added ? `ui.save.failed.${added}` : "ui.save.failed"} />
			</b>
			<span ref={box} className="my-1 block max-h-28 overflow-y-auto">
				{message}
			</span>
			{added ? <T id="ui.save.failed.certificate.text" /> : null}
		</>
	);
}
