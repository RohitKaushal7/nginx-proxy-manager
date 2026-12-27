import { IconX } from "@tabler/icons-react";
import { Dialog } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "src/lib/utils";
import { intl } from "src/locale";
import { Button } from "./button";
import { useReturnFocus } from "./useReturnFocus";

interface Props {
	open: boolean;
	onClose: () => void;
	title: ReactNode;
	description?: ReactNode;
	children: ReactNode;
	footer?: ReactNode;
	/** For something with long lines */
	wide?: boolean;
}

/** A panel at the side of the page, or coming up from below on a phone, for something small that shouldn't take you away */
export function Sheet({ open, onClose, title, description, children, footer, wide }: Props) {
	const returnFocus = useReturnFocus();
	return (
		<Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
			<Dialog.Portal>
				<Dialog.Overlay className="overlay-in fixed inset-0 z-40 bg-black/50" />
				<Dialog.Content
					{...returnFocus}
					{...(description ? {} : { "aria-describedby": undefined })}
					className={cn(
						"sheet-in fixed end-0 bottom-0 z-50 flex w-full flex-col bg-bg shadow-2xl outline-none md:top-0 md:border-s",
						"max-md:top-[calc(env(safe-area-inset-top)+1.5rem)] max-md:rounded-t-3xl",
						wide ? "md:max-w-3xl" : "md:max-w-xl",
					)}
				>
					<header className="flex items-start gap-4 px-5 pt-5 pb-3 sm:px-7 sm:pt-7">
						<div className="min-w-0 flex-1">
							<Dialog.Title className="font-semibold text-2xl tracking-[-0.03em]">{title}</Dialog.Title>
							{description ? (
								<Dialog.Description className="mt-1 text-mute">{description}</Dialog.Description>
							) : null}
						</div>
						<Dialog.Close asChild>
							<Button variant="ghost" size="icon" aria-label={intl.formatMessage({ id: "action.close" })}>
								<IconX size={20} />
							</Button>
						</Dialog.Close>
					</header>
					<div className="@container relative min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-6 sm:px-7">
						{children}
					</div>
					{footer ? (
						<footer className="flex justify-end gap-2 border-t px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-7">
							{footer}
						</footer>
					) : null}
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	);
}
