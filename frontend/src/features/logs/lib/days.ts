import { getLocale } from "src/locale";

const dayOf = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** Puts what is already in order under the day it happened. What has no time stays with what is before it. */
export const byDay = <T>(items: T[], timeOf: (item: T) => Date | null): { day: Date | null; items: T[] }[] => {
	const days: { day: Date | null; items: T[] }[] = [];
	for (const item of items) {
		const time = timeOf(item);
		const last = days[days.length - 1] as (typeof days)[number] | undefined;
		if (last && (!time || (last.day && dayOf(last.day) === dayOf(time)))) {
			last.items.push(item);
		} else {
			days.push({ day: time, items: [item] });
		}
	}
	return days;
};

/** "Today", "Yesterday", or the date */
export const formatDayName = (day: Date, now = new Date()): string => {
	const ago = Math.round((dayOf(now) - dayOf(day)) / 86_400_000);
	const locale = getLocale();
	if (ago === 0 || ago === 1) {
		const name = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-ago, "day");
		return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
	}
	return new Intl.DateTimeFormat(locale, {
		weekday: "long",
		day: "numeric",
		month: "long",
		...(day.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
	}).format(day);
};

export const formatClock = (date: Date, seconds = true): string =>
	new Intl.DateTimeFormat(getLocale(), { timeStyle: seconds ? "medium" : "short" }).format(date);

export const formatMoment = (date: Date): string =>
	new Intl.DateTimeFormat(getLocale(), { dateStyle: "long", timeStyle: "medium" }).format(date);
