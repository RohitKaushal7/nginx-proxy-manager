import type { Certificate, DeadHost, ProxyHost, RedirectionHost, Stream } from "src/api/backend";
import { type ChosenIcon, chosenIcon } from "src/features/hosts/lib/appIcon";
import type { HostType } from "src/features/hosts/lib/groups";
import { getLocale, parseDate } from "src/locale";
import { type CertificateInfo, readCertificate } from "./pem";

const DAY = 24 * 60 * 60 * 1000;

/** NPM looks every hour for Let's Encrypt certificates that have less than this left, and renews them */
export const RENEWS_BEFORE = 30;
/** How far ahead the page looks */
export const HORIZON = 90;

const read = new Map<string, CertificateInfo | null>();

/** What the certificate itself says. Only own ones come with their text. */
export const infoOf = ({ meta }: Certificate): CertificateInfo | null => {
	const text = meta?.certificate;
	if (typeof text !== "string") {
		return null;
	}
	if (!read.has(text)) {
		read.set(text, readCertificate(text));
	}
	return read.get(text) ?? null;
};

/** The domains a certificate is valid for. NPM only keeps the first one of your own certificates. */
export const namesOf = (certificate: Certificate): string[] => {
	const names = infoOf(certificate)?.names;
	return names?.length ? names : (certificate.domainNames ?? []);
};

/** A host that uses the certificate */
export interface CertificateHost {
	type: HostType;
	id: number;
	/** Its first domain, or the port of a stream */
	name: string;
	forwardHost?: string;
	icon?: ChosenIcon;
}

/**
 * fine: nothing to do
 * pending: Let's Encrypt is still checking the domains
 * soon: an own certificate that has to be replaced shortly
 * overdue: NPM should have renewed it by now, so something is in the way
 * expired: browsers warn visitors
 * empty: its files were never stored
 */
export type CertificateState = "fine" | "pending" | "soon" | "overdue" | "expired" | "empty";

export interface CertificateItem {
	id: number;
	name: string;
	names: string[];
	/** How it is renewed: by a visit, by a DNS record, or not at all */
	kind: "http" | "dns" | "own";
	dnsProvider?: string;
	keyType?: string;
	expires: Date | null;
	/** When NPM starts trying */
	renews: Date | null;
	/** Days left, negative once it has expired */
	days: number;
	state: CertificateState;
	hosts: CertificateHost[];
	createdOn: string;
	owner?: Certificate["owner"];
	search: string;
}

const hostsOf = (certificate: Certificate & { streams?: Stream[] }): CertificateHost[] => {
	const site =
		(type: HostType) =>
		(host: ProxyHost | RedirectionHost | DeadHost): CertificateHost => ({
			type,
			id: host.id,
			name: host.domainNames?.[0] ?? `#${host.id}`,
			forwardHost: "forwardHost" in host ? host.forwardHost : undefined,
			icon: chosenIcon(host),
		});
	return [
		...(certificate.proxyHosts ?? []).map(site("proxy")),
		...(certificate.redirectionHosts ?? []).map(site("redirection")),
		...(certificate.deadHosts ?? []).map(site("dead")),
		...(certificate.streams ?? []).map(
			(host): CertificateHost => ({
				type: "stream",
				id: host.id,
				name: String(host.incomingPort),
				forwardHost: host.forwardingHost,
			}),
		),
	];
};

/**
 * NPM stores a certificate before it asks Let's Encrypt for it, and says until then that it expires the moment
 * it was added. If the request fails NPM removes it again, so an old one was cut off, by a restart for example.
 */
const isUnfinished = ({ createdOn, expiresOn }: Certificate): boolean => {
	const [created, expires] = [createdOn, expiresOn].map((date) => (date ? parseDate(date)?.getTime() : undefined));
	return created !== undefined && expires !== undefined && Math.abs(expires - created) < 60 * 1000;
};

const stateOf = (certificate: Certificate, days: number): CertificateState => {
	const own = certificate.provider !== "letsencrypt";
	if (own && !certificate.meta?.certificate) {
		return "empty";
	}
	if (!own && isUnfinished(certificate)) {
		// A day, because the server's clock can be in another time zone
		return days > -1 ? "pending" : "empty";
	}
	if (days <= 0) {
		return "expired";
	}
	if (own) {
		return days < RENEWS_BEFORE ? "soon" : "fine";
	}
	// A day to spare, since NPM only looks once an hour
	return days < RENEWS_BEFORE - 1 ? "overdue" : "fine";
};

export const toItem = (certificate: Certificate, now = Date.now()): CertificateItem => {
	const { id, provider, niceName, meta, expiresOn, createdOn, owner } = certificate;
	const own = provider !== "letsencrypt";
	const names = namesOf(certificate);
	const expires = (own ? infoOf(certificate)?.to : null) ?? (expiresOn ? parseDate(expiresOn) : null);
	const days = expires ? (expires.getTime() - now) / DAY : 0;
	const state = stateOf(certificate, days);
	const hosts = hostsOf(certificate);
	const name = (own && niceName) || names[0] || niceName || `#${id}`;
	return {
		id,
		name,
		names,
		kind: own ? "own" : meta?.dnsChallenge ? "dns" : "http",
		dnsProvider: meta?.dnsChallenge ? meta.dnsProvider : undefined,
		keyType: meta?.keyType,
		expires: state === "empty" || state === "pending" ? null : expires,
		renews:
			own || !expires || state === "pending" || state === "empty"
				? null
				: new Date(expires.getTime() - RENEWS_BEFORE * DAY),
		days,
		state,
		hosts,
		createdOn,
		owner,
		search: [name, ...names, meta?.dnsProvider ?? "", ...hosts.map((host) => host.name)].join(" ").toLowerCase(),
	};
};

export const needsFix = ({ state }: CertificateItem): boolean => ["overdue", "expired", "empty"].includes(state);

/** The ones that need attention first, then by the day they expire */
export const toItems = (certificates: Certificate[], now = Date.now()): CertificateItem[] =>
	certificates
		.map((certificate) => toItem(certificate, now))
		.sort((a, b) => Number(needsFix(b)) - Number(needsFix(a)) || a.days - b.days || a.name.localeCompare(b.name));

export const formatDay = (value: Date | string): string => {
	const date = typeof value === "string" ? parseDate(value) : value;
	return date ? new Intl.DateTimeFormat(getLocale(), { dateStyle: "medium" }).format(date) : "";
};
