import { IconFileUnknown } from "@tabler/icons-react";
import type { DeadHost } from "src/api/backend";
import { securityOf } from "src/features/hosts/lib/url";
import type { Route } from "src/features/hosts/RouteLines";
import { T } from "src/locale";
import { EditorPage } from "../EditorPage";
import { type SiteDraft, tidyDomains } from "../lib/draft";
import { plainJourney, type StepId } from "../lib/journey";
import { dead } from "../lib/kinds";
import { suggestCertificate } from "../lib/suggest";
import { Ready } from "../Ready";
import { Step } from "../Step";
import { AddressStep } from "../steps/AddressStep";
import { EncryptionStep } from "../steps/EncryptionStep";
import { ConfigStep } from "../steps/ExtrasStep";
import { stepState, useEditor } from "../useEditor";
import { type HostData, type HostId, useHostData } from "../useHostData";

const STEPS: StepId[] = ["address", "encryption", "extras", "destination"];

const routeOf = (draft: SiteDraft): Route => ({
	from: draft.domainNames,
	security: securityOf(draft),
	paths: [],
	target: null,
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
	const visit = plainJourney(host, "missing", cleaned.advancedConfig);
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
			{may.config ? <ConfigStep {...step("extras")} refused={refusal?.step === "config"} /> : null}
			<Step
				id="destination"
				last
				icon={IconFileUnknown}
				state={stepState(STEPS, visit.stop, "destination")}
				title={<T id="ui.step.missing" />}
				text={<T id="ui.step.missing.text" />}
			/>
		</EditorPage>
	);
}
