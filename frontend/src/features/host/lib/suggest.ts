import { isPast } from "date-fns";
import type { Certificate, ProxyHost } from "src/api/backend";
import { namesOf } from "src/features/certificates/lib/certificates";
import { decidesAccess } from "src/features/hosts/lib/accessConfig";
import type { NewHost } from "src/features/hosts/lib/addInput";
import { mainListId } from "src/features/hosts/lib/reach";
import { parseDate } from "src/locale";
import { type HostDraft, type SiteDraft, withCertificate } from "./draft";

/** Whether a certificate is valid for a domain. A wildcard stands for exactly one level. */
export const covers = (certificate: Certificate, domain: string): boolean => {
	const name = domain.toLowerCase();
	return namesOf(certificate).some((covered) => {
		const pattern = covered.toLowerCase();
		return pattern === name || (pattern.startsWith("*.") && pattern.slice(1) === name.slice(name.indexOf(".")));
	});
};

const expiry = ({ expiresOn }: Certificate) => (expiresOn ? parseDate(expiresOn) : null);

export const isExpired = (certificate: Certificate): boolean => {
	const date = expiry(certificate);
	return date !== null && isPast(date);
};

/** The certificate that covers every domain and lasts longest */
export const findCertificate = (certificates: Certificate[], domains: string[]): Certificate | null => {
	if (!domains.length) {
		return null;
	}
	const time = (certificate: Certificate) => expiry(certificate)?.getTime() ?? 0;
	const [best] = certificates
		.filter((certificate) => !isExpired(certificate) && domains.every((domain) => covers(certificate, domain)))
		.sort((a, b) => time(b) - time(a));
	return best ?? null;
};

/** Picks the certificate that fits the domains, or a new one if this user may ask for it */
export const suggestCertificate = <D extends SiteDraft>(
	draft: D,
	domains: string[],
	certificates: Certificate[],
	canRequest: boolean,
): D => withCertificate(draft, findCertificate(certificates, domains)?.id ?? (canRequest ? "new" : 0));

/** "ts.example.com" for "photos.ts.example.com". Null when only a top-level domain would be left. */
const parentOf = (domain?: string): string | null => {
	const parent = domain?.toLowerCase().split(".").slice(1).join(".");
	return parent?.includes(".") ? parent : null;
};

/**
 * The access list most hosts under the same parent domain use, so a new host fits in with its neighbours.
 * Hosts with their own rules in their nginx config say nothing about lists: they can be closed without one.
 */
export const findAccessList = (hosts: ProxyHost[], domains: string[]): number | null => {
	const parent = parentOf(domains[0]);
	if (!parent) {
		return null;
	}
	const uses = new Map<number, number>();
	for (const host of hosts) {
		const own = [host.advancedConfig, ...(host.locations ?? []).map((path) => path.advancedConfig)];
		if (
			host.domainNames.some((domain) => parentOf(domain) === parent) &&
			!own.some((config) => decidesAccess(config ?? ""))
		) {
			const id = mainListId(host);
			uses.set(id, (uses.get(id) ?? 0) + 1);
		}
	}
	// On a tie public loses, so a host never ends up open by accident
	const [best] = [...uses].sort(([idA, a], [idB, b]) => b - a || Number(!idA) - Number(!idB));
	return best ? best[0] : null;
};

export const newSite: SiteDraft = {
	domainNames: [],
	certificateId: "new",
	sslForced: true,
	http2Support: true,
	hstsEnabled: false,
	hstsSubdomains: false,
	trustForwardedProto: false,
	advancedConfig: "",
	meta: {},
};

export const newDraft = (add: NewHost | null): HostDraft => ({
	...newSite,
	domainNames: add ? [add.domain] : [],
	forwardScheme: add?.scheme ?? "http",
	forwardHost: add?.host ?? "",
	forwardPort: add?.port ?? "",
	accessListId: null,
	cachingEnabled: false,
	blockExploits: true,
	allowWebsocketUpgrade: true,
	locations: [],
	loginPage: false,
	loginList: 0,
});
