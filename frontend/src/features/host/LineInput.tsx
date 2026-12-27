import type { ComponentProps } from "react";
import { cn } from "src/lib/utils";

/** A value that reads as text and can be edited in place. Grows with what is typed. */
export function LineInput({ className, ...props }: ComponentProps<"input">) {
	return (
		<input
			autoCapitalize="none"
			autoComplete="off"
			autoCorrect="off"
			spellCheck={false}
			dir="ltr"
			className={cn(
				"field-sizing-content min-w-[3ch] max-w-full rounded-none border-0 border-line border-b-2 bg-transparent py-0.5 font-medium text-[22px] pointer-coarse:min-h-11 tracking-[-0.02em] outline-none transition-colors placeholder:text-mute/60 hover:border-mute focus:border-(--tone) disabled:border-transparent aria-invalid:border-bad",
				className,
			)}
			{...props}
		/>
	);
}
