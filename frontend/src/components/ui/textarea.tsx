import type { ComponentProps } from "react";
import { cn } from "src/lib/utils";

/** For config and other text where every character counts */
export function CodeArea({ className, ...props }: ComponentProps<"textarea">) {
	return (
		<textarea
			spellCheck={false}
			autoCapitalize="none"
			autoComplete="off"
			dir="ltr"
			className={cn(
				"field-sizing-content min-h-28 w-full min-w-0 max-w-full rounded-xl border bg-bg px-3.5 py-3 font-mono text-[13px] leading-relaxed outline-none pointer-coarse:text-base pointer-coarse:leading-normal focus:border-mute focus:ring-4 focus:ring-mute/20 disabled:opacity-70 aria-invalid:border-bad",
				className,
			)}
			{...props}
		/>
	);
}
