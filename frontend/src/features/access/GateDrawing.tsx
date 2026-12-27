import type { AccessList } from "src/api/backend";
import { GATES } from "src/features/hosts/describe";
import type { Place } from "src/features/hosts/lib/reach";
import { PlaceIcon, placeName } from "src/features/hosts/PlaceIcon";
import { cn } from "src/lib/utils";
import { T } from "src/locale";
import { reachByPlace } from "./lib/lists";

const DOTS = "bg-[repeating-linear-gradient(90deg,var(--line)_0_4px,transparent_4px_10px)]";
const DASHES = "bg-[repeating-linear-gradient(90deg,var(--tone)_0_9px,transparent_9px_14px)]";

/** The places visitors come from, and what each of them gets at the gate. Colours come from `--tone`. */
export function GateDrawing({ list, places }: { list: AccessList | undefined; places: Place[] }) {
	return (
		<ul className="grid grid-cols-[auto_minmax(1.5rem,1fr)_auto_auto] items-center overflow-hidden">
			{reachByPlace(list, places).map(({ place, reach }) => {
				const { icon: Icon, label } = GATES[reach];
				const shut = reach === "closed" || reach === "unknown";
				return (
					<li key={place.id} className="col-span-full grid min-h-10 grid-cols-subgrid items-center">
						<span className="flex min-w-0 items-center gap-2 pe-3">
							<PlaceIcon place={place} size={18} />
							<span className="wrap-anywhere">{placeName(place)}</span>
						</span>
						<span
							aria-hidden="true"
							className={cn(
								"h-1 rounded-s-full transition-colors duration-300",
								shut ? DOTS : reach === "some" ? DASHES : "bg-(--tone)",
							)}
						/>
						<span className="relative grid self-stretch place-items-center">
							{/* The wall between the visitors and the hosts */}
							<span aria-hidden="true" className="absolute inset-y-0 w-1 bg-(--tone)/30" />
							<span
								className={cn(
									"relative grid size-7.5 place-items-center rounded-full bg-(--tone) text-bg transition-colors duration-300",
									shut && "bg-up2 text-mute",
								)}
							>
								<Icon size={17} stroke={2.4} aria-hidden="true" />
							</span>
						</span>
						<span className={cn("ps-2.5 font-semibold text-sm", shut ? "text-mute" : "text-(--tone)")}>
							<T id={label} />
						</span>
					</li>
				);
			})}
		</ul>
	);
}
