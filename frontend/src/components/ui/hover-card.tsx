import { HoverCard as Radix } from "radix-ui";
import { type ReactNode, useState } from "react";

interface Props {
	/** What the card is about. Has to be a link or a button. */
	children: ReactNode;
	card: ReactNode;
}

/** More about something, for those who point at it or reach it with the keyboard */
export function HoverCard({ children, card }: Props) {
	const [open, setOpen] = useState(false);
	return (
		<Radix.Root open={open} onOpenChange={setOpen} openDelay={350} closeDelay={250}>
			<Radix.Trigger asChild onClick={() => setOpen(false)}>
				{children}
			</Radix.Trigger>
			<Radix.Portal>
				<Radix.Content
					align="start"
					sideOffset={8}
					collisionPadding={12}
					className="overlay-in z-50 w-84 max-w-[calc(100vw-1.5rem)] rounded-2xl border bg-up shadow-2xl shadow-black/30"
				>
					{card}
				</Radix.Content>
			</Radix.Portal>
		</Radix.Root>
	);
}
