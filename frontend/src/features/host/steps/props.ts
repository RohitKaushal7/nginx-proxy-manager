import type { HostDraft } from "../lib/draft";
import type { Problems } from "../lib/validate";
import type { StepState } from "../Step";

/** What every step gets */
export interface StepProps {
	draft: HostDraft;
	onChange: (patch: Partial<HostDraft>) => void;
	problems: Problems;
	state: StepState;
	/** nginx refused the host because of this step */
	refused?: boolean;
}
