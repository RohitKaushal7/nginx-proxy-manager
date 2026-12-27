import { formatDayName } from "./lib/days";

export function DayName({ day }: { day: Date }) {
	return <h2 className="mb-2 px-0.5 font-semibold text-lg tracking-[-0.015em]">{formatDayName(day)}</h2>;
}
