import type { RedirectionHost } from "src/api/backend";
import { type SiteDraft, tidyDomains } from "./draft";
import { newSite } from "./suggest";
import { type Problems, required, validateSite } from "./validate";

export interface RedirectDraft extends SiteDraft {
	/** "auto" keeps the protocol of the visit */
	forwardScheme: string;
	forwardDomainName: string;
	forwardHttpCode: number;
	preservePath: boolean;
	blockExploits: boolean;
}

/** nginx only redirects with these. NPM also offers 300, which shows the new address as text. */
export const REDIRECT_CODES = [301, 302, 303, 307, 308];

// backend/schema/components/redirection-host-object.json
const TARGET = /^(?=[^\s\p{Cc};{}"'#\\]+$)[^.*]+(?:\.[^.*]+)*\.?[^.]$/u;

export const toRedirectDraft = (host: RedirectionHost): RedirectDraft => ({
	...toSite(host),
	forwardScheme: host.forwardScheme || "auto",
	forwardDomainName: host.forwardDomainName ?? "",
	forwardHttpCode: Number(host.forwardHttpCode) || 301,
	preservePath: !!host.preservePath,
	blockExploits: !!host.blockExploits,
});

export const newRedirect = (): RedirectDraft => ({
	...newSite,
	forwardScheme: "auto",
	forwardDomainName: "",
	forwardHttpCode: 301,
	preservePath: true,
	blockExploits: true,
});

/** Takes a pasted link apart */
export const readTarget = (text: string): Partial<RedirectDraft> => {
	const [, scheme, rest] = text.trim().match(/^(?:(https?):\/\/)?(.*)$/i) ?? [];
	return {
		...(scheme ? { forwardScheme: scheme.toLowerCase() } : {}),
		// The path of the visit is added right after this
		forwardDomainName: (rest ?? "").replace(/\/+$/, ""),
	};
};

export const tidyRedirect = (draft: RedirectDraft, saved?: RedirectDraft): RedirectDraft => ({
	...draft,
	domainNames: tidyDomains(draft, saved),
	...(draft.forwardDomainName === saved?.forwardDomainName ? {} : readTarget(draft.forwardDomainName)),
});

export const validateRedirect = (draft: RedirectDraft): Problems => {
	const problems = validateSite(draft);
	const target = draft.forwardDomainName;
	if (!target) {
		problems.forwardDomainName = required;
	} else if (!TARGET.test(target) || target.length > 255) {
		problems.forwardDomainName = { id: "ui.problem.target" };
	}
	return problems;
};

/** Whether visitors are sent back to where they came from */
export const goesInCircles = ({
	domainNames,
	forwardDomainName,
	forwardScheme,
	certificateId,
	sslForced,
}: RedirectDraft) => {
	const [host] = forwardDomainName.toLowerCase().split(/[/:?]/);
	// From HTTP to HTTPS on the same domain is fine as long as nginx doesn't answer HTTPS itself
	const upgrades = forwardScheme === "https" && !certificateId && !sslForced;
	return host !== "" && domainNames.includes(host) && !upgrades;
};

type SiteHost = Pick<
	RedirectionHost,
	| "domainNames"
	| "certificateId"
	| "sslForced"
	| "http2Support"
	| "hstsEnabled"
	| "hstsSubdomains"
	| "advancedConfig"
	| "meta"
>;

/** The fields that redirects and 404 pages share */
export const toSite = (host: SiteHost): SiteDraft => ({
	domainNames: host.domainNames ?? [],
	certificateId: host.certificateId || 0,
	sslForced: !!host.sslForced,
	http2Support: !!host.http2Support,
	hstsEnabled: !!host.hstsEnabled,
	hstsSubdomains: !!host.hstsSubdomains,
	trustForwardedProto: false,
	advancedConfig: host.advancedConfig ?? "",
	meta: host.meta ?? {},
});

/** The server refuses fields that a type doesn't have, and nginx config from anyone but admins */
export const toSitePayload = <D extends SiteDraft>(draft: D, isAdmin: boolean): Record<string, any> => {
	const { trustForwardedProto: _, advancedConfig, ...rest } = draft;
	return { ...rest, ...(isAdmin ? { advancedConfig } : {}) };
};
