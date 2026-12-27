import { useId } from "react";
import { cn } from "src/lib/utils";
import { T } from "src/locale";
import type { Place } from "./lib/reach";
import { PlaceIcon, placeName } from "./PlaceIcon";

interface Props {
	places: Place[];
	place: Place;
	label?: string;
	onChange: (id: string) => void;
}

// Longer than this, the names don't fit next to each other in the narrow column
const MAX_LENGTH = 34;

/** Where the visitor is. Becomes a menu when there are many places. */
export function PlaceSwitch({ places, place, label = "ui.place.label", onChange }: Props) {
	const id = useId();
	const isMenu = places.length > 4 || places.map(placeName).join("").length > MAX_LENGTH;

	return (
		<div>
			<div id={id} className="mb-1.5 text-mute text-sm">
				<T id={label} />
			</div>
			{isMenu ? (
				<select
					aria-labelledby={id}
					value={place.id}
					onChange={(e) => onChange(e.target.value)}
					className="h-11.5 w-full max-w-xs rounded-[14px] border bg-up px-3.5"
				>
					{places.map((p) => (
						<option key={p.id} value={p.id}>
							{placeName(p)}
						</option>
					))}
				</select>
			) : (
				<div
					role="group"
					aria-labelledby={id}
					className="inline-flex max-w-full gap-0.5 rounded-[14px] border bg-up p-1 max-sm:flex"
				>
					{places.map((p) => (
						<button
							key={p.id}
							type="button"
							aria-pressed={p.id === place.id}
							onClick={() => onChange(p.id)}
							className={cn(
								"flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-[10px] px-3 font-medium text-mute transition-colors hover:text-text max-sm:flex-1 max-sm:px-1 max-sm:text-sm max-sm:[&_svg]:hidden",
								p.id === place.id && "bg-solid font-semibold text-on-solid hover:text-on-solid",
							)}
						>
							<PlaceIcon place={p} size={17} />
							<span className="truncate">{placeName(p)}</span>
						</button>
					))}
				</div>
			)}
		</div>
	);
}
