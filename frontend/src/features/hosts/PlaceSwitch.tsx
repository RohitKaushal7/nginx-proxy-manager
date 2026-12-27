import { useId } from "react";
import { Select } from "src/components/ui/select";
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
				<Select
					className="h-11.5 max-w-xs max-md:max-w-none rounded-[14px]"
					aria-labelledby={`${id} ${id}-value`}
					id={`${id}-value`}
					options={places.map((p) => ({
						value: p.id,
						label: placeName(p),
						icon: <PlaceIcon place={p} size={18} />,
					}))}
					value={place.id}
					onChange={onChange}
				/>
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
								"flex h-9 min-w-0 pointer-coarse:h-11 items-center justify-center gap-1.5 rounded-[10px] px-3 font-medium text-mute transition-colors hover:text-text max-sm:flex-1 max-sm:px-1 max-sm:text-sm max-sm:[&_svg]:hidden",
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
