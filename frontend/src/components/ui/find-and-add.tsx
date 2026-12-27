import { IconPlus } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { AddButton } from "./add-button";
import { Input } from "./input";

interface Props {
	value: string;
	onChange: (value: string) => void;
	label: string;
	add?: { to: string; label: ReactNode };
}

/** Filters what is on the page, and opens the panel for a new one */
export function FindAndAdd({ value, onChange, label, add }: Props) {
	return (
		<div className="flex gap-2">
			<Input
				value={value}
				onChange={(e) => onChange(e.target.value)}
				aria-label={label}
				placeholder={label}
				autoComplete="off"
				autoCapitalize="none"
				spellCheck={false}
				enterKeyHint="search"
			/>
			{add ? (
				<AddButton
					asChild
					className="md:w-auto md:gap-2 md:bg-solid md:px-4 md:font-semibold md:text-on-solid md:hover:bg-solid md:hover:opacity-90"
				>
					<Link to={add.to} preventScrollReset viewTransition state={{ opened: true }}>
						<IconPlus aria-hidden="true" className="md:size-4.5" />
						<span className="max-md:sr-only">{add.label}</span>
					</Link>
				</AddButton>
			) : null}
		</div>
	);
}
