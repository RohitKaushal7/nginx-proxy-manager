import { IconCheck, IconLoader2 } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { Button } from "src/components/ui/button";
import { T } from "src/locale";

interface Props {
	/** "saved" only says so, null shows nothing */
	mode: "new" | "changed" | "never" | "saved" | null;
	busy: boolean;
	requesting: boolean;
	error: ReactNode;
	onSave: () => void;
	onUndo: () => void;
}

const LABELS = { new: "ui.save.new", changed: "ui.save.unsaved", never: "ui.save.never" };

/** Appears once there is something to save */
export function SaveBar({ mode, busy, requesting, error, onSave, onUndo }: Props) {
	const editing = mode && mode !== "saved";
	return (
		<div className="pointer-events-none sticky bottom-3.5 z-10 mt-7 flex flex-col items-center gap-2 lg:col-span-full">
			{error ? (
				<div
					role="alert"
					className="wrap-anywhere pointer-events-auto w-full max-w-xl rounded-2xl border border-bad bg-up px-4 py-3 shadow-2xl shadow-black/30"
				>
					{error}
				</div>
			) : null}
			{editing ? (
				<div className="save-bar pointer-events-auto flex max-w-full items-center gap-2 rounded-full border bg-up p-2 ps-5 shadow-2xl shadow-black/30">
					<span className="me-2 min-w-0 leading-tight">
						{busy ? (
							<span className="flex items-center gap-2">
								<IconLoader2 size={18} aria-hidden="true" className="shrink-0 animate-spin" />
								<T id={requesting ? "ui.save.busy.certificate" : "ui.save.busy"} />
							</span>
						) : (
							<T id={LABELS[mode]} />
						)}
					</span>
					{mode === "never" ? null : (
						<Button disabled={busy} onClick={onUndo}>
							<T id={mode === "new" ? "ui.save.cancel" : "ui.save.undo"} />
						</Button>
					)}
					<Button variant="solid" disabled={busy} onClick={onSave}>
						<T id={mode === "new" ? "ui.add.proxy" : "save"} />
					</Button>
				</div>
			) : null}
			<div aria-live="polite">
				{mode === "saved" ? (
					<span className="save-bar flex h-11 items-center gap-2 rounded-full border bg-up px-5 font-semibold shadow-2xl shadow-black/30">
						<IconCheck size={18} aria-hidden="true" />
						<T id="ui.save.saved" />
					</span>
				) : null}
			</div>
		</div>
	);
}
