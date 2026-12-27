import { Switch as Radix } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "src/lib/utils";

export function Switch({ className, ...props }: ComponentProps<typeof Radix.Root>) {
	return (
		<Radix.Root
			className={cn(
				"relative h-6.5 w-11 shrink-0 rounded-full bg-line transition-colors disabled:opacity-60 pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5 pointer-coarse:after:content-[''] data-[state=checked]:bg-(--tone,var(--solid))",
				className,
			)}
			{...props}
		>
			<Radix.Thumb className="absolute start-[3px] top-[3px] block size-5 rounded-full bg-white transition-[inset-inline-start] data-[state=checked]:start-[21px] dark:data-[state=checked]:bg-bg" />
		</Radix.Root>
	);
}
