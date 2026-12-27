import type { Setting } from "src/api/backend";

export type SiteKind = "congratulations" | "404" | "444" | "redirect" | "html";
export const SITE_KINDS: SiteKind[] = ["congratulations", "404", "444", "redirect", "html"];

export interface SiteDraft {
	kind: SiteKind;
	address: string;
	/** Adds what comes after the domain to the address visitors are sent to */
	keepPath: boolean;
	html: string;
}

const PATH = "$request_uri";

export const toSiteDraft = ({ value, meta }: Setting): SiteDraft => {
	const redirect = String(meta?.redirect ?? "");
	const keepPath = redirect.endsWith(PATH);
	return {
		kind: SITE_KINDS.includes(value as SiteKind) ? (value as SiteKind) : "congratulations",
		address: keepPath ? redirect.slice(0, -PATH.length) : redirect,
		// Most redirects are for a site that moved
		keepPath: keepPath || !redirect,
		html: String(meta?.html ?? ""),
	};
};

export const tidySite = (draft: SiteDraft): SiteDraft => {
	const typed = draft.address.trim();
	// "nas.local:5000" has no protocol, "mailto:me" does
	const bare = !/^[a-z][a-z\d+.-]*:(?!\d+(?:[/?#]|$))/i.test(typed);
	const address = typed && bare ? `https://${typed}` : typed;
	// The path of the visit starts with a slash itself
	return { ...draft, address: draft.keepPath ? address.replace(/\/+$/, "") : address };
};

// Known to nginx everywhere. It refuses its whole config over any other one.
const VARIABLES = new Set(["request_uri", "uri", "host", "http_host", "scheme", "args", "is_args", "query_string"]);

export type SiteProblem = "address" | "address.missing" | "address.variable" | "address.long" | "html";

/**
 * NPM puts the address into the config of nginx as it is, and doesn't get over it when nginx refuses that. So this only
 * lets through what is sure to work.
 */
export const checkSite = ({ kind, address, keepPath, html }: SiteDraft): SiteProblem | null => {
	if (kind === "html") {
		return html.trim() ? null : "html";
	}
	if (kind !== "redirect") {
		return null;
	}
	if (!address) {
		return "address.missing";
	}
	const names = [...address.matchAll(/\$(\w*)/g)].map(([, name]) => name);
	if (names.some((name) => !VARIABLES.has(name))) {
		return "address.variable";
	}
	const plain = address.replace(/\$\w+/g, "x");
	if (!/^https?:\/\/[^\s\p{C};{}"'`\\<>^|]+$/iu.test(plain) || !URL.canParse(plain)) {
		return "address";
	}
	// nginx takes about 4000 bytes, and letters outside of English can be 4 bytes each
	if (new TextEncoder().encode(address + (keepPath ? PATH : "")).length > 2000) {
		return "address.long";
	}
	return null;
};

export const toSetting = ({ kind, address, keepPath, html }: SiteDraft): Setting => ({
	id: "default-site",
	value: kind,
	// Keeps what was filled in for the others too
	meta: { redirect: address ? `${address}${keepPath ? PATH : ""}` : "", html },
});
