import { type ReactNode, useId } from "react";
import { cn } from "src/lib/utils";

interface Props<V extends string | number> {
	/** Names the group for screen readers */
	label: string;
	options: { value: V; label: ReactNode; disabled?: boolean }[];
	value: V | null;
	onChange: (value: V) => void;
	invalid?: boolean;
	describedBy?: string;
	/** Lets the page find this field when it has a problem */
	field?: string;
	/** On one line that moves sideways on a phone, for filters. What there is to choose in a form should all be in view. */
	scrolls?: boolean;
	children?: ReactNode;
	className?: string;
}

/** Pick one of a few */
export function Pills<V extends string | number>(props: Props<V>) {
	const { label, options, value, onChange, invalid, describedBy, field, scrolls, children, className } = props;
	const name = useId();
	return (
		<div
			role="radiogroup"
			aria-label={label}
			data-field={field}
			aria-invalid={invalid || undefined}
			aria-describedby={describedBy}
			className={cn("flex flex-wrap gap-1.5", scrolls && "scrolls-sideways", className)}
		>
			{options.map((option) => (
				<label
					key={option.value}
					className={cn(
						// Holds the hidden input in place
						"relative flex min-h-9.5 max-w-full cursor-pointer select-none pointer-coarse:min-h-11 items-center rounded-full border-[1.5px] px-3.5 font-medium text-mute transition-colors",
						"hover:border-mute hover:text-text has-disabled:cursor-default has-focus-visible:outline-2 has-focus-visible:outline-text has-focus-visible:outline-offset-2",
						"has-checked:border-(--tone,var(--solid)) has-checked:bg-(--tone,var(--solid)) has-checked:font-semibold has-checked:text-bg",
						invalid && "border-bad",
						option.disabled && "pointer-events-none opacity-45",
					)}
				>
					<input
						type="radio"
						name={name}
						className="sr-only"
						checked={option.value === value}
						disabled={option.disabled}
						onChange={() => onChange(option.value)}
						// Clicking what is already picked confirms it, but isn't a change to the browser
						onClick={() => option.value === value && onChange(option.value)}
					/>
					<span className="wrap-anywhere">{option.label}</span>
				</label>
			))}
			{children}
		</div>
	);
}
