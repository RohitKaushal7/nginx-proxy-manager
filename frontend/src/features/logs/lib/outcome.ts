/** What came of a visit, or how bad a message is */
export type Outcome = "answered" | "login" | "denied" | "missing" | "refused" | "broken" | "error" | "warning" | "info";

/** In the order they are offered as filters */
export const OUTCOMES: Outcome[] = [
	"answered",
	"login",
	"denied",
	"missing",
	"refused",
	"broken",
	"error",
	"warning",
	"info",
];

/** Colours mean the same as on the map: yellow asks for a login, blue is limited by address, red is broken */
export const TONES: Partial<Record<Outcome, string>> = { login: "pw", denied: "ip", broken: "bad", error: "bad" };

export const outcomeOfStatus = (status: number): Outcome => {
	if (status >= 500) {
		return "broken";
	}
	if (status < 400) {
		return "answered";
	}
	return (
		({ 401: "login", 403: "denied", 404: "missing", 410: "missing" } as Record<number, Outcome>)[status] ??
		"refused"
	);
};
