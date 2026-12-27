import { useId } from "react";
import { type Route, RouteLines } from "src/features/hosts/RouteLines";
import { T } from "src/locale";

interface Props {
	route: Route;
	/** Whether a visit gets to the end */
	arrives: boolean;
	/** The site as it is saved, null for a new one */
	saved: Pick<Route, "from" | "security"> | null;
}

/** The whole page in a few lines, also while it's being edited */
export function RouteSummary({ route, arrives, saved }: Props) {
	const id = useId();
	return (
		<section aria-labelledby={id} className="max-w-88 rounded-2xl bg-up/70 px-4 py-3.5">
			<h2 id={id} className="sr-only">
				<T id="ui.summary" />
			</h2>
			<RouteLines
				arrives={arrives}
				route={route}
				// A link only when it leads to what is shown
				isLive={(domain) =>
					route.security !== null &&
					saved?.security === route.security &&
					saved.from.includes(domain) &&
					!domain.includes("*")
				}
			/>
		</section>
	);
}
