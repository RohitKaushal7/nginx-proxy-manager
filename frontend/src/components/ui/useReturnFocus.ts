import { useRef } from "react";

/** Puts the keyboard back where it was before a panel or dialog opened. Spread this on its content. */
export const useReturnFocus = () => {
	const from = useRef<Element | null>(null);
	return {
		onOpenAutoFocus: () => {
			from.current = document.activeElement;
		},
		onCloseAutoFocus: (event: Event) => {
			event.preventDefault();
			if (from.current instanceof HTMLElement && from.current.isConnected) {
				from.current.focus();
			}
		},
	};
};
