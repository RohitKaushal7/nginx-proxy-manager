import { useEffect, useState } from "react";
import { useBlocker } from "react-router-dom";
import { T } from "src/locale";
import { DONE } from "src/shell/usePane";
import { Confirm } from "./confirm";

interface Options {
	/** Something was filled in */
	dirty: boolean;
	/** It has to stay open to tell how something went */
	busy?: boolean;
	/** It is on top of a page that has something to lose too, so the Back button only closes the panel */
	overlay?: boolean;
	onClose: () => void;
}

/** The browser asks before it closes the tab */
const useCloseWarning = (guarded: boolean) =>
	useEffect(() => {
		if (!guarded) {
			return;
		}
		const warn = (event: BeforeUnloadEvent) => event.preventDefault();
		window.addEventListener("beforeunload", warn);
		return () => window.removeEventListener("beforeunload", warn);
	}, [guarded]);

interface LeaveProps {
	busy?: boolean;
	title?: string;
	text?: string;
}

/** Asks before the page is left with something to lose. Only render it while there is, and only one at a time. */
export function LeaveGuard({ busy = false, title = "ui.leave", text = "ui.leave.text.any" }: LeaveProps) {
	useCloseWarning(true);
	const blocker = useBlocker(
		({ currentLocation, nextLocation }) => currentLocation.pathname !== nextLocation.pathname,
	);
	return (
		<Confirm
			open={blocker.state === "blocked"}
			title={<T id={busy ? "ui.leave.busy" : title} />}
			confirm={<T id="ui.leave.leave" />}
			cancel={<T id="ui.leave.stay" />}
			onConfirm={() => blocker.proceed?.()}
			onCancel={() => blocker.reset?.()}
		>
			<T id={busy ? "ui.leave.busy.text" : text} />
		</Confirm>
	);
}

/** For something to fill in: asks before it closes or makes place for another, and loses that. Render `question`. */
export const useDiscard = ({ dirty, busy = false, overlay, onClose }: Options) => {
	const [asking, setAsking] = useState(false);
	const guarded = dirty || busy;

	useCloseWarning(guarded);

	if (!overlay) {
		// Closing goes to another address, so the guard sees it
		return { close: onClose, question: guarded ? <PaneGuard busy={busy} /> : null };
	}
	return {
		close: () => {
			if (busy) {
				return;
			}
			if (dirty) {
				setAsking(true);
			} else {
				onClose();
			}
		},
		question: (
			<>
				<Question open={asking} onDiscard={onClose} onStay={() => setAsking(false)} />
				{guarded ? <BackGuard busy={busy} onClose={onClose} /> : null}
			</>
		),
	};
};

/** Whatever takes the place of the pane: the next in the list, another page, or nothing */
function PaneGuard({ busy }: { busy: boolean }) {
	const blocker = useBlocker(
		({ currentLocation, nextLocation, historyAction }) =>
			currentLocation.pathname !== nextLocation.pathname &&
			// The Back button can come by an address that was saved earlier
			(historyAction === "POP" || nextLocation.state?.done !== DONE.done),
	);
	return (
		<Question
			busy={busy}
			open={blocker.state === "blocked"}
			onDiscard={() => blocker.proceed?.()}
			onStay={() => blocker.reset?.()}
		/>
	);
}

/** The Back button of the browser closes the panel too */
function BackGuard({ busy, onClose }: { busy: boolean; onClose: () => void }) {
	const blocker = useBlocker(({ historyAction }) => historyAction === "POP");
	return (
		<Question
			busy={busy}
			open={blocker.state === "blocked"}
			onDiscard={() => {
				blocker.reset?.();
				onClose();
			}}
			onStay={() => blocker.reset?.()}
		/>
	);
}

interface QuestionProps {
	open: boolean;
	busy?: boolean;
	onDiscard: () => void;
	onStay: () => void;
}

function Question({ open, busy, onDiscard, onStay }: QuestionProps) {
	return (
		<Confirm
			open={open}
			title={<T id={busy ? "ui.leave.busy" : "ui.discard"} />}
			confirm={<T id={busy ? "ui.leave.leave" : "ui.discard.discard"} />}
			cancel={<T id={busy ? "ui.leave.stay" : "ui.discard.stay"} />}
			onConfirm={onDiscard}
			onCancel={onStay}
		>
			<T id={busy ? "ui.leave.busy.text" : "ui.discard.text"} />
		</Confirm>
	);
}
