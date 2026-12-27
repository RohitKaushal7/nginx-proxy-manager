import { useEffect, useLayoutEffect, useRef } from "react";

/** A form that is turned off while it is sent loses the keyboard. This puts it back, for when something has to be fixed. */
export const useKeepFocus = (busy: boolean) => {
	const from = useRef<Element | null>(null);

	// Before the browser notices that the button in use is turned off
	useLayoutEffect(() => {
		if (busy) {
			from.current = document.activeElement;
		}
	}, [busy]);

	useEffect(() => {
		const lost = !document.activeElement || document.activeElement === document.body;
		if (!busy && lost && from.current instanceof HTMLElement && from.current.isConnected) {
			from.current.focus({ preventScroll: true });
		}
	}, [busy]);
};
