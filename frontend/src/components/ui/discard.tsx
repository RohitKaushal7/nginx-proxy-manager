import { type ReactNode, useEffect, useState } from "react";
import { useBlocker } from "react-router-dom";
import { T } from "src/locale";
import { Confirm } from "./confirm";

interface Options {
	/** Something was filled in */
	dirty: boolean;
	/** It has to stay open to tell how something went */
	busy?: boolean;
	onClose: () => void;
}

/** For a panel with something to fill in: asks before it closes and loses that. Put `question` inside the panel. */
export const useDiscard = ({ dirty, busy = false, onClose }: Options): { close: () => void; question: ReactNode } => {
	const [asking, setAsking] = useState(false);
	const guarded = dirty || busy;

	useEffect(() => {
		if (!guarded) {
			return;
		}
		const warn = (event: BeforeUnloadEvent) => event.preventDefault();
		window.addEventListener("beforeunload", warn);
		return () => window.removeEventListener("beforeunload", warn);
	}, [guarded]);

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
				{guarded ? <BackGuard busy={busy} /> : null}
			</>
		),
	};
};

/** The Back button of the browser closes the panel too */
function BackGuard({ busy }: { busy: boolean }) {
	const blocker = useBlocker(({ historyAction }) => historyAction === "POP");
	return (
		<Question
			busy={busy}
			open={blocker.state === "blocked"}
			onDiscard={() => blocker.proceed?.()}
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
