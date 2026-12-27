// Names people give an app that differ from its icon's name
const ALIASES: Record<string, string> = {
	adguard: "adguard-home",
	ha: "home-assistant",
	homeassistant: "home-assistant",
	paperless: "paperless-ngx",
};

/** Picked by hand: the name of an icon, or its first letter. Nothing picked means that it is found by name. */
export type ChosenIcon = string | undefined;

/** Shows the first letter of the name, also when there is an icon for it */
export const LETTER = "";

/** Where NPM keeps it: along with what else it notes about a host */
export const chosenIcon = (host: { meta?: Record<string, any> } | null): ChosenIcon =>
	typeof host?.meta?.icon === "string" ? host.meta.icon : undefined;

export const withIcon = (meta: Record<string, any> | undefined, icon: ChosenIcon): Record<string, any> => {
	const { icon: _, ...others } = meta ?? {};
	return icon === undefined ? others : { ...others, icon };
};

const candidates = (name: string): string[] => {
	const base = name.toLowerCase();
	return (
		[base, base.replace(/-(?:server|web|app|\d+)$/, "")]
			.flatMap((n) => [n, ALIASES[n]])
			// One letter says nothing about an app, although some are called that
			.filter((n) => n?.length > 1)
	);
};

/** The icon for an app, by where it runs and then by its domain */
export const findIcon = (names: Set<string>, forwardHost: string, domain: string): string | null =>
	[forwardHost, domain.split(".")[0]].flatMap(candidates).find((name) => names.has(name)) ?? null;

const MAX_SHOWN = 60;

/** Names that begin with it come first, then those with a word that does */
export const searchIcons = (names: Set<string>, query: string): string[] => {
	const text = query.trim().toLowerCase().replace(/\s+/g, "-");
	const rank = (name: string) => {
		if (name === text) {
			return 0;
		}
		return name.startsWith(text) ? 1 : name.includes(`-${text}`) ? 2 : 3;
	};
	return [...names]
		.filter((name) => name.includes(text))
		.sort((a, b) => rank(a) - rank(b) || a.length - b.length || a.localeCompare(b, "en"))
		.slice(0, MAX_SHOWN);
};

// What people often run at home
const POPULAR =
	"jellyfin plex immich nextcloud home-assistant vaultwarden paperless-ngx portainer grafana uptime-kuma gitea sonarr radarr adguard-home pi-hole proxmox syncthing audiobookshelf navidrome homepage n8n memos qbittorrent wordpress".split(
		" ",
	);

/** Before anything is typed: names like that of the host, then what is used a lot */
export const suggestIcons = (names: Set<string>, forwardHost: string, domain: string): string[] => {
	const words = `${/^[\d.]+$/.test(forwardHost) ? "" : forwardHost} ${domain.split(".")[0]}`
		.toLowerCase()
		.split(/[^a-z0-9]+/)
		.filter((word) => word.length > 2);
	const similar = words.flatMap((word) =>
		searchIcons(names, word)
			.filter((name) => name.startsWith(word))
			.slice(0, 6),
	);
	return [...new Set([...similar, ...POPULAR.filter((name) => names.has(name))])].slice(0, 24);
};
