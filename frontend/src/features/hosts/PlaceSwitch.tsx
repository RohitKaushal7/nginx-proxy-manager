import { IconChevronDown } from "@tabler/icons-react";
import { useId } from "react";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "src/components/ui/dropdown-menu";
import { cn } from "src/lib/utils";
import { intl, T } from "src/locale";
import type { Place } from "./lib/reach";
import { PlaceIcon, placeName } from "./PlaceIcon";

interface Props {
	places: Place[];
	place: Place;
	label?: string;
	onChange: (id: string) => void;
}

const MAX_TABS = 3;
// Longer than this, the names don't fit next to each other in the narrow column
const MAX_LENGTH = 34;

/** How many are always in view. The others are behind a menu. */
const countTabs = (places: Place[]): number => {
	let length = 0;
	const tooMany = places.findIndex((place, index) => {
		length += placeName(place).length;
		return index >= MAX_TABS || (index > 0 && length > MAX_LENGTH);
	});
	return tooMany < 0 ? places.length : tooMany;
};

const TAB =
	"flex h-9 min-w-0 pointer-coarse:h-11 items-center justify-center gap-1.5 rounded-[10px] px-3 font-medium text-mute transition-colors hover:text-text max-sm:px-1.5 max-sm:text-sm";
const CHOSEN = "bg-solid font-semibold text-on-solid hover:text-on-solid";

/** Where the visitor is */
export function PlaceSwitch({ places, place, label = "ui.place.label", onChange }: Props) {
	const id = useId();
	const count = countTabs(places);
	const others = places.slice(count);
	const other = others.find(({ id: key }) => key === place.id);

	return (
		<div>
			<div id={id} className="mb-1.5 text-mute text-sm">
				<T id={label} />
			</div>
			<div
				role="group"
				aria-labelledby={id}
				className="inline-flex max-w-full gap-0.5 rounded-[14px] border bg-up p-1 max-sm:flex"
			>
				{places.slice(0, count).map((p) => (
					<button
						key={p.id}
						type="button"
						aria-pressed={p.id === place.id}
						onClick={() => onChange(p.id)}
						className={cn(
							TAB,
							"max-sm:flex-auto",
							others.length > 0 && "px-2.5",
							p.id === place.id && CHOSEN,
						)}
					>
						{/* With a menu next to them, there is only room for the names */}
						{others.length ? null : (
							<span className="max-sm:hidden">
								<PlaceIcon place={p} size={17} />
							</span>
						)}
						<bdi className="truncate">{placeName(p)}</bdi>
					</button>
				))}
				{others.length ? (
					<DropdownMenu>
						<DropdownMenuTrigger
							aria-label={
								other
									? intl.formatMessage({ id: "ui.place.other" }, { name: placeName(other) })
									: intl.formatMessage({ id: "ui.place.more" }, { count: others.length })
							}
							className={cn(
								TAB,
								"gap-1 ps-2.5 pe-2 data-[state=open]:text-text",
								other
									? cn(CHOSEN, "data-[state=open]:text-on-solid max-sm:flex-auto")
									: "shrink-0 max-sm:px-2.5",
							)}
						>
							<bdi className="truncate">{other ? placeName(other) : `+${others.length}`}</bdi>
							<IconChevronDown size={15} aria-hidden="true" className="shrink-0" />
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end">
							<DropdownMenuRadioGroup value={place.id} onValueChange={onChange}>
								{others.map((p) => (
									<DropdownMenuRadioItem key={p.id} value={p.id}>
										<PlaceIcon place={p} size={18} />
										<bdi className="wrap-anywhere min-w-0">{placeName(p)}</bdi>
									</DropdownMenuRadioItem>
								))}
							</DropdownMenuRadioGroup>
						</DropdownMenuContent>
					</DropdownMenu>
				) : null}
			</div>
		</div>
	);
}
