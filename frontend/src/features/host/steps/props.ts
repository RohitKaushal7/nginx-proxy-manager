import type { HostDraft } from "../lib/draft";
import type { Problems } from "../lib/validate";
import type { StepState } from "../Step";

/** What every step gets. `D` is the part of the draft it is about. */
export interface StepProps<D = HostDraft> {
	draft: D;
	onChange: (patch: Partial<D>) => void;
	problems: Problems;
	state: StepState;
	/** nginx refused the host because of this step */
	refused?: boolean;
}
