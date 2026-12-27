import { useId } from "react";
import type { ProxyHost } from "src/api/backend";
import { customPaths, mainDestination, securityOf, toUrl } from "src/features/hosts/lib/url";
import { RouteLines } from "src/features/hosts/RouteLines";
import { T } from "src/locale";
import type { HostDraft } from "./lib/draft";

interface Props {
	draft: HostDraft;
	/** As it is saved, null for a new host */
	host: ProxyHost | null;
	/** Whether a visit gets to the app */
	arrives: boolean;
}

/** The whole page in a few lines, also while it's being edited */
export function RouteSummary({ draft, host, arrives }: Props) {
	const id = useId();
	const security = securityOf(draft);
	const destination = mainDestination(draft);

	return (
		<section aria-labelledby={id} className="max-w-88 rounded-2xl bg-up/70 px-4 py-3.5">
			<h2 id={id} className="sr-only">
				<T id="ui.summary" />
			</h2>
			<RouteLines
				arrives={arrives}
				route={{
					from: draft.domainNames,
					security,
					paths: customPaths(draft),
					target: destination.forwardHost ? toUrl(destination) : "",
				}}
				// A link only when it leads to what is shown
				isLive={(domain) =>
					!!host?.domainNames.includes(domain) && !domain.includes("*") && securityOf(host) === security
				}
			/>
		</section>
	);
}
