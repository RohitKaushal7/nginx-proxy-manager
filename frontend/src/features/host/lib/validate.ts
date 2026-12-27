import type { ProxyLocation } from "src/api/backend";
import type { HostDraft } from "./draft";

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

const isDomain = (domain: string) =>
	domain.length >= 3 && DOMAIN.test(domain) && !/\*.*\*/.test(domain) && !/^\*\.[^.]+$/.test(domain);

const isPort = (port: number | "") => Number.isInteger(port) && Number(port) >= 1 && Number(port) <= 65535;

const required: Problem = { id: "error.required" };

const checkDestination = (host: string, port: number | "", prefix: string, problems: Problems) => {
	if (!host.trim()) {
		problems[`${prefix}forwardHost`] = required;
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

/** Everything the server would refuse, in the order of the page */
export const validate = (draft: HostDraft): Problems => {
	const { domainNames, certificateId, meta, locations } = draft;
	const problems: Problems = {};

	const invalid = domainNames.find((domain) => !isDomain(domain));
	if (!domainNames.length) {
		problems.domainNames = { id: "ui.problem.domains" };
	} else if (invalid) {
		problems.domainNames = { id: "ui.problem.domain", data: { domain: invalid } };
	}

	if (certificateId === "new") {
		if (meta.dnsChallenge) {
			if (!meta.dnsProvider) {
				problems["meta.dnsProvider"] = required;
			} else if (!meta.dnsProviderCredentials?.trim()) {
				problems["meta.dnsProviderCredentials"] = required;
			}
		} else if (domainNames.some((domain) => domain.startsWith("*"))) {
			problems.certificateId = { id: "ui.problem.wildcard" };
		}
	}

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
