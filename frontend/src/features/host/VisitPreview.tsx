import {
	IconAlertTriangle,
	IconArrowForwardUp,
	IconArrowsSplit2,
	IconCode,
	IconFile,
	IconFileText,
	IconFileUnknown,
	IconFolder,
	IconHandClick,
	IconPlugConnected,
	IconPower,
} from "@tabler/icons-react";
import { type RefObject, useEffect, useRef } from "react";
import { GATES } from "src/features/hosts/describe";
import type { Place } from "src/features/hosts/lib/reach";
import { PlaceSwitch } from "src/features/hosts/PlaceSwitch";
import { cn } from "src/lib/utils";
import { T } from "src/locale";
import type { Journey } from "./lib/journey";

const ICONS: Record<Journey["verdict"], typeof IconPower> = {
	open: GATES.open.icon,
	login: GATES.login.icon,
	closed: GATES.closed.icon,
	some: GATES.some.icon,
	unknown: GATES.unknown.icon,
	path: IconArrowsSplit2,
	custom: IconCode,
	off: IconPower,
	broken: IconAlertTriangle,
	choose: IconHandClick,
	redirected: IconArrowForwardUp,
	listed: IconFileText,
	missing: IconFileUnknown,
	page: IconFile,
	files: IconFolder,
	connected: IconPlugConnected,
	override: IconCode,
};

const NEUTRAL: Journey["verdict"][] = ["closed", "unknown", "off", "choose"];

interface Props {
	verdict: Journey["verdict"];
	places: Place[];
	place: Place;
	onPlace: (id: string) => void;
}

/** What a visitor from somewhere gets, in one sentence */
export function VisitPreview({ verdict, places, place, onPlace }: Props) {
	const Icon = ICONS[verdict];
	return (
		<div className="grid gap-3">
			{places.length > 1 ? (
				<PlaceSwitch places={places} place={place} label="ui.visit.label" onChange={onPlace} />
			) : null}
			<p
				role="status"
				className={cn(
					"flex items-start gap-2.5 font-semibold text-[19px] leading-tight tracking-[-0.015em]",
					NEUTRAL.includes(verdict) ? "text-text" : "text-(--tone)",
					verdict === "broken" && "text-bad",
				)}
			>
				<Icon size={22} stroke={2.2} aria-hidden="true" className="shrink-0" />
				<T id={`ui.visit.${verdict}`} />
			</p>
		</div>
	);
}

interface RunProps {
	path: RefObject<HTMLElement | null>;
	trigger: string;
}

/** One dot follows the path to where the visit ends. Runs again whenever `trigger` changes. */
export function VisitRun({ path, trigger }: RunProps) {
	const dot = useRef<HTMLSpanElement>(null);

	// biome-ignore lint/correctness/useExhaustiveDependencies: the trigger says when, the page says where
	useEffect(() => {
		const root = path.current;
		if (!root || !dot.current?.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			return;
		}
		const stops = [...root.querySelectorAll<HTMLElement>("[data-dot]")];
		const end = stops.findIndex((stop) => stop.dataset.dot === "stops");
		const top = root.getBoundingClientRect().top;
		const target = stops[end < 0 ? stops.length - 1 : end];
		if (!target || end === 0) {
			return;
		}
		const at = (y: number) => `translateY(${y}px)`;
		const distance = target.getBoundingClientRect().top - top;
		const run = dot.current.animate(
			[
				{ transform: at(0), opacity: 1, offset: 0 },
				{ transform: at(distance), opacity: 1, offset: 0.88 },
				{ transform: at(distance), opacity: 0, offset: 1 },
			],
			{ duration: Math.min(900 + distance / 2, 1800), easing: "ease-in-out" },
		);
		// Cancelling rejects this promise
		run.finished?.catch(() => {});
		return () => run.cancel();
	}, [trigger]);

	return (
		<span
			ref={dot}
			aria-hidden="true"
			className="pointer-events-none absolute start-3 top-3 z-2 size-3.5 rounded-full bg-text opacity-0 ring-5 ring-text/25"
		/>
	);
}
