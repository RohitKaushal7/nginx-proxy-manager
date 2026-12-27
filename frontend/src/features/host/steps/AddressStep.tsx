import { IconLink } from "@tabler/icons-react";
import { T } from "src/locale";
import { DomainsField } from "../DomainsField";
import { Step } from "../Step";
import type { StepProps } from "./props";

export function AddressStep({ draft, onChange, problems, state }: StepProps) {
	return (
		<Step
			icon={IconLink}
			state={state}
			exposed={!draft.certificateId}
			title={<T id="ui.step.address" />}
			text={<T id="ui.step.address.text" />}
		>
			<DomainsField
				value={draft.domainNames}
				onChange={(domainNames) => onChange({ domainNames })}
				problem={problems.domainNames}
			/>
		</Step>
	);
}
