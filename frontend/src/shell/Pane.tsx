import { IconArrowLeft, IconCheck } from "@tabler/icons-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { Button } from "src/components/ui/button";
import { T } from "src/locale";

export interface PaneProps {
	onClose: () => void;
	title: ReactNode;
	description?: ReactNode;
	children: ReactNode;
	footer?: ReactNode;
	/** It was just saved, and that is why it is here again */
	saved?: boolean;
}

/** Something picked from the page, next to the list it is in. Goes into the `pane` of a SplitPage. */
export function Pane({ onClose, title, description, children, footer, saved }: PaneProps) {
	const id = useId();
	const heading = useRef<HTMLHeadingElement>(null);

	// Also for the next one that is picked: the list stays where it is, so nothing else says that this changed
	useEffect(() => heading.current?.focus({ preventScroll: true }), []);

	return (
		<section
			aria-labelledby={id}
			style={{ viewTransitionName: "split-pane" }}
			onKeyDown={(e) => {
				// A menu or question on top of it closes first
				if (e.key === "Escape" && !e.defaultPrevented && !e.nativeEvent.isComposing) {
					onClose();
				}
			}}
			className="flex min-w-0 flex-col lg:sticky lg:top-4 lg:h-[calc(100dvh-6.25rem)] lg:self-start lg:border-s"
		>
			<header className="flex flex-col items-start gap-3 pt-2 pb-4 lg:px-8 lg:pt-4">
				<Button className="gap-1.5 ps-3" onClick={onClose}>
					<IconArrowLeft size={17} aria-hidden="true" className="rtl:rotate-180" />
					<T id="ui.pane.back" />
				</Button>
				<div className="w-full max-w-3xl">
					<div className="flex flex-wrap items-center gap-x-4">
						<h1
							id={id}
							ref={heading}
							tabIndex={-1}
							className="wrap-anywhere min-w-0 font-semibold text-3xl leading-tight tracking-[-0.03em] outline-none"
						>
							{title}
						</h1>
						<Saved saved={saved} />
					</div>
					{description ? <p className="wrap-anywhere mt-1 text-mute">{description}</p> : null}
				</div>
			</header>
			<div className="min-h-0 flex-1 pb-6 lg:overflow-y-auto lg:px-8 lg:pt-1">
				<div className="min-w-0 max-w-3xl">{children}</div>
			</div>
			{footer ? (
				<footer className="sticky bottom-0 z-10 border-t bg-bg py-4 lg:static lg:px-8">
					<div className="flex max-w-3xl justify-end gap-2">{footer}</div>
				</footer>
			) : null}
		</section>
	);
}

function Saved({ saved }: { saved?: boolean }) {
	const [shown, setShown] = useState(false);

	useEffect(() => {
		setShown(!!saved);
		if (saved) {
			const timer = setTimeout(() => setShown(false), 3000);
			return () => clearTimeout(timer);
		}
	}, [saved]);

	return (
		<span role="status">
			{shown ? (
				<span className="save-bar flex items-center gap-1.5 font-semibold">
					<IconCheck size={17} aria-hidden="true" />
					<T id="ui.save.saved" />
				</span>
			) : null}
		</span>
	);
}
