import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "src/lib/utils";

const buttonVariants = cva(
	"inline-flex shrink-0 items-center justify-center select-none gap-2 whitespace-nowrap rounded-full transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0",
	{
		variants: {
			variant: {
				solid: "bg-solid font-semibold text-on-solid hover:opacity-90",
				soft: "bg-up2 hover:bg-line",
				ghost: "text-mute hover:text-text",
			},
			size: { default: "h-10 px-4 pointer-coarse:h-11", icon: "size-10 pointer-coarse:size-11" },
		},
		defaultVariants: { variant: "soft", size: "default" },
	},
);

type Props = ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean };

export function Button({ className, variant, size, asChild, ...props }: Props) {
	const Component = asChild ? Slot.Root : "button";
	return <Component className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
