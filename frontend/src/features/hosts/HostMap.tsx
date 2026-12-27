import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import type { AccessList } from "src/api/backend";
import { cn } from "src/lib/utils";
import { groupReach, HostGroupCard } from "./HostGroupCard";
import type { HostGroup } from "./lib/groups";
import { linePath, lineWidth } from "./lib/lines";
import type { Place } from "./lib/reach";
import { PlaceIcon } from "./PlaceIcon";

interface Props {
	groups: HostGroup[];
	lists: Map<number, AccessList>;
	place: Place;
	places: Place[];
	/** Goes up each time the visitor moves somewhere else, to send a pulse along the lines */
	moves: number;
	empty?: ReactNode;
}

interface Line {
	id: string;
	d: string;
	length: number;
	width: number;
}

/** The visitor on one side, a gate per access list on the other, and a line to each */
export function HostMap({ groups, lists, place, places, moves, empty }: Props) {
	const mapRef = useRef<HTMLDivElement>(null);
	const orbRef = useRef<HTMLDivElement>(null);
	const [lines, setLines] = useState<Line[]>([]);
	const ids = groups.map((group) => group.id).join();

	// biome-ignore lint/correctness/useExhaustiveDependencies: other groups mean other gates to measure
	useLayoutEffect(() => {
		const map = mapRef.current;
		if (!map) {
			return;
		}
		const measure = () => {
			const box = map.getBoundingClientRect();
			const orb = orbRef.current?.getBoundingClientRect();
			if (!orb) {
				return;
			}
			const rtl = getComputedStyle(map).direction === "rtl";
			const gates = [...map.querySelectorAll<HTMLElement>("[data-gate]")];
			setLines(
				gates.map((gate, index) => {
					const { left, right, top, height } = gate.getBoundingClientRect();
					return {
						id: gate.dataset.gate ?? "",
						width: lineWidth(orb.width / 2, gates.length),
						...linePath({
							orb: {
								x: orb.left - box.left + orb.width / 2,
								y: orb.top - box.top + orb.height / 2,
								r: orb.width / 2,
							},
							gate: { x: (rtl ? right : left) - box.left, y: top - box.top + height / 2 },
							index,
							total: gates.length,
							rtl,
						}),
					};
				}),
			);
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(map);
		return () => observer.disconnect();
	}, [ids]);

	return (
		<div ref={mapRef} className="relative grid gap-3 ps-15 sm:ps-28 lg:ps-32">
			<svg className="pointer-events-none absolute inset-0 size-full" fill="none" aria-hidden="true">
				{lines.map(({ id, d, length, width }, index) => {
					const group = groups.find((g) => g.id === id);
					if (!group) {
						return null;
					}
					const closed = groupReach(group, place) === "closed";
					return (
						<g key={id} strokeWidth={width} strokeLinecap="round">
							<path
								d={d}
								className="transition-[stroke] duration-300"
								style={{ stroke: closed ? "var(--line)" : `var(--${group.tone})` }}
								strokeDasharray={closed ? "1 8" : undefined}
								strokeDashoffset={index * 4}
							/>
							{moves && !closed ? (
								<path
									key={moves}
									d={d}
									strokeWidth={width + 2}
									className="map-pulse"
									style={
										{ stroke: `var(--${group.tone})`, "--length": length } as React.CSSProperties
									}
								/>
							) : null}
						</g>
					);
				})}
			</svg>
			<div
				ref={orbRef}
				className={cn(
					"absolute start-0 top-0 grid size-10.5 place-items-center rounded-full bg-solid text-on-solid ring-6 ring-solid/12",
					"mt-2 sm:start-3 sm:mt-0 sm:size-14.5",
				)}
			>
				<PlaceIcon place={place} size={26} />
			</div>
			{groups.map((group) => (
				<HostGroupCard key={group.id} group={group} lists={lists} place={place} places={places} empty={empty} />
			))}
		</div>
	);
}
