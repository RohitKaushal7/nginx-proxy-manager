import { type ReactNode, useEffect, useState } from "react";
import { useBlocker } from "react-router-dom";
import { T } from "src/locale";
import { Confirm } from "./confirm";

interface Options {
	/** Something was filled in */
	dirty: boolean;
	/** It has to stay open to tell how something went */
	busy?: boolean;
	/** The page behind it has something to lose too, so the Back button only closes the panel */
	onPage?: boolean;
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

/** For a panel with something to fill in: asks before it closes and loses that. Put `question` inside the panel. */
export const useDiscard = ({
	dirty,
	busy = false,
	onPage = false,
	onClose,
}: Options): { close: () => void; question: ReactNode } => {
	const [asking, setAsking] = useState(false);
	const guarded = dirty || busy;

	useCloseWarning(guarded);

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
				{guarded ? <BackGuard busy={busy} onClose={onPage ? onClose : undefined} /> : null}
			</>
		),
	};
};

/** The Back button of the browser closes the panel too */
function BackGuard({ busy, onClose }: { busy: boolean; onClose?: () => void }) {
	const blocker = useBlocker(({ historyAction }) => historyAction === "POP");
	return (
		<Question
			busy={busy}
			open={blocker.state === "blocked"}
			onDiscard={() => {
				if (onClose) {
					blocker.reset?.();
					onClose();
				} else {
					blocker.proceed?.();
				}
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
