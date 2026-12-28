import { useMemo } from "react";
import type { ProxyHost } from "src/api/backend";
import { describeList } from "src/features/hosts/lib/groups";
import { getPlaces } from "src/features/hosts/lib/reach";
import { customPaths, mainDestination, securityOf, toUrl } from "src/features/hosts/lib/url";
import type { Route } from "src/features/hosts/RouteLines";
import { usePlace } from "src/features/hosts/usePlace";
import { EditorPage } from "../EditorPage";
import { type HostDraft, hasLoginConflict, loginListsOf, normalize } from "../lib/draft";
import { journey, type StepId } from "../lib/journey";
import { proxy } from "../lib/kinds";
import { findAccessList, suggestCertificate } from "../lib/suggest";
import type { Problems } from "../lib/validate";
import { Ready } from "../Ready";
import { AccessStep } from "../steps/AccessStep";
import { AddressStep } from "../steps/AddressStep";
import { DestinationStep } from "../steps/DestinationStep";
import { EncryptionStep } from "../steps/EncryptionStep";
import { ExploitsStep } from "../steps/ExploitsStep";
import { ExtrasStep } from "../steps/ExtrasStep";
import { PathsStep } from "../steps/PathsStep";
import { stepState, useEditor } from "../useEditor";
import { type HostData, type HostId, useHostData, useLists } from "../useHostData";

const STEPS: StepId[] = ["address", "encryption", "exploits", "paths", "access", "extras", "destination"];

const routeOf = (draft: HostDraft): Route => {
	const destination = mainDestination(draft);
	return {
		from: draft.domainNames,
		security: securityOf(draft),
		paths: customPaths(draft),
		target: destination.forwardHost ? toUrl(destination) : "",
	};
};

export function ProxyPage({ id }: { id: HostId }) {
	const data = useHostData(proxy, id);
	const access = useLists(data.host, data.hosts);
	return (
		<Ready
			isLoading={data.isLoading || access.isLoading}
			error={data.error}
			found={id === "new" || data.host !== null}
			onRetry={data.retry}
		>
			{() => <ProxyEditor id={id} data={data} access={access} />}
		</Ready>
	);
}

interface Props {
	id: HostId;
	data: HostData<ProxyHost>;
	access: ReturnType<typeof useLists>;
}

function ProxyEditor({ id, data, access }: Props) {
	const { may, host, hosts, certificates } = data;
	const { lists, names, listNames } = access;
	// The login page has to know which lists have logins
	const kind = useMemo(
		() => ({
			...proxy,
			toPayload: (draft: HostDraft, isAdmin: boolean) => proxy.toPayload(draft, isAdmin, lists),
		}),
		[lists],
	);
	const editor = useEditor({
		kind,
		id,
		data,
		check: (draft): Problems =>
			draft.loginPage && loginListsOf(draft, lists).length && hasLoginConflict(draft)
				? { loginPage: { id: "ui.problem.login-page" } }
				: {},
		suggest: (draft, chosen) => {
			const domains = normalize(draft).domainNames;
			const suggested = chosen.has("accessListId")
				? { ...draft }
				: { ...draft, accessListId: findAccessList(hosts, domains) };
			if (!chosen.has("loginPage")) {
				suggested.loginPage =
					may.config &&
					!suggested.cachingEnabled &&
					loginListsOf(suggested, lists).length > 0 &&
					!hasLoginConflict(suggested);
			}
			return chosen.has("certificateId")
				? suggested
				: suggestCertificate(suggested, domains, certificates, may.addCertificates);
		},
	});
	const { draft, cleaned, saved, change, refusal } = editor;

	const places = useMemo(() => getPlaces([...lists.values()], names), [lists, names]);
	const [place, setPlace] = usePlace(places);
	const visit = journey({ draft: cleaned, host, lists, place });
	const { accessListId } = cleaned;
	let tone = "mute";
	if (accessListId !== null) {
		tone = accessListId ? describeList(lists.get(accessListId)).tone : "pub";
	}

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
		editor.focusOn(`locations.${draft.locations.length}.path`);
	};

	const step = (name: StepId) => ({
		draft,
		onChange: change,
		problems: editor.problems,
		state: stepState(STEPS, visit.stop, name),
	});

	return (
		<EditorPage
			editor={editor}
			route={routeOf(cleaned)}
			savedRoute={routeOf(saved)}
			journey={visit}
			forwardHost={cleaned.forwardHost}
			tone={tone}
			places={places}
			place={place}
			onPlace={setPlace}
			trigger={String(accessListId)}
		>
			<AddressStep {...step("address")} />
			<EncryptionStep
				{...step("encryption")}
				refused={refusal?.step === "certificate"}
				saved={saved}
				viewOnly={editor.viewOnly}
				certificates={certificates}
				current={host?.certificate}
				asksForLogin={[draft.accessListId, ...draft.locations.map((path) => path.accessListId)].some(
					(listId) => !!listId && !!lists.get(listId)?.items?.length,
				)}
				canTrustProxy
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
				canAdd={access.canAdd}
				canConfigure={may.config}
				saved={saved}
				failed={!!access.error}
			/>
			<ExtrasStep
				{...step("extras")}
				hasLoginPage={draft.loginPage && loginListsOf(draft, lists).length > 0}
				refused={refusal?.step === "config"}
				canConfigure={may.config}
				onAddPath={draft.locations.length || editor.viewOnly ? undefined : addPath}
			/>
			<DestinationStep {...step("destination")} />
		</EditorPage>
	);
}
