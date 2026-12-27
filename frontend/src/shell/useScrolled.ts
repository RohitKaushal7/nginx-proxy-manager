import { useSyncExternalStore } from "react";

const listen = (onChange: () => void) => {
	window.addEventListener("scroll", onChange, { passive: true });
	return () => window.removeEventListener("scroll", onChange);
};

/** Whether the page is scrolled further than this many pixels */
export const useScrolled = (past: number) => useSyncExternalStore(listen, () => window.scrollY > past);
