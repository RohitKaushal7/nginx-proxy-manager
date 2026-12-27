import type { ComponentProps } from "react";
import { cn } from "src/lib/utils";
import { Button } from "./button";

/** Sits next to the field it belongs to. On a phone it floats above the tabs, in reach of a thumb. */
export function AddButton({ className, ...props }: ComponentProps<typeof Button>) {
	return (
		<Button
			size="icon"
			className={cn(
				"[&_svg]:size-5 md:size-12.5 md:rounded-[14px]",
				"not-typing max-md:fixed max-md:end-4 max-md:bottom-[calc(var(--under-tabs)+4.5rem)] max-md:z-20 max-md:size-14 max-md:bg-solid max-md:text-on-solid max-md:shadow-black/25 max-md:shadow-xl max-md:[&_svg]:size-6.5",
				className,
			)}
			{...props}
		/>
	);
}
