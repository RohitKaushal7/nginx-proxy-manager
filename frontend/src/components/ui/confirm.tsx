import { AlertDialog } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "src/lib/utils";
import { Button } from "./button";
import { useReturnFocus } from "./useReturnFocus";

interface Props {
	open: boolean;
	title: ReactNode;
	children?: ReactNode;
	confirm: ReactNode;
	cancel: ReactNode;
	onConfirm: () => void;
	onCancel: () => void;
	busy?: boolean;
	/** Nothing gets lost */
	harmless?: boolean;
}

/** Asks before something that can't be undone */
export function Confirm({ open, title, children, confirm, cancel, onConfirm, onCancel, busy, harmless }: Props) {
	const returnFocus = useReturnFocus();
	return (
		<AlertDialog.Root open={open} onOpenChange={(next) => !next && onCancel()}>
			<AlertDialog.Portal>
				<AlertDialog.Overlay className="overlay-in fixed inset-0 z-50 bg-black/50" />
				<AlertDialog.Content
					{...returnFocus}
					{...(children ? {} : { "aria-describedby": undefined })}
					className="sheet-up fixed inset-x-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-50 mx-auto max-h-[85dvh] overflow-y-auto rounded-3xl border bg-up p-6 shadow-2xl outline-none md:top-1/2 md:bottom-auto md:w-full md:max-w-md md:-translate-y-1/2"
				>
					<AlertDialog.Title className="font-semibold text-2xl leading-tight tracking-[-0.03em]">
						{title}
					</AlertDialog.Title>
					{children ? (
						<AlertDialog.Description asChild>
							<div className="mt-2 text-mute">{children}</div>
						</AlertDialog.Description>
					) : null}
					<div className="mt-6 flex justify-end gap-2 max-md:flex-col-reverse max-md:*:h-12">
						<AlertDialog.Cancel asChild>
							<Button>{cancel}</Button>
						</AlertDialog.Cancel>
						<Button
							disabled={busy}
							onClick={onConfirm}
							variant={harmless ? "solid" : undefined}
							className={cn(!harmless && "bg-bad font-semibold text-bg hover:bg-bad hover:opacity-90")}
						>
							{confirm}
						</Button>
					</div>
				</AlertDialog.Content>
			</AlertDialog.Portal>
		</AlertDialog.Root>
	);
}
