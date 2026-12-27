import type { ProxyLocation } from "src/api/backend";
import { conflictsWithLoginPage } from "src/features/hosts/lib/loginPage";
import type { HostDraft, SiteDraft } from "./draft";

export interface Problem {
	id: string;
	data?: Record<string, string | number>;
}

/** Problems by field, such as "forwardHost" or "locations.0.path" */
export type Problems = Record<string, Problem>;

// The rules of backend/schema/common.json and backend/schema/components/proxy-host-object.json
const DOMAIN = /^[^&| @!#%^();:/\\}{=+?<>,~`'"\s\p{Cc}]+$/u;
const FORWARD_HOST = /^[^\s\p{Cc};{}"'#\\$/]+(?:\/[^\s\p{Cc};{}"'#\\]*)?$/u;
const PATH =
	/^(?!(?:=|~\*?|\^~)$)(?:(?:=|~\*?|\^~) +)?(?:"(?:[^"\\\p{Cc}]|\\[^\p{Cc}])+"|(?:[^\s\p{Cc};{}"'#\\]|\\[^\s\p{Cc}])+)$/u;

export const isDomain = (domain: string) =>
	domain.length >= 3 && DOMAIN.test(domain) && !/\*.*\*/.test(domain) && !/^\*\.[^.]+$/.test(domain);

export const isPort = (port: number | "") => Number.isInteger(port) && Number(port) >= 1 && Number(port) <= 65535;

export const required: Problem = { id: "error.required" };

const checkDestination = (host: string, port: number | "", prefix: string, problems: Problems) => {
	if (!host.trim()) {
		problems[`${prefix}forwardHost`] = required;
	} else if (/^[^:/]+:\d+$/.test(host)) {
		problems[`${prefix}forwardHost`] = { id: "ui.problem.host-port" };
	} else if (!FORWARD_HOST.test(host) || host.length > 255) {
		problems[`${prefix}forwardHost`] = { id: "ui.problem.host" };
	}
	if (!isPort(port)) {
		problems[`${prefix}forwardPort`] = { id: "ui.problem.port" };
	}
};

/** A path that was added but never filled in */
export const isBlank = ({ path, forwardHost, advancedConfig }: ProxyLocation): boolean =>
	![path, forwardHost, advancedConfig].some((value) => value?.trim());

/** Problems with the settings for a new certificate */
export const checkRequest = (meta: SiteDraft["meta"]): Problems => {
	if (!meta.dnsProvider) {
		return { "meta.dnsProvider": required };
	}
	return meta.dnsProviderCredentials?.trim() ? {} : { "meta.dnsProviderCredentials": required };
};

/** Problems with the addresses and the certificate, which every website has */
export const validateSite = ({ domainNames, certificateId, meta }: SiteDraft): Problems => {
	const problems: Problems = {};

	const invalid = domainNames.find((domain) => !isDomain(domain));
	if (!domainNames.length) {
		problems.domainNames = { id: "ui.problem.domains" };
	} else if (invalid) {
		problems.domainNames = { id: "ui.problem.domain", data: { domain: invalid } };
	}

	if (certificateId === "new") {
		if (meta.dnsChallenge) {
			Object.assign(problems, checkRequest(meta));
		} else if (domainNames.some((domain) => domain.startsWith("*"))) {
			problems.certificateId = { id: "ui.problem.wildcard" };
		}
	}

	return problems;
};

/** Everything the server would refuse, in the order of the page */
export const validate = (draft: HostDraft): Problems => {
	const { locations } = draft;
	const problems = validateSite(draft);
	const paths = new Set<string>();
	locations.forEach((location, index) => {
		const path = location.path.trim();
		if (isBlank(location)) {
			return;
		}
		if (!path) {
			problems[`locations.${index}.path`] = required;
		} else if (!PATH.test(path)) {
			problems[`locations.${index}.path`] = { id: "ui.problem.path" };
		} else if (paths.has(path)) {
			problems[`locations.${index}.path`] = { id: "ui.problem.path-twice" };
		}
		paths.add(path);
		checkDestination(location.forwardHost, location.forwardPort || "", `locations.${index}.`, problems);
	});

	if (draft.accessListId === null) {
		problems.accessListId = { id: "ui.problem.access" };
	}
	if (draft.loginPage && conflictsWithLoginPage(draft.advancedConfig)) {
		problems.loginPage = { id: "ui.problem.login-page" };
	}
	checkDestination(draft.forwardHost, draft.forwardPort, "", problems);
	return problems;
};

/** Domains from anything people paste: addresses, lists, several lines */
export const readDomains = (text: string): string[] =>
	text
		.split(/[\s,]+/)
		.map((part) =>
			part
				.replace(/^[a-z]+:\/\//i, "")
				.replace(/[/?#].*$/, "")
				.replace(/:\d+$/, "")
				.toLowerCase(),
		)
		.filter(Boolean);
