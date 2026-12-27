import type { ComponentProps } from "react";
import { cn } from "src/lib/utils";

/** The browser's own select: works everywhere, also on phones */
export function Select({ className, ...props }: ComponentProps<"select">) {
	return (
		<select
			className={cn(
				"h-11 w-full min-w-0 rounded-xl border bg-up px-3 text-base outline-none focus-visible:border-mute focus-visible:ring-4 focus-visible:ring-mute/20 disabled:opacity-70 aria-invalid:border-bad",
				className,
			)}
			{...props}
		/>
	);
}
