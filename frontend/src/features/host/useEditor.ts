import { useEffect, useMemo, useRef, useState } from "react";
import { useBlocker, useNavigate, useSearchParams } from "react-router-dom";
import { type ChosenIcon, chosenIcon, withIcon } from "src/features/hosts/lib/appIcon";
import { intl } from "src/locale";
import { type CertificateDraft, isEqual, isSame, onlyChanges, tlsOf } from "./lib/draft";
import type { StepId } from "./lib/journey";
import type { AnyHost, Kind } from "./lib/kinds";
import { readNginxError } from "./lib/nginxError";
import type { Problem, Problems } from "./lib/validate";
import type { StepState } from "./Step";
import { CLASH, useHandover, useHostActions } from "./useHostActions";
import type { HostData, HostId } from "./useHostData";

export type SaveMode = "new" | "changed" | "never" | "saved" | null;

interface Options<H extends AnyHost, D extends CertificateDraft> {
	kind: Kind<H, D>;
	id: HostId;
	data: HostData<H>;
	/** Fills in what wasn't chosen by hand yet for a new host. `chosen` has the fields that were. */
	suggest?: (draft: D, chosen: Set<string>) => D;
	/** Problems that can only be seen next to the other hosts */
	check?: (draft: D) => Problems;
	/** Why the host can't be turned on as it is saved */
	blocksTurningOn?: () => Problem | undefined;
}

const none = new Set<string>();

