import { useState } from "react";
import type { Place } from "./lib/reach";

// Kept while moving between the homepage and a host
let last = "internet";

/** Where the visitor is */
export const usePlace = (places: Place[]): [place: Place, change: (id: string) => void] => {
	const [id, setId] = useState(last);
	return [
		places.find((place) => place.id === id) ?? places[0],
		(next) => {
			last = next;
			setId(next);
		},
	];
};
