import type { AccessList, ProxyHost, ProxyLocation } from "src/api/backend";
import { conflictsWithLoginPage, readLoginPage, writeLoginPage } from "src/features/hosts/lib/loginPage";
import { isBlank, readDomains } from "./validate";

export interface CertificateDraft {
	certificateId: number | "new";
	meta: Record<string, any>;
}

/** What every website has, whether it's passed on, redirected or a page */
export interface SiteDraft extends CertificateDraft {
	domainNames: string[];
	sslForced: boolean;
	http2Support: boolean;
	hstsEnabled: boolean;
	hstsSubdomains: boolean;
	/** Only proxy hosts can save this */
	trustForwardedProto: boolean;
	advancedConfig: string;
}

/** The part of a proxy host that can be edited. Nothing is stored until it is saved. */
export interface HostDraft extends SiteDraft {
	forwardScheme: string;
	forwardHost: string;
	forwardPort: number | "";
	/** null: not chosen yet, which can't be saved */
	accessListId: number | null;
	cachingEnabled: boolean;
	blockExploits: boolean;
	allowWebsocketUpgrade: boolean;
	locations: ProxyLocation[];
	/** Asks for logins with a page instead of the popup of the browser */
	loginPage: boolean;
	/** The access list the stored page was written for */
	loginList: number;
}

const withLoginPage = (stored: string) => {
	const { config, loginPage, loginList } = readLoginPage(stored);
	return { advancedConfig: config, loginPage, loginList };
};

type Lists = Map<number, AccessList>;

/** Every access list of a host that asks for logins, the one of the site first */
export const loginListsOf = (
	{ accessListId, locations }: Pick<HostDraft, "accessListId" | "locations">,
	lists: Lists,
): number[] => {
	const root = locations.find(({ path }) => path.trim() === "/")?.accessListId;
	const all = new Set([root || accessListId, ...locations.map((path) => path.accessListId)]);
	return [...all].filter((id): id is number => !!id && !!lists.get(id)?.items?.length);
};

/** Whether the host can't have a login page because of its own nginx config */
export const hasLoginConflict = ({ advancedConfig, locations }: HostDraft): boolean =>
	conflictsWithLoginPage(
		advancedConfig,
		locations.map((path) => path.advancedConfig),
	);

export const toDraft = (host: ProxyHost): HostDraft => ({
	domainNames: host.domainNames ?? [],
	forwardScheme: host.forwardScheme || "http",
	forwardHost: host.forwardHost ?? "",
	forwardPort: host.forwardPort || "",
	accessListId: host.accessListId || 0,
	cachingEnabled: !!host.cachingEnabled,
	blockExploits: !!host.blockExploits,
	allowWebsocketUpgrade: !!host.allowWebsocketUpgrade,
	locations: host.locations ?? [],
	certificateId: host.certificateId || 0,
	sslForced: !!host.sslForced,
	http2Support: !!host.http2Support,
	hstsEnabled: !!host.hstsEnabled,
	hstsSubdomains: !!host.hstsSubdomains,
	trustForwardedProto: !!host.trustForwardedProto,
	meta: host.meta ?? {},
	...withLoginPage(host.advancedConfig ?? ""),
});

export const tidyDomains = (draft: SiteDraft, saved?: SiteDraft): string[] => [
	...new Set(
		draft.domainNames.flatMap((domain) => (saved?.domainNames.includes(domain) ? domain : readDomains(domain))),
	),
];

/** The draft without stray spaces, with every path still at its place. What came from the server is left alone. */
export const tidy = (draft: HostDraft, saved?: HostDraft): HostDraft => ({
	...draft,
	domainNames: tidyDomains(draft, saved),
	forwardHost: draft.forwardHost.trim(),
	locations: draft.locations.map((location) =>
		saved?.locations.includes(location)
			? location
			: { ...location, path: location.path.trim(), forwardHost: location.forwardHost.trim() },
	),
});

/** Also without the paths that were added but never filled in */
export const normalize = (draft: HostDraft, saved?: HostDraft): HostDraft => {
	const tidied = tidy(draft, saved);
	return { ...tidied, locations: tidied.locations.filter((location) => !isBlank(location)) };
};

/**
 * What the server is sent. Only admins may send nginx config. The config of a custom path is always sent
 * back as it was, because the server refuses changes to it and would otherwise think it was removed.
 */
export const toPayload = (draft: HostDraft, isAdmin: boolean, lists: Lists = new Map()): Record<string, any> => {
	const { advancedConfig, loginPage, loginList, ...rest } = draft;
	// A list this user can't see stays the one it was written for
	const used = [draft.accessListId, ...draft.locations.map((path) => path.accessListId)];
	const known = used.every((id) => !id || lists.has(id));
	const [list = known ? 0 : loginList] = loginPage ? loginListsOf(draft, lists) : [0];
	const config = writeLoginPage(advancedConfig, list);
	return {
		...rest,
		...(isAdmin ? { advancedConfig: config } : {}),
		locations: draft.locations.filter((location) => location.path?.trim()),
	};
};

export const isEqual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Only the changes that differ from what is saved, so everything else keeps following the server */
export const onlyChanges = <D extends object>(edits: Partial<D>, saved: D): Partial<D> =>
	Object.fromEntries(
		Object.entries(edits).filter(([key, value]) => !isEqual(value, saved[key as keyof D])),
	) as Partial<D>;

const TLS_FIELDS = [
	"certificateId",
	"sslForced",
	"http2Support",
	"hstsEnabled",
	"hstsSubdomains",
	"trustForwardedProto",
	"meta",
] as const;

/** The certificate and everything that depends on it */
export const tlsOf = <D extends CertificateDraft>(draft: D): Partial<D> =>
	Object.fromEntries(
		Object.entries(draft).filter(([key]) => (TLS_FIELDS as readonly string[]).includes(key)),
	) as Partial<D>;

/** Whether anyone along the way can read a visit: nginx also answers plain HTTP unless it's told to redirect */
export const isExposed = (draft: SiteDraft): boolean => !draft.certificateId || !draft.sslForced;

export const isSame = <D extends object>(a: D, b: D): boolean => isEqual(a, b);

const REQUEST_FIELDS = ["dnsChallenge", "dnsProvider", "dnsProviderCredentials", "propagationSeconds", "keyType"];

export const withoutRequest = (meta: CertificateDraft["meta"]): CertificateDraft["meta"] =>
	Object.fromEntries(Object.entries(meta).filter(([key]) => !REQUEST_FIELDS.includes(key)));

/** Changes the certificate, and with it what only works over HTTPS */
export const withCertificate = <D extends SiteDraft>(draft: D, certificateId: number | "new"): D => {
	const meta = certificateId === "new" ? draft.meta : withoutRequest(draft.meta);
	const next = { ...draft, certificateId, meta };
	if (!certificateId) {
		return {
			...next,
			sslForced: false,
			http2Support: false,
			hstsEnabled: false,
			hstsSubdomains: false,
			trustForwardedProto: false,
		};
	}
	return draft.certificateId ? next : { ...next, sslForced: true, http2Support: true };
};
