import type { Stream } from "src/api/backend";
import { joinPort } from "src/features/hosts/lib/url";
import type { Route } from "src/features/hosts/RouteLines";
import { EditorPage } from "../EditorPage";
import { plainJourney, type StepId } from "../lib/journey";
import { stream } from "../lib/kinds";
import { findSamePort, type StreamDraft } from "../lib/stream";
import type { Problem, Problems } from "../lib/validate";
import { Ready } from "../Ready";
import { PortStep } from "../steps/PortStep";
import { StreamDestinationStep } from "../steps/StreamDestinationStep";
import { TlsStep } from "../steps/TlsStep";
import { stepState, useEditor } from "../useEditor";
import { type HostData, type HostId, useHostData } from "../useHostData";

const STEPS: StepId[] = ["address", "encryption", "destination"];

const routeOf = (draft: StreamDraft): Route => ({
	from: draft.incomingPort ? [String(draft.incomingPort)] : [],
	security: null,
	paths: [],
	target: draft.forwardingHost && joinPort(draft.forwardingHost, draft.forwardingPort),
});

export function StreamPage({ id }: { id: HostId }) {
	const data = useHostData(stream, id);
	return (
		<Ready
			isLoading={data.isLoading}
			error={data.error}
			found={id === "new" || data.host !== null}
			onRetry={data.retry}
		>
			{() => <StreamEditor id={id} data={data} />}
		</Ready>
	);
}

function StreamEditor({ id, data }: { id: HostId; data: HostData<Stream> }) {
	const { may, host, hosts, certificates } = data;
	const conflict = (draft: StreamDraft): Problem | undefined => {
		const other = findSamePort(hosts, draft, id);
		return (
			other && {
				id: "ui.problem.port-taken",
				data: { port: other.incomingPort, target: joinPort(other.forwardingHost, other.forwardingPort) },
			}
		);
	};
	const editor = useEditor({
		kind: stream,
		id,
		data,
		// Two streams can take turns on a port, as long as only one is on
		check: (draft): Problems => {
			const problem = host?.enabled === false ? undefined : conflict(draft);
			return problem ? { incomingPort: problem } : {};
		},
		blocksTurningOn: () => (host ? conflict(stream.toDraft(host)) : undefined),
	});
	const { draft, cleaned, saved, refusal } = editor;
	const visit = plainJourney(host, "connected");
	const step = (name: StepId) => ({
		draft,
		onChange: editor.change,
		problems: editor.problems,
		state: stepState(STEPS, visit.stop, name),
	});

	return (
		<EditorPage
			editor={editor}
			route={routeOf(cleaned)}
			savedRoute={routeOf(saved)}
			journey={visit}
			forwardHost={cleaned.forwardingHost}
		>
			<PortStep {...step("address")} refused={refusal?.step === "port"} />
			<TlsStep
				{...step("encryption")}
				refused={refusal?.step === "certificate"}
				saved={saved}
				certificates={certificates}
				current={host?.certificate}
				canRequest={editor.isNew && may.addCertificates}
				failed={!!data.certificatesError}
			/>
			<StreamDestinationStep {...step("destination")} refused={refusal?.step === "destination"} />
		</EditorPage>
	);
}
