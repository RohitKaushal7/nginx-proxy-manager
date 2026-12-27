import { IconPlug } from "@tabler/icons-react";
import { useId } from "react";
import { Pills } from "src/components/ui/pills";
import { intl, T } from "src/locale";
import { LineInput } from "../LineInput";
import { NGINX_PORTS, type StreamDraft } from "../lib/stream";
import { FieldProblem, Note, Step } from "../Step";
import type { StepProps } from "./props";

const PROTOCOLS = {
	tcp: { tcpForwarding: true, udpForwarding: false },
	udp: { tcpForwarding: false, udpForwarding: true },
	both: { tcpForwarding: true, udpForwarding: true },
};

const protocolOf = ({ tcpForwarding, udpForwarding }: StreamDraft): keyof typeof PROTOCOLS => {
	if (tcpForwarding && udpForwarding) {
		return "both";
	}
	return udpForwarding ? "udp" : "tcp";
};

/** Where a stream listens */
export function PortStep({ draft, onChange, problems, state, refused }: StepProps<StreamDraft>) {
	const id = useId();
	const problem = problems.incomingPort;
	return (
		<Step
			id="address"
			icon={IconPlug}
			state={state}
			refused={refused}
			title={<T id="ui.step.port" />}
			text={<T id="ui.step.port.text" />}
		>
			<div className="mt-2">
				<LineInput
					value={draft.incomingPort || ""}
					inputMode="numeric"
					maxLength={5}
					placeholder="5432"
					data-field="incomingPort"
					aria-label={intl.formatMessage({ id: "ui.step.port.field" })}
					aria-invalid={problem ? true : undefined}
					aria-describedby={problem ? id : undefined}
					onChange={(e) => onChange({ incomingPort: Number(e.target.value.replace(/\D/g, "")) || "" })}
				/>
				<FieldProblem id={id} problem={problem} />
			</div>
			<Pills
				className="mt-3.5"
				label={intl.formatMessage({ id: "host.flags.protocols" })}
				options={[
					{ value: "tcp", label: <T id="streams.tcp" /> },
					{ value: "udp", label: <T id="streams.udp" /> },
					{ value: "both", label: <T id="ui.step.port.both" /> },
				]}
				value={protocolOf(draft)}
				onChange={(value) =>
					// Only TCP can be decrypted here
					onChange({ ...PROTOCOLS[value], ...(value === "udp" ? { certificateId: 0 } : {}) })
				}
			/>
			<p className="mt-2 max-w-[58ch] text-mute text-sm">
				<T id={`ui.step.port.${protocolOf(draft)}.text`} />
			</p>
			{draft.tcpForwarding && NGINX_PORTS.includes(Number(draft.incomingPort)) ? (
				<Note>
					<T id="ui.step.port.nginx" data={{ port: String(draft.incomingPort) }} />
				</Note>
			) : null}
		</Step>
	);
}
