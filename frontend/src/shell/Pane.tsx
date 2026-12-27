import { IconCheck } from "@tabler/icons-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { T } from "src/locale";
import { BarEdge, ScreenBar } from "./ScreenBar";

export interface PaneProps {
	onClose: () => void;
	title: ReactNode;
	description?: ReactNode;
	children: ReactNode;
	footer?: ReactNode;
	/** It was just saved, and that is why it is here again */
	saved?: boolean;
}

/**
 * Something picked from the page, next to the list it is in. A screen of its own on a phone. Goes into the `pane` of a
 * SplitPage.
 */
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
			className="-mx-4 flex min-w-0 flex-col px-4 max-md:min-h-dvh sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0 lg:sticky lg:top-(--bar) lg:h-[calc(100dvh-var(--bar))] lg:self-start lg:border-s"
		>
			<ScreenBar title={title} onBack={onClose} className="-mx-4 sm:-mx-6 md:mx-0 lg:px-8" wide />
			<header className="pt-2 pb-4 lg:px-8 lg:pb-1">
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
			{/* Positioned, or what is hidden for screen readers in here would make the page longer */}
			<div className="fade-top relative min-h-0 flex-1 pb-6 lg:overflow-y-auto lg:px-8 lg:pt-4">
				<div className="min-w-0 max-w-3xl">{children}</div>
			</div>
			{footer ? (
				<footer className="sticky bottom-0 z-10 -mx-4 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:-mx-6 sm:px-6 lg:relative lg:mx-0 lg:px-8 lg:pb-4">
					<BarEdge side="bottom" />
					<div className="relative flex max-w-3xl justify-end gap-2">{footer}</div>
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
