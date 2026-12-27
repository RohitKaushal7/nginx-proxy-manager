import type { ComponentProps } from "react";
import { cn } from "src/lib/utils";

export function Input({ className, ...props }: ComponentProps<"input">) {
	return (
		<input
			className={cn(
				"h-12.5 w-full min-w-0 rounded-[14px] border bg-up px-4 text-base outline-none transition-shadow placeholder:text-mute focus:border-mute focus:ring-4 focus:ring-mute/20 aria-invalid:border-bad",
				className,
			)}
			{...props}
		/>
	);
}
