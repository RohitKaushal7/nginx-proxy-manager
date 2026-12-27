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
	/** The content takes the height there is and scrolls by itself */
	fill?: boolean;
}

/** A panel at the side of the page, for something small that shouldn't take you away */
export function Sheet({ open, onClose, title, description, children, footer, fill }: Props) {
	const returnFocus = useReturnFocus();
	return (
		<Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
			<Dialog.Portal>
				<Dialog.Overlay className="overlay-in fixed inset-0 z-40 bg-black/50" />
				<Dialog.Content
					{...returnFocus}
					{...(description ? {} : { "aria-describedby": undefined })}
					className="sheet-in fixed inset-y-0 end-0 z-50 flex w-full max-w-lg flex-col border-s bg-bg shadow-2xl outline-none"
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
					<div
						className={cn("min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-6 sm:px-7", fill && "flex flex-col")}
					>
						{children}
					</div>
					{footer ? (
						<footer className="flex justify-end gap-2 border-t px-5 py-4 sm:px-7">{footer}</footer>
					) : null}
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	);
}
