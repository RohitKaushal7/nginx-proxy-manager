import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

/** Goes past a pane that still looks unsaved, because it was just saved or deleted */
export const DONE = { done: true };

/** Opening and closing what is picked on a page. `base` is the page itself, such as "/access". */
export const usePane = (base: string) => {
	const navigate = useNavigate();
	// The last one that was saved. Counts, to start over each time with what the server made of it.
	const [saves, setSaves] = useState({ id: 0, count: 0, at: 0 });
	const options = { preventScrollReset: true, viewTransition: true, replace: true };

	return {
		/** Asks first when there are unsaved changes */
		close: () => navigate(base, options),
		/** What it was about is gone */
		leave: () => navigate(base, { ...options, state: DONE }),
		saved: (id: number) => {
			setSaves({ id, count: saves.count + 1, at: Date.now() });
			navigate(`${base}/${id}`, { ...options, state: DONE });
		},
		keyOf: (id: number) => (saves.id === id ? `${id}-${saves.count}` : `${id}`),
		justSaved: (id: number) => saves.id === id && Date.now() - saves.at < 1000,
	};
};

/** For links that open something in the pane. Back returns to the list, however many were looked at. */
export const usePaneLink = () => {
	const { id } = useParams();
	return { preventScrollReset: true, viewTransition: true, replace: !!id };
};
