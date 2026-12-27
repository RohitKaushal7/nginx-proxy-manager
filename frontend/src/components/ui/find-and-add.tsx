import { IconPlus } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "./button";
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
			/>
			{add ? (
				<Button asChild variant="solid" className="h-12.5 rounded-[14px]">
					<Link to={add.to} preventScrollReset viewTransition>
						<IconPlus size={18} aria-hidden="true" />
						{add.label}
					</Link>
				</Button>
			) : null}
		</div>
	);
}
