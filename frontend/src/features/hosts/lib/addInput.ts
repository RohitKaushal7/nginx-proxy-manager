export interface NewHost {
	domain: string;
	scheme: "http" | "https";
	host: string;
	port: number;
}

const ADD = /^(\S+\.\S+)\s+(?:to\s+)?(?:(https?):\/\/)?([\w.-]+|\[[\da-f:.]+\]):(\d{1,5})\/?$/i;
const DOMAIN = /^(?:\*\.)?(?:[\p{L}\p{N}_](?:[\p{L}\p{N}_-]*[\p{L}\p{N}_])?\.)+[\p{L}\p{N}-]+$/u;

/** Reads "photos.example.com immich:2283" as a new proxy host. Anything else is a search. */
export const parseAdd = (text: string): NewHost | null => {
	const match = text.trim().match(ADD);
	if (!match) {
		return null;
	}
	const [, domain, scheme, host, portText] = match;
	const port = Number(portText);
	if (!DOMAIN.test(domain) || port < 1 || port > 65535) {
		return null;
	}
	return {
		domain: domain.toLowerCase(),
		scheme: scheme?.toLowerCase() === "https" ? "https" : "http",
		host,
		port,
	};
};
