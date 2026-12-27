import type { RedirectionHost } from "src/api/backend";
import { securityOf } from "src/features/hosts/lib/url";
import type { Route } from "src/features/hosts/RouteLines";
import { EditorPage } from "../EditorPage";
import { plainJourney, type StepId } from "../lib/journey";
import { redirection } from "../lib/kinds";
import { REDIRECT_CODES, type RedirectDraft, tidyRedirect } from "../lib/redirection";
import { suggestCertificate } from "../lib/suggest";
import { Ready } from "../Ready";
import { AddressStep } from "../steps/AddressStep";
import { EncryptionStep } from "../steps/EncryptionStep";
import { ExploitsStep } from "../steps/ExploitsStep";
import { ConfigStep } from "../steps/ExtrasStep";
import { TargetStep } from "../steps/TargetStep";
import { stepState, useEditor } from "../useEditor";
import { type HostData, type HostId, useHostData } from "../useHostData";

const STEPS: StepId[] = ["address", "encryption", "exploits", "extras", "destination"];

const routeOf = (draft: RedirectDraft): Route => ({
	from: draft.domainNames,
	security: securityOf(draft),
	paths: [],
	target:
		draft.forwardDomainName &&
		`${draft.forwardScheme === "auto" ? "" : `${draft.forwardScheme}://`}${draft.forwardDomainName}`,
});

export function RedirectPage({ id }: { id: HostId }) {
	const data = useHostData(redirection, id);
	return (
		<Ready
			isLoading={data.isLoading}
			error={data.error}
			found={id === "new" || data.host !== null}
			onRetry={data.retry}
		>
			{() => <RedirectEditor id={id} data={data} />}
		</Ready>
	);
}

function RedirectEditor({ id, data }: { id: HostId; data: HostData<RedirectionHost> }) {
	const { may, host, certificates } = data;
	const editor = useEditor({
		kind: redirection,
		id,
		data,
		suggest: (draft, chosen) =>
			chosen.has("certificateId")
				? draft
				: suggestCertificate(draft, tidyRedirect(draft).domainNames, certificates, may.addCertificates),
	});
	const { draft, cleaned, saved, refusal } = editor;
	const visit = plainJourney(
		host,
		REDIRECT_CODES.includes(cleaned.forwardHttpCode) ? "redirected" : "listed",
		cleaned.advancedConfig,
	);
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
			<ExploitsStep {...step("exploits")} />
			{may.config ? <ConfigStep {...step("extras")} refused={refusal?.step === "config"} /> : null}
			<TargetStep {...step("destination")} tidied={cleaned} saved={saved} />
		</EditorPage>
	);
}
