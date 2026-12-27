import { useId } from "react";
import type { ProxyHost } from "src/api/backend";
import { mainDestination, schemeOf, securityOf, toUrl } from "src/features/hosts/lib/url";
import { SecurityIcon } from "src/features/hosts/SecurityIcon";
import { cn } from "src/lib/utils";
import { T } from "src/locale";
import type { HostDraft } from "./lib/draft";

const MAX_ADDRESSES = 3;

interface Props {
	draft: HostDraft;
	/** As it is saved, null for a new host */
	host: ProxyHost | null;
	/** Whether a visit gets to the app */
	arrives: boolean;
}

/** The whole page in a few lines: which address leads where */
export function RouteSummary({ draft, host, arrives }: Props) {
	const id = useId();
	const security = securityOf(draft);
	const destination = mainDestination(draft);
	const paths = draft.locations.filter(({ path, forwardHost }) => path && path !== "/" && forwardHost);
	const more = draft.domainNames.length - MAX_ADDRESSES;

	return (
		<section aria-labelledby={id} className="relative max-w-88 rounded-2xl bg-up/70 py-3.5 pe-4 ps-10">
			<h2 id={id} className="sr-only">
				<T id="ui.summary" />
			</h2>
			{/* The path beside it, in small */}
			<span
				aria-hidden="true"
				className={cn(
					"absolute start-[18px] top-6 bottom-6 w-0.5",
					arrives
						? "bg-(--tone)"
						: "bg-[repeating-linear-gradient(var(--mute)_0_4px,transparent_4px_9px)] opacity-60",
				)}
			/>
			<div className="relative">
				<Dot className={arrives ? "border-(--tone)" : "border-mute"} />
				<ul className="grid gap-1">
					{draft.domainNames.slice(0, MAX_ADDRESSES).map((domain) => {
						const address = `${schemeOf(security)}://${domain}`;
						// A link only when it leads to what is shown
						const live =
							host?.domainNames.includes(domain) &&
							!domain.includes("*") &&
							securityOf(host) === security;
						return (
							<li key={domain} className="flex min-w-0 items-start gap-1.5">
								<span className="flex h-[1.45em] items-center">
									<SecurityIcon security={security} size={16} />
								</span>
								{live ? (
									<a
										href={address}
										target="_blank"
										rel="noreferrer"
										dir="ltr"
										className="wrap-anywhere min-w-0 font-semibold underline decoration-line underline-offset-3 hover:decoration-text"
									>
										{address}
									</a>
								) : (
									<span dir="ltr" className="wrap-anywhere min-w-0 font-semibold">
										{address}
									</span>
								)}
							</li>
						);
					})}
					{draft.domainNames.length ? null : (
						<li className="text-mute">
							<T id="ui.summary.address" />
						</li>
					)}
					{more > 0 ? (
						<li className="text-mute text-sm">
							<T id="ui.summary.more" data={{ count: more }} />
						</li>
					) : null}
				</ul>
			</div>
			{paths.length ? (
				<ul className="mt-3 grid gap-1 text-sm">
					{paths.map((path) => (
						<li key={path.path} dir="ltr" className="wrap-anywhere">
							<span className="font-semibold">{path.path}</span>{" "}
							<span className="text-mute">→ {toUrl(path)}</span>
						</li>
					))}
				</ul>
			) : null}
			<p className="relative mt-3">
				<Dot className={arrives ? "border-(--tone) bg-(--tone)" : "border-mute"} />
				<span className="sr-only">
					<T id="ui.host.goes-to" />{" "}
				</span>
				{destination.forwardHost ? (
					<span dir="ltr" className="wrap-anywhere font-semibold">
						{toUrl(destination)}
					</span>
				) : (
					<span className="text-mute">
						<T id="ui.summary.destination" />
					</span>
				)}
			</p>
		</section>
	);
}

const Dot = ({ className }: { className: string }) => (
	<span
		aria-hidden="true"
		className={cn("absolute -start-[27px] top-[5px] size-3 rounded-full border-2 bg-up", className)}
	/>
);
