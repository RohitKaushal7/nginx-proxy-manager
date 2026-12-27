import { cn } from "src/lib/utils";
import { T } from "src/locale";
import { type Security, schemeOf } from "./lib/url";
import { SecurityIcon } from "./SecurityIcon";

const MAX_ADDRESSES = 3;

export interface Route {
	/** Domains, or the port of a stream */
	from: string[];
	/** Null when it isn't a website */
	security: Security | null;
	/** Custom paths and where they go */
	paths: { path: string; target: string }[];
	/** Empty when nothing is filled in yet. Null when there is no destination at all. */
	target: string | null;
}

interface Props {
	route: Route;
	/** Whether a visit gets to the end */
	arrives: boolean;
	/** Whether a domain can be opened */
	isLive?: (domain: string) => boolean;
}

/** A host in a few lines: which address leads where. Drawn like the path on its page, in small. */
export function RouteLines({ route, arrives, isLive = () => false }: Props) {
	const { from, security, paths, target } = route;
	const more = from.length - MAX_ADDRESSES;

	return (
		<div className="relative ps-6.5">
			{target === null ? null : (
				<span
					aria-hidden="true"
					className={cn(
						"absolute start-[5px] top-2.5 bottom-2.5 w-0.5",
						arrives
							? "bg-(--tone)"
							: "bg-[repeating-linear-gradient(var(--mute)_0_4px,transparent_4px_9px)] opacity-60",
					)}
				/>
			)}
			<div className="relative">
				<Dot className={arrives ? "border-(--tone)" : "border-mute"} />
				<ul className="grid gap-1">
					{from.slice(0, MAX_ADDRESSES).map((name) => {
						const address = security ? `${schemeOf(security)}://${name}` : name;
						return (
							<li key={name} className="flex min-w-0 items-start gap-1.5">
								{security ? (
									<span className="flex h-[1.45em] items-center">
										<SecurityIcon security={security} size={16} />
									</span>
								) : null}
								{isLive(name) ? (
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
					{from.length ? null : (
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
					{paths.map(({ path, target }) => (
						<li key={path} dir="ltr" className="wrap-anywhere">
							<span className="font-semibold">{path}</span> <span className="text-mute">→ {target}</span>
						</li>
					))}
				</ul>
			) : null}
			{target === null ? null : (
				<p className="relative mt-3">
					<Dot className={arrives ? "border-(--tone) bg-(--tone)" : "border-mute"} />
					<span className="sr-only">
						<T id="ui.host.goes-to" />{" "}
					</span>
					{target ? (
						<span dir="ltr" className="wrap-anywhere font-semibold">
							{target}
						</span>
					) : (
						<span className="text-mute">
							<T id="ui.summary.destination" />
						</span>
					)}
				</p>
			)}
		</div>
	);
}

const Dot = ({ className }: { className: string }) => (
	<span
		aria-hidden="true"
		className={cn("absolute -start-6.5 top-[5px] size-3 rounded-full border-2 bg-up", className)}
	/>
);
