import { IconLink } from "@tabler/icons-react";
import { T } from "src/locale";
import { DomainsField } from "../DomainsField";
import { isExposed, type SiteDraft } from "../lib/draft";
import { Step } from "../Step";
import type { StepProps } from "./props";

export function AddressStep({ draft, onChange, problems, state }: StepProps<SiteDraft>) {
	return (
		<Step
			id="address"
			icon={IconLink}
			state={state}
			exposed={isExposed(draft)}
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
