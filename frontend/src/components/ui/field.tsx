import type { ReactNode } from "react";
import { T } from "src/locale";

interface Props {
	/** Id of the input inside */
	id: string;
	label: string;
	hint?: ReactNode;
	/** What is wrong. Give the input `aria-invalid` and `aria-describedby={`${id}-problem`}`. */
	problem?: ReactNode;
	children: ReactNode;
}

/** An input with its name above it */
export function Field({ id, label, hint, problem, children }: Props) {
	return (
		<div>
			<label htmlFor={id} className="mb-1.5 block text-mute">
				<T id={label} />
			</label>
			{children}
			{problem ? (
				<p id={`${id}-problem`} role="alert" className="mt-1.5 font-medium text-bad text-sm">
					{problem}
				</p>
			) : hint ? (
				<p className="mt-1.5 text-mute text-sm">{hint}</p>
			) : null}
		</div>
	);
}
