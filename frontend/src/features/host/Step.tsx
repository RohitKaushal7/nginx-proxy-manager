import type { IconCheck } from "@tabler/icons-react";
import { type ReactNode, useId } from "react";
import { cn } from "src/lib/utils";
import { T } from "src/locale";
import type { StepId } from "./lib/journey";
import type { Problem } from "./lib/validate";

/** "past": the visit ended before it got here */
export type StepState = "passes" | "stops" | "past";

interface Props {
	/** Lets the page put the focus back here */
	id: StepId;
	icon: typeof IconCheck;
	title: ReactNode;
	text?: ReactNode;
	state: StepState;
	/** Traffic to the next step isn't encrypted */
	exposed?: boolean;
	/** nginx refused the host because of this step */
	refused?: boolean;
	/** Where the visit ends up */
	last?: boolean;
	children?: ReactNode;
}

const DASHED = "bg-[repeating-linear-gradient(var(--dash)_0_6px,transparent_6px_13px)]";

/** One stop on the way of a visit */
export function Step({ id: step, icon: Icon, title, text, state, exposed, refused, last, children }: Props) {
	const id = useId();
	const passes = state === "passes";
	return (
		<section
			aria-labelledby={id}
			data-step={step}
			tabIndex={-1}
			className={cn("relative outline-none ps-13 sm:ps-15", !last && "pb-9")}
		>
			{last ? null : (
				<span
					aria-hidden="true"
					style={{ "--dash": passes ? "var(--tone)" : "var(--line)" } as React.CSSProperties}
					className={cn(
						"absolute start-[17px] top-9 -bottom-1 w-1 rounded-full transition-colors duration-300",
						passes && !exposed ? "bg-(--tone)" : DASHED,
					)}
				/>
			)}
			<span
				data-dot={state}
				aria-hidden="true"
				className={cn(
					"absolute start-0 top-0 z-1 grid size-9.5 place-items-center rounded-full border-2 bg-bg transition-colors duration-300",
					passes && "border-(--tone) text-(--tone)",
					passes && last && "bg-(--tone) text-bg",
					state === "stops" && "border-text bg-text text-bg",
					state === "past" && "text-mute",
					refused && "border-bad bg-bad text-bg",
				)}
			>
				<Icon size={19} stroke={2.2} />
			</span>
			<h2 id={id} className="wrap-anywhere pt-1.5 font-semibold text-xl leading-snug tracking-[-0.02em]">
				{title}
			</h2>
			{text ? <p className="mt-0.5 max-w-[58ch] text-mute">{text}</p> : null}
			{refused ? (
				<Note tone="bad">
					<T id="ui.nginx.step" />
				</Note>
			) : null}
			{children}
		</section>
	);
}

/** Something to know about the current settings. Only shown when it applies. */
export function Note({ tone = "pw", children }: { tone?: "pw" | "bad"; children: ReactNode }) {
	return (
		<div
			className={cn(
				"wrap-anywhere mt-3 max-w-[60ch] rounded-xl px-3.5 py-2.5 text-[14.5px]",
				tone === "bad" ? "bg-bad/17" : "bg-pw/17",
			)}
		>
			{children}
		</div>
	);
}

/** What is wrong with a field. Give the field `aria-describedby={id}`. */
export function FieldProblem({ id, problem }: { id: string; problem?: Problem }) {
	return problem ? (
		<p id={id} className="mt-1.5 max-w-[60ch] font-medium text-bad text-sm">
			<T {...problem} />
		</p>
	) : null;
}
