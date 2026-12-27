import { IconPencil } from "@tabler/icons-react";
import { Popover } from "radix-ui";
import { type ReactNode, useMemo, useState } from "react";
import { Input } from "src/components/ui/input";
import { AppIcon, useIconNames } from "src/features/hosts/AppIcon";
import { type ChosenIcon, findIcon, LETTER, searchIcons, suggestIcons } from "src/features/hosts/lib/appIcon";
import { cn } from "src/lib/utils";
import { intl, T } from "src/locale";

interface Props {
	/** What the icon is found by */
	name: string;
	forwardHost?: string;
	domain: string;
	/** What was picked by hand, if anything */
	value: ChosenIcon;
	onChange: (icon: ChosenIcon) => void;
	/** The icon as it is now */
	children: ReactNode;
}

const nameOf = (icon: string) => icon.replace(/-/g, " ");

/** The icon of a host as a button, to pick another one, its first letter, or the one found by its name */
export function IconPicker({ name, forwardHost = "", domain, value, onChange, children }: Props) {
	const { data: names } = useIconNames();
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState("");
	const words = query.trim();

	const shown = useMemo(
		() => (words ? searchIcons(names ?? new Set(), words) : suggestIcons(names ?? new Set(), forwardHost, domain)),
		[names, words, forwardHost, domain],
	);
	const found = names ? findIcon(names, forwardHost, domain) : null;

	const pick = (icon: ChosenIcon) => {
		setOpen(false);
		if (icon !== value) {
			onChange(icon);
		}
	};

	const option = "flex min-w-0 flex-1 items-center gap-2.5 rounded-xl border p-2 text-start hover:border-mute";
	return (
		<Popover.Root
			modal
			open={open}
			onOpenChange={(next) => {
				setOpen(next);
				setQuery("");
			}}
		>
			<Popover.Trigger
				aria-label={intl.formatMessage({ id: "ui.icon.change" })}
				className="group relative block rounded-[27px] text-start"
			>
				{children}
				<span
					aria-hidden="true"
					className="absolute -end-1.5 -bottom-1.5 grid size-7 place-items-center rounded-full border bg-up text-mute shadow-black/10 shadow-md transition-colors group-hover:text-text"
				>
					<IconPencil size={15} />
				</span>
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Content
					align="start"
					sideOffset={12}
					collisionPadding={12}
					aria-label={intl.formatMessage({ id: "ui.icon.change" })}
					// On a phone the keyboard would cover what there is to pick
					onOpenAutoFocus={(e) => window.matchMedia("(pointer: coarse)").matches && e.preventDefault()}
					className="menu-sheet z-50 flex max-h-(--radix-popover-content-available-height) w-92 flex-col gap-3 rounded-2xl border bg-up p-3 shadow-2xl shadow-black/30 outline-none"
				>
					<Input
						type="search"
						className="h-11 shrink-0 rounded-xl bg-bg"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						aria-label={intl.formatMessage({ id: "ui.icon.find" })}
						placeholder={intl.formatMessage({ id: "ui.icon.find" })}
						autoComplete="off"
						autoCapitalize="none"
						spellCheck={false}
					/>
					{words ? null : (
						<div className="flex shrink-0 gap-2">
							<button
								type="button"
								aria-pressed={value === undefined}
								className={cn(option, value === undefined && "border-text")}
								onClick={() => pick(undefined)}
							>
								<AppIcon name={name} forwardHost={forwardHost} domain={domain} className="bg-up2" />
								<span className="min-w-0 leading-tight">
									<b className="block font-semibold">
										<T id="ui.icon.auto" />
									</b>
									<span className="block text-mute text-sm">
										<T id={found ? "ui.icon.auto.found" : "ui.icon.auto.none"} />
									</span>
								</span>
							</button>
							<button
								type="button"
								aria-pressed={value === LETTER}
								className={cn(option, value === LETTER && "border-text")}
								onClick={() => pick(LETTER)}
							>
								<AppIcon name={name} icon={LETTER} className="bg-up2" />
								<b className="font-semibold">
									<T id="ui.icon.letter" />
								</b>
							</button>
						</div>
					)}
					{shown.length ? (
						<ul className="-mx-1 grid min-h-0 grid-cols-6 gap-1 overflow-y-auto overscroll-contain p-1">
							{shown.map((icon) => (
								<li key={icon}>
									<button
										type="button"
										aria-label={nameOf(icon)}
										aria-pressed={value === icon}
										onClick={() => pick(icon)}
										className={cn(
											"grid w-full place-items-center gap-1 rounded-xl p-1 hover:bg-up2",
											value === icon && "bg-up2 outline-2 outline-text",
										)}
									>
										<AppIcon name={icon} icon={icon} className="size-10 bg-up2" />
										<span
											aria-hidden="true"
											className="max-w-full truncate text-[11px] text-mute leading-tight"
										>
											{nameOf(icon)}
										</span>
									</button>
								</li>
							))}
						</ul>
					) : (
						<p role="status" className="px-1 py-3 text-mute">
							<T id="ui.icon.nothing" />
						</p>
					)}
				</Popover.Content>
			</Popover.Portal>
		</Popover.Root>
	);
}
