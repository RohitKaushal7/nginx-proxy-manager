import { IconCheck, IconChevronRight } from "@tabler/icons-react";
import { DropdownMenu as Menu } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "src/lib/utils";

export const DropdownMenu = Menu.Root;
export const DropdownMenuTrigger = Menu.Trigger;
export const DropdownMenuSub = Menu.Sub;
export const DropdownMenuRadioGroup = Menu.RadioGroup;

const surface =
	"menu-sheet z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-48 overflow-y-auto rounded-2xl border bg-up p-1.5 shadow-2xl shadow-black/30";
const item =
	"relative flex min-h-10 select-none pointer-coarse:min-h-12 items-center gap-3 rounded-xl px-3 py-1.5 outline-none focus:bg-up2 data-disabled:opacity-50 [&_svg]:size-4.5 [&_svg]:shrink-0 [&_svg]:text-mute";

export function DropdownMenuContent({ className, sideOffset = 8, ...props }: ComponentProps<typeof Menu.Content>) {
	return (
		<Menu.Portal>
			<Menu.Content sideOffset={sideOffset} collisionPadding={8} className={cn(surface, className)} {...props} />
		</Menu.Portal>
	);
}

export function DropdownMenuItem({ className, ...props }: ComponentProps<typeof Menu.Item>) {
	return <Menu.Item className={cn(item, className)} {...props} />;
}

export function DropdownMenuRadioItem({ className, children, ...props }: ComponentProps<typeof Menu.RadioItem>) {
	return (
		<Menu.RadioItem className={cn(item, "pe-9", className)} {...props}>
			{children}
			<Menu.ItemIndicator className="absolute end-3">
				<IconCheck />
			</Menu.ItemIndicator>
		</Menu.RadioItem>
	);
}

export function DropdownMenuSeparator({ className, ...props }: ComponentProps<typeof Menu.Separator>) {
	return <Menu.Separator className={cn("mx-3 my-1.5 h-px bg-line", className)} {...props} />;
}

export function DropdownMenuSubTrigger({ className, children, ...props }: ComponentProps<typeof Menu.SubTrigger>) {
	return (
		<Menu.SubTrigger className={cn(item, "data-[state=open]:bg-up2", className)} {...props}>
			{children}
			<IconChevronRight className="ms-auto rtl:rotate-180" />
		</Menu.SubTrigger>
	);
}

export function DropdownMenuSubContent({ className, ...props }: ComponentProps<typeof Menu.SubContent>) {
	return (
		<Menu.Portal>
			<Menu.SubContent collisionPadding={8} className={cn(surface, className)} {...props} />
		</Menu.Portal>
	);
}
