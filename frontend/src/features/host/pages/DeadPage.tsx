import type { DeadHost } from "src/api/backend";
import { describePage, missing } from "src/features/hosts/lib/page";
import { securityOf } from "src/features/hosts/lib/url";
import type { Route } from "src/features/hosts/RouteLines";
import { EditorPage } from "../EditorPage";
import { type DeadDraft, STARTER } from "../lib/dead";
import { tidyDomains } from "../lib/draft";
import { plainJourney, type StepId } from "../lib/journey";
import { dead } from "../lib/kinds";
import { suggestCertificate } from "../lib/suggest";
import { Ready } from "../Ready";
import { AddressStep } from "../steps/AddressStep";
import { AnswerStep } from "../steps/AnswerStep";
import { EncryptionStep } from "../steps/EncryptionStep";
import { ConfigStep } from "../steps/ExtrasStep";
import { PagesStep } from "../steps/PagesStep";
import { stepState, useEditor } from "../useEditor";
import { type HostData, type HostId, useHostData } from "../useHostData";

const STEPS: StepId[] = ["address", "encryption", "paths", "extras", "destination"];
const VERDICTS = { missing: "missing", html: "page", folder: "files" } as const;

const routeOf = ({ domainNames, page, pages, ...draft }: DeadDraft): Route => ({
	from: domainNames,
	security: securityOf(draft),
	paths: pages.map((at) => ({ path: at.path, target: describePage(at) })),
	target: describePage(page),
});

export function DeadPage({ id }: { id: HostId }) {
	const data = useHostData(dead, id);
	return (
		<Ready
			isLoading={data.isLoading}
			error={data.error}
			found={id === "new" || data.host !== null}
			onRetry={data.retry}
		>
			{() => <DeadEditor id={id} data={data} />}
		</Ready>
	);
}

function DeadEditor({ id, data }: { id: HostId; data: HostData<DeadHost> }) {
	const { may, host, certificates } = data;
	const editor = useEditor({
		kind: dead,
		id,
		data,
		suggest: (draft, chosen) =>
			chosen.has("certificateId")
				? draft
				: suggestCertificate(draft, tidyDomains(draft), certificates, may.addCertificates),
	});
	const { draft, cleaned, saved, refusal } = editor;
	const visit = plainJourney(host, VERDICTS[cleaned.page.kind], cleaned.advancedConfig);
	const security = securityOf(cleaned);
	const domain = (cleaned.domainNames[0] ?? "example.com").replace(/^\*/, "www");
	const answer = { canEdit: may.config, domain, security };
	const addPage = () => {
		editor.change({ pages: [...draft.pages, { ...missing, kind: "html", html: STARTER, path: "" }] });
		editor.focusOn(`pages.${draft.pages.length}.path`);
	};
	const step = (name: StepId) => ({
		draft,
		onChange: editor.change,
		problems: editor.problems,
		state: stepState(STEPS, visit.stop, name),
	});

	return (
		<EditorPage editor={editor} route={routeOf(cleaned)} savedRoute={routeOf(saved)} journey={visit}>
			<AddressStep {...step("address")} />
			<EncryptionStep
				{...step("encryption")}
				refused={refusal?.step === "certificate"}
				saved={saved}
				viewOnly={editor.viewOnly}
				certificates={certificates}
				current={host?.certificate}
				canRequest={may.addCertificates}
				failed={!!data.certificatesError}
			/>
			{draft.pages.length ? <PagesStep {...step("paths")} {...answer} onAdd={addPage} /> : null}
			{may.config ? <ConfigStep {...step("extras")} refused={refusal?.step === "config"} /> : null}
			<AnswerStep
				{...step("destination")}
				{...answer}
				onAddPage={draft.pages.length || !may.config || editor.viewOnly ? undefined : addPage}
			/>
		</EditorPage>
	);
}