/** Editing one host: the draft, its problems, saving, and leaving without losing anything */
export const useEditor = <H extends AnyHost, D extends CertificateDraft>(options: Options<H, D>) => {
	const { kind, id, data, suggest = (draft: D) => draft, check: checkMore = () => ({}) as Problems } = options;
	const { host, hosts, may } = data;
	const isNew = id === "new";
	const navigate = useNavigate();
	const [params] = useSearchParams();
	const add = params.get("add") ?? "";
	const arrived = useHandover<D>(kind.type, id);

	const start = useMemo(() => (host ? kind.toDraft(host) : kind.newDraft(add)), [kind, host, add]);
	// Only what was changed is kept, so everything else follows the server
	const [edits, setEdits] = useState<Partial<D>>(() => (arrived?.draft ? onlyChanges(arrived.draft, start) : {}));
	// What someone saw before they changed it. When the server has something else by now, another person was faster.
	const seen = useRef<Partial<D>>({});
	// Choices made for a new host, which suggestions leave alone
	const [chosen, setChosen] = useState(none);
	const [checking, setChecking] = useState(false);
	const [error, setError] = useState(arrived?.error ?? null);
	const [saveFailed, setSaveFailed] = useState(!!arrived?.error);
	const [justSaved, setJustSaved] = useState(arrived?.saved ?? false);
	// Shown while it is being saved
	const [picked, setPicked] = useState<{ icon: ChosenIcon } | null>(null);
	const [focus, setFocus] = useState<{ field: string } | null>(null);

	const edited: D = { ...start, ...edits };
	const draft = isNew ? suggest(edited, chosen) : edited;
	const cleaned = kind.normalize(draft, start);
	const changed = Object.keys(edits).length > 0 && !isSame(cleaned, start);
	const check = (): Problems => {
		const tidied = kind.tidy(draft, start);
		return { ...checkMore(tidied), ...kind.validate(tidied, start) };
	};
	const problems = checking ? check() : {};

	const leaving = useRef(false);
	const actions = useHostActions({
		kind,
		id,
		isAdmin: may.config,
		hosts: data.hostsLoaded ? hosts : null,
		onLeave: () => {
			leaving.current = true;
		},
	});
	const { busy } = actions;
	const blocker = useBlocker(
		({ currentLocation, nextLocation }) =>
			(changed || busy) && !leaving.current && currentLocation.pathname !== nextLocation.pathname,
	);
	useEffect(() => {
		if (!changed && !busy) {
			return;
		}
		const ask = (event: BeforeUnloadEvent) => event.preventDefault();
		window.addEventListener("beforeunload", ask);
		return () => window.removeEventListener("beforeunload", ask);
	}, [changed, busy]);

	const page = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const field = focus && page.current?.querySelector<HTMLElement>(`[data-field="${focus.field}"]`);
		if (field) {
			const target = field.matches("input,button,textarea")
				? field
				: field.querySelector<HTMLElement>("input,button");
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
		if (lastStep.current && !busy && document.activeElement === document.body) {
			const step = page.current?.querySelector<HTMLElement>(`[data-step="${lastStep.current}"]`);
			(step ?? page.current?.querySelector<HTMLElement>('[data-step="extras"]'))?.focus({ preventScroll: true });
		}
	}, [edits, busy]);

	const change = (patch: Partial<D>) => {
		setJustSaved(false);
		if (!isNew) {
			for (const key of Object.keys(patch) as (keyof D)[]) {
				if (!(key in edits)) {
					seen.current[key] = start[key];
				}
			}
			setEdits((before) => onlyChanges({ ...before, ...patch }, start));
			return;
		}
		const certificate = "certificateId" in patch || "meta" in patch;
		setChosen((before) => new Set([...before, ...Object.keys(patch), ...(certificate ? ["certificateId"] : [])]));
		// What was only suggested so far becomes a choice
		const tls = certificate && !chosen.has("certificateId") ? tlsOf(draft) : {};
		setEdits((before) => ({ ...before, ...tls, ...patch }));
	};

	const save = async () => {
		const found = check();
		setError(null);
		setSaveFailed(false);
		if (Object.keys(found).length) {
			setChecking(true);
			setFocus({ field: firstOnPage(page.current, found) });
			return;
		}
		if (isNew) {
			setError(await actions.create(cleaned));
			return;
		}
		let sent = cleaned;
		const saved = await actions.update((now) => {
			const theirs = kind.toDraft(now);
			const mine = Object.keys(edits) as (keyof D)[];
			const clash = mine.some(
				(key) =>
					key in seen.current &&
					!isEqual(theirs[key], seen.current[key]) &&
					!isEqual(theirs[key], edits[key]),
			);
			// Now that it was said, saving again keeps these
			seen.current = Object.fromEntries(mine.map((key) => [key, theirs[key]])) as Partial<D>;
			if (clash) {
				return null;
			}
			sent = kind.normalize({ ...theirs, ...edits }, theirs);
			return sent;
		});
		if (saved.error === null) {
			setEdits({});
			setChecking(false);
			setJustSaved(true);
			return;
		}
		if (saved.error === CLASH) {
			setError(intl.formatMessage({ id: "ui.save.clash" }));
			return;
		}
		setError(saved.error);
		setSaveFailed(true);
		const stored = saved.host && kind.toDraft(saved.host);
		if (stored?.certificateId && sent.certificateId === "new" && stored.certificateId !== start.certificateId) {
			// The certificate was issued before it went wrong, so don't ask for another one
			setEdits(onlyChanges({ ...sent, ...tlsOf(stored) }, stored));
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

	const refusal = host?.enabled ? readNginxError(host, kind.type) : null;
	const neverSetUp = !!host?.enabled && host.meta?.nginxOnline === undefined;

	let mode: SaveMode = null;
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

	return {
		type: kind.type,
		isAdmin: may.config,
		host,
		isNew,
		viewOnly: !may.manage,
		/** As it is saved */
		saved: start,
		/** As it is typed */
		draft,
		/** As it would be saved */
		cleaned,
		problems,
		change,
		focusOn: (field: string) => setFocus({ field }),
		refusal,
		neverSetUp,
		mode,
		busy,
		requesting: cleaned.certificateId === "new",
		error,
		/** What went wrong right after adding it, if that is what the error is about */
		failedStep: error !== null && error === arrived?.error ? arrived.step : undefined,
		save,
		undo,
		toggle: async () => {
			const problem = host?.enabled ? undefined : options.blocksTurningOn?.();
			setError(problem ? intl.formatMessage(problem, problem.data) : await actions.toggle(!host?.enabled));
		},
		icon: picked ? picked.icon : chosenIcon(host),
		setIcon: async (icon: ChosenIcon) => {
			setPicked({ icon });
			setError(await actions.setIcon(icon));
			setPicked(null);
			// Details for a new certificate are kept in the same place
			setEdits((before) => (before.meta ? { ...before, meta: withIcon(before.meta, icon) } : before));
			if (seen.current.meta) {
				seen.current.meta = withIcon(seen.current.meta, icon);
			}
		},
		remove: async () => setError(await actions.remove()),
		blocker,
		page,
		onFocus: (target: Element) => {
			lastStep.current = target.closest<HTMLElement>("[data-step]")?.dataset.step ?? null;
		},
	};
};

export type Editor = Omit<
	ReturnType<typeof useEditor<AnyHost, CertificateDraft>>,
	"draft" | "cleaned" | "saved" | "change"
>;

const firstOnPage = (page: HTMLElement | null, problems: Problems): string => {
	const fields = [...(page?.querySelectorAll<HTMLElement>("[data-field]") ?? [])];
	const found = fields.find((field) => field.dataset.field && field.dataset.field in problems);
	return found?.dataset.field ?? Object.keys(problems)[0];
};

/** Whether a visit passes a step, ends there, or ended before it */
export const stepState = (steps: StepId[], stop: StepId | null, step: StepId): StepState => {
	const end = stop ? steps.indexOf(stop) : steps.length;
	const at = steps.indexOf(step);
	if (at === end) {
		return "stops";
	}
	return at < end ? "passes" : "past";
};
