import { IconCheck, IconChevronDown } from "@tabler/icons-react";
import { Select as Radix } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "src/lib/utils";

export interface SelectOption<V extends string | number> {
	value: V;
	label: string;
	/** A second line in the menu, to tell options apart */
	hint?: string;
	icon?: ReactNode;
	/** Shows a dot in this colour, such as "pub" */
	tone?: string;
}

interface Props<V extends string | number>
	extends Omit<ComponentProps<typeof Radix.Trigger>, "value" | "onChange" | "dir" | "children"> {
	options: SelectOption<V>[];
	/** null, or anything that isn't an option, shows the placeholder */
	value: V | null;
	onChange: (value: V) => void;
	placeholder?: string;
	/** "inline" reads as a part of the text around it */
	variant?: "field" | "inline";
}

/** Pick one from a menu. Typing the first letters jumps to an option. */
export function Select<V extends string | number>(props: Props<V>) {
	const { options, value, onChange, placeholder, variant = "field", className, ...rest } = props;
	const inline = variant === "inline";
	const chosen = options.some((option) => option.value === value) ? String(value) : "";

	return (
		<Radix.Root
			value={chosen}
			onValueChange={(next) => {
				const option = options.find((known) => String(known.value) === next);
				if (option) {
					onChange(option.value);
				}
			}}
		>
			<Radix.Trigger
				className={cn(
					// A disabled fieldset doesn't stop pointer events by itself
					"group flex min-w-0 items-center text-start transition-colors disabled:pointer-events-none",
					inline
						? "gap-1 rounded-lg px-2 py-1 text-mute pointer-coarse:min-h-11 hover:bg-up2 hover:text-text data-[state=open]:bg-up2 data-[state=open]:text-text"
						: "h-11 w-full gap-2 rounded-xl border bg-up px-3.5 text-base hover:border-mute focus-visible:border-mute disabled:opacity-70 aria-invalid:border-bad data-[state=open]:border-mute data-placeholder:text-mute",
					className,
				)}
				{...rest}
			>
				<span className={cn("min-w-0 truncate", !inline && "flex-1")}>
					<Radix.Value placeholder={placeholder} />
				</span>
				<IconChevronDown
					size={inline ? 15 : 18}
					aria-hidden="true"
					className="shrink-0 text-mute transition-transform group-disabled:hidden group-data-[state=open]:rotate-180"
				/>
			</Radix.Trigger>
			<Radix.Portal>
				<Radix.Content
					position="popper"
					sideOffset={6}
					collisionPadding={8}
					className={cn(
						"menu-sheet z-50 max-h-[min(22rem,var(--radix-select-content-available-height))] max-w-[calc(100vw-1rem)] overflow-hidden rounded-2xl border bg-up shadow-2xl shadow-black/30",
						inline ? "min-w-36" : "min-w-(--radix-select-trigger-width)",
					)}
				>
					<Radix.Viewport className="p-1.5">
						{options.map(({ value: key, label, hint, icon, tone }) => (
							<Radix.Item
								key={key}
								value={String(key)}
								textValue={label}
								className="relative flex min-h-10 cursor-pointer pointer-coarse:min-h-12 select-none items-center gap-2.5 rounded-xl py-1.5 ps-3 pe-10 outline-none data-highlighted:bg-up2 data-[state=checked]:font-semibold"
							>
								{icon ? <span className="shrink-0 text-mute">{icon}</span> : null}
								{tone ? (
									<span
										aria-hidden="true"
										className="size-2.5 shrink-0 rounded-full"
										style={{ background: `var(--${tone})` }}
									/>
								) : null}
								<span className="wrap-anywhere min-w-0">
									<Radix.ItemText>
										{/* Keeps "*.example.com" in order in right-to-left languages */}
										<bdi>{label}</bdi>
									</Radix.ItemText>
									{hint ? (
										<span className="block font-normal text-[13px] text-mute leading-snug">
											{hint}
										</span>
									) : null}
								</span>
								<Radix.ItemIndicator className="absolute end-3">
									<IconCheck size={18} aria-hidden="true" />
								</Radix.ItemIndicator>
							</Radix.Item>
						))}
					</Radix.Viewport>
				</Radix.Content>
			</Radix.Portal>
		</Radix.Root>
	);
}
