import { IconBox } from "@tabler/icons-react";
import { useId } from "react";
import { intl, T } from "src/locale";
import { LineInput } from "../LineInput";
import type { StreamDraft } from "../lib/stream";
import { FieldProblem, Step } from "../Step";
import type { StepProps } from "./props";

/** Where a stream goes */
export function StreamDestinationStep({ draft, onChange, problems, state, refused }: StepProps<StreamDraft>) {
	const id = useId();
	const host = problems.forwardingHost;
	const port = problems.forwardingPort;
	return (
		<Step
			id="destination"
			last
			icon={IconBox}
			state={state}
			refused={refused}
			title={<T id="ui.step.stream" />}
			text={<T id="ui.step.stream.text" />}
		>
			<div dir="ltr" className="mt-2 flex max-w-full flex-wrap items-center rtl:justify-end">
				<LineInput
					value={draft.forwardingHost}
					placeholder={intl.formatMessage({ id: "ui.destination.host" }).toLowerCase()}
					data-field="forwardingHost"
					aria-label={intl.formatMessage({ id: "ui.destination.host" })}
					aria-invalid={host ? true : undefined}
					aria-describedby={host ? `${id}-host` : undefined}
					onChange={(e) => onChange({ forwardingHost: e.target.value })}
				/>
				<span aria-hidden="true" className="px-0.5 text-[22px] text-mute">
					:
				</span>
				<LineInput
					value={draft.forwardingPort || ""}
					inputMode="numeric"
					maxLength={5}
					placeholder="5432"
					data-field="forwardingPort"
					aria-label={intl.formatMessage({ id: "ui.destination.port" })}
					aria-invalid={port ? true : undefined}
					aria-describedby={port ? `${id}-port` : undefined}
					onChange={(e) => onChange({ forwardingPort: Number(e.target.value.replace(/\D/g, "")) || "" })}
				/>
			</div>
			<FieldProblem id={`${id}-host`} problem={host} />
			<FieldProblem id={`${id}-port`} problem={port} />
		</Step>
	);
}
