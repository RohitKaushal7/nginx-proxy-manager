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
import { type HostDraft, isSame, normalize, toDraft, withCertificate } from "./lib/draft";
import { journey, type StepId } from "./lib/journey";
import { readNginxError } from "./lib/nginxError";
import { findAccessList, findCertificate, newDraft } from "./lib/suggest";
import { validate } from "./lib/validate";
import { NginxNotice } from "./NginxNotice";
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

	if (data.isLoading) {
		return <Loading />;
	}
	if (data.error || (id !== "new" && !data.host)) {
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
	// Only what was changed is kept, so the page follows the server until then
	const [edits, setEdits] = useState<HostDraft | null>(arrived?.draft ?? null);
	const [byHand, setByHand] = useState({ list: false, certificate: false });
	const [checking, setChecking] = useState(false);
	const [error, setError] = useState(arrived?.error ?? null);
	const [justSaved, setJustSaved] = useState(arrived?.saved ?? false);
	const [focus, setFocus] = useState<{ field: string } | null>(null);

	const suggest = (draft: HostDraft, touched = byHand): HostDraft => {
		const domains = normalize(draft).domainNames;
		const suggested = touched.list ? draft : { ...draft, accessListId: findAccessList(hosts, domains) };
		return touched.certificate
			? suggested
			: withCertificate(
					suggested,
					findCertificate(certificates, domains)?.id ?? (may.addCertificates ? "new" : 0),
				);
	};

	const base = isNew ? suggest(start, { list: false, certificate: false }) : start;
	const draft = edits ?? base;
	const cleaned = normalize(draft, base);
	const changed = edits !== null && !isSame(cleaned, base);
	const problems = checking ? validate(cleaned) : {};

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
			changed && !leaving.current && currentLocation.pathname !== nextLocation.pathname,
	);
	useEffect(() => {
		if (!changed) {
			return;
		}
		const ask = (event: BeforeUnloadEvent) => event.preventDefault();
		window.addEventListener("beforeunload", ask);
		return () => window.removeEventListener("beforeunload", ask);
	}, [changed]);

	const page = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const field = focus && page.current?.querySelector<HTMLElement>(`[data-field="${focus.field}"]`);
		if (field) {
			const target = field.matches("input,select,textarea") ? field : field.querySelector("input");
			target?.focus();
		}
	}, [focus]);
	useEffect(() => {
		const timer = justSaved ? setTimeout(() => setJustSaved(false), 4000) : undefined;
		return () => clearTimeout(timer);
	}, [justSaved]);

	const change = (patch: Partial<HostDraft>) => {
		const next = { ...draft, ...patch };
		setJustSaved(false);
		if (!isNew) {
			setEdits(next);
			return;
		}
		const touched = {
			list: byHand.list || "accessListId" in patch,
			certificate: byHand.certificate || "certificateId" in patch,
		};
		setByHand(touched);
		setEdits("domainNames" in patch ? suggest(next, touched) : next);
	};

	const save = async () => {
		const [first] = Object.keys(validate(cleaned));
		setError(null);
		if (first) {
			setChecking(true);
			setFocus({ field: first });
			return;
		}
		const failed = await actions.save(cleaned);
		setError(failed);
		if (failed === null && !isNew) {
			setEdits(null);
			setChecking(false);
			setJustSaved(true);
		}
	};

	const undo = () => {
		if (isNew) {
			navigate("/");
			return;
		}
		setEdits(null);
		setChecking(false);
		setError(null);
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
		} else if (neverSetUp) {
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
			className="grid gap-x-16 px-4 pb-6 sm:px-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:px-9"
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
				<VisitPreview verdict={verdict} places={places} place={place} onPlace={setPlace} />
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
				>
					<div ref={path} className="relative">
						<VisitRun path={path} trigger={`${place.id} ${accessListId} ${verdict}`} />
						<AddressStep {...step("address")} />
						<EncryptionStep
							{...step("encryption")}
							refused={refusal?.step === "certificate"}
							saved={base}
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
				error={error ? <SaveError message={error} certificate={error === arrived?.error} /> : null}
				onSave={save}
				onUndo={undo}
			/>
			<Confirm
				open={blocker.state === "blocked"}
				title={<T id="ui.leave" />}
				confirm={<T id="ui.leave.leave" />}
				cancel={<T id="ui.leave.stay" />}
				onConfirm={() => blocker.proceed?.()}
				onCancel={() => blocker.reset?.()}
			>
				<T id="ui.leave.text" />
			</Confirm>
		</div>
	);
}

function SaveError({ message, certificate }: { message: string; certificate: boolean }) {
	const box = useRef<HTMLSpanElement>(null);

	// Certbot starts with warnings and only says at the end what went wrong
	// biome-ignore lint/correctness/useExhaustiveDependencies: scroll again for a new message
	useEffect(() => {
		box.current?.scrollTo?.({ top: box.current.scrollHeight });
	}, [message]);

	return (
		<>
			<b className="block">
				<T id={certificate ? "ui.save.failed.certificate" : "ui.save.failed"} />
			</b>
			<span ref={box} className="my-1 block max-h-28 overflow-y-auto">
				{message}
			</span>
			{certificate ? <T id="ui.save.failed.certificate.text" /> : null}
		</>
	);
}
