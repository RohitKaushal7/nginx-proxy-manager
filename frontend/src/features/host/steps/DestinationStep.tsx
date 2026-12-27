import { IconBox } from "@tabler/icons-react";
import { T } from "src/locale";
import { Destination } from "../Destination";
import { Note, Step } from "../Step";
import type { StepProps } from "./props";

export function DestinationStep({ draft, onChange, problems, state }: StepProps) {
	return (
		<Step
			id="destination"
			last
			icon={IconBox}
			state={state}
			title={<T id={state === "passes" ? "ui.step.destination" : "ui.step.destination.closed"} />}
			text={<T id="ui.step.destination.text" />}
		>
			<div className="mt-2">
				<Destination value={draft} onChange={onChange} problems={problems} />
			</div>
			{draft.locations.some(({ path }) => path.trim() === "/") ? (
				<Note>
					<T id="ui.step.destination.root" />
				</Note>
			) : null}
		</Step>
	);
}
