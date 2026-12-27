// Names people give an app that differ from its icon's name
const ALIASES: Record<string, string> = {
	adguard: "adguard-home",
	ha: "home-assistant",
	homeassistant: "home-assistant",
	paperless: "paperless-ngx",
};

const candidates = (name: string): string[] => {
	const base = name.toLowerCase();
	return [base, base.replace(/-(?:server|web|app|\d+)$/, "")].flatMap((n) => [n, ALIASES[n]].filter(Boolean));
};

/** The icon for an app, by where it runs and then by its domain */
export const findIcon = (names: Set<string>, forwardHost: string, domain: string): string | null =>
	[forwardHost, domain.split(".")[0]].flatMap(candidates).find((name) => names.has(name)) ?? null;
