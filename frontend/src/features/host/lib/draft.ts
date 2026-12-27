import type { ProxyHost, ProxyLocation } from "src/api/backend";
import { isBlank, readDomains } from "./validate";

/** The part of a proxy host that can be edited. Nothing is stored until it is saved. */
export interface HostDraft {
	domainNames: string[];
	forwardScheme: string;
	forwardHost: string;
	forwardPort: number | "";
	/** null: not chosen yet, which can't be saved */
	accessListId: number | null;
	cachingEnabled: boolean;
	blockExploits: boolean;
	allowWebsocketUpgrade: boolean;
	locations: ProxyLocation[];
	certificateId: number | "new";
	sslForced: boolean;
	http2Support: boolean;
	hstsEnabled: boolean;
	hstsSubdomains: boolean;
	trustForwardedProto: boolean;
	advancedConfig: string;
	meta: Record<string, any>;
}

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
	advancedConfig: host.advancedConfig ?? "",
	meta: host.meta ?? {},
});

/** The draft without stray spaces, with every path still at its place. What came from the server is left alone. */
export const tidy = (draft: HostDraft, saved?: HostDraft): HostDraft => ({
	...draft,
	domainNames: [
		...new Set(
			draft.domainNames.flatMap((domain) => (saved?.domainNames.includes(domain) ? domain : readDomains(domain))),
		),
	],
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
export const toPayload = (draft: HostDraft, isAdmin: boolean): Record<string, any> => {
	const { advancedConfig, ...rest } = draft;
	return {
		...rest,
		...(isAdmin ? { advancedConfig } : {}),
		locations: draft.locations.filter((location) => location.path?.trim()),
	};
};

const isEqual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Only the changes that differ from what is saved, so everything else keeps following the server */
export const onlyChanges = (edits: Partial<HostDraft>, saved: HostDraft): Partial<HostDraft> =>
	Object.fromEntries(Object.entries(edits).filter(([key, value]) => !isEqual(value, saved[key as keyof HostDraft])));

/** The certificate and everything that depends on it */
export const tlsOf = (draft: HostDraft) => {
	const { certificateId, sslForced, http2Support, hstsEnabled, hstsSubdomains, trustForwardedProto, meta } = draft;
	return { certificateId, sslForced, http2Support, hstsEnabled, hstsSubdomains, trustForwardedProto, meta };
};

/** Whether anyone along the way can read a visit: nginx also answers plain HTTP unless it's told to redirect */
export const isExposed = (draft: HostDraft): boolean => !draft.certificateId || !draft.sslForced;

export const isSame = (a: HostDraft, b: HostDraft): boolean => isEqual(a, b);

const REQUEST_FIELDS = ["dnsChallenge", "dnsProvider", "dnsProviderCredentials", "propagationSeconds", "keyType"];

/** Changes the certificate, and with it what only works over HTTPS */
export const withCertificate = (draft: HostDraft, certificateId: number | "new"): HostDraft => {
	const meta =
		certificateId === "new"
			? draft.meta
			: Object.fromEntries(Object.entries(draft.meta).filter(([key]) => !REQUEST_FIELDS.includes(key)));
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
