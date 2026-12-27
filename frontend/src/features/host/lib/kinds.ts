import type { DeadHost, ProxyHost, RedirectionHost, Stream } from "src/api/backend";
import * as api from "src/api/backend";
import { parseAdd } from "src/features/hosts/lib/addInput";
import type { HostType } from "src/features/hosts/lib/groups";
import { DEAD_HOSTS, PROXY_HOSTS, REDIRECTION_HOSTS, type Section, STREAMS } from "src/modules/Permissions";
import {
	type CertificateDraft,
	type HostDraft,
	normalize,
	type SiteDraft,
	tidy,
	tidyDomains,
	toDraft,
	toPayload,
} from "./draft";
import {
	newRedirect,
	type RedirectDraft,
	tidyRedirect,
	toRedirectDraft,
	toSite,
	toSitePayload,
	validateRedirect,
} from "./redirection";
import { newStream, type StreamDraft, tidyStream, toStreamDraft, toStreamPayload, validateStream } from "./stream";
import { newDraft, newSite } from "./suggest";
import { type Problems, validate, validateSite } from "./validate";

export type AnyHost = ProxyHost | RedirectionHost | Stream | DeadHost;

/** All the page needs to know about a type of host, apart from what it looks like */
export interface Kind<H extends AnyHost, D extends CertificateDraft> {
	type: HostType;
	section: Section;
	/** Where the query cache keeps one host, and the list of them on the homepage */
	key: string;
	listKey: [string, { expand?: string[] }];
	get: (id: number) => Promise<H>;
	list: () => Promise<H[]>;
	create: (payload: any) => Promise<H>;
	update: (payload: any) => Promise<H>;
	toggle: (id: number, enabled: boolean) => Promise<boolean>;
	remove: (id: number) => Promise<boolean>;
	toDraft: (host: H) => D;
	/** Starts a new host, from one line typed on the homepage if there is one */
	newDraft: (add: string) => D;
	/** Without stray spaces, but with everything still in its place */
	tidy: (draft: D, saved?: D) => D;
	/** As it is saved */
	normalize: (draft: D, saved?: D) => D;
	validate: (draft: D) => Problems;
	toPayload: (draft: D, isAdmin: boolean) => Record<string, any>;
	/** Whether this host was made from the draft */
	isFrom: (host: H, draft: D) => boolean;
	/** Whether the server can request a certificate for a host that already exists */
	canRequestLater: boolean;
}

const sameDomains = (host: { domainNames: string[] }, draft: { domainNames: string[] }) =>
	[...host.domainNames].sort().join() === [...draft.domainNames].sort().join();

export const proxy: Kind<ProxyHost, HostDraft> = {
	type: "proxy",
	section: PROXY_HOSTS,
	key: "proxy-host",
	listKey: ["proxy-hosts", { expand: ["access_list"] }],
	get: (id) => api.getProxyHost(id, ["access_list", "certificate"]),
	list: () => api.getProxyHosts(["access_list"]),
	create: (payload) => api.createProxyHost(payload),
	update: (payload) => api.updateProxyHost(payload),
	toggle: (id, enabled) => api.toggleProxyHost(id, enabled),
	remove: (id) => api.deleteProxyHost(id),
	toDraft,
	newDraft: (add) => newDraft(parseAdd(add)),
	tidy,
	normalize,
	validate,
	toPayload,
	isFrom: sameDomains,
	canRequestLater: true,
};

export const redirection: Kind<RedirectionHost, RedirectDraft> = {
	type: "redirection",
	section: REDIRECTION_HOSTS,
	key: "redirection-host",
	listKey: ["redirection-hosts", { expand: undefined }],
	get: (id) => api.getRedirectionHost(id, ["certificate"]),
	list: () => api.getRedirectionHosts(),
	create: (payload) => api.createRedirectionHost(payload),
	update: (payload) => api.updateRedirectionHost(payload),
	toggle: (id, enabled) => api.toggleRedirectionHost(id, enabled),
	remove: (id) => api.deleteRedirectionHost(id),
	toDraft: toRedirectDraft,
	newDraft: newRedirect,
	tidy: tidyRedirect,
	normalize: tidyRedirect,
	validate: validateRedirect,
	toPayload: toSitePayload,
	isFrom: sameDomains,
	canRequestLater: true,
};

const tidySite = (draft: SiteDraft, saved?: SiteDraft): SiteDraft => ({
	...draft,
	domainNames: tidyDomains(draft, saved),
});

export const dead: Kind<DeadHost, SiteDraft> = {
	type: "dead",
	section: DEAD_HOSTS,
	key: "dead-host",
	listKey: ["dead-hosts", { expand: undefined }],
	get: (id) => api.getDeadHost(id, ["certificate"]),
	list: () => api.getDeadHosts(),
	create: (payload) => api.createDeadHost(payload),
	update: (payload) => api.updateDeadHost(payload),
	toggle: (id, enabled) => api.toggleDeadHost(id, enabled),
	remove: (id) => api.deleteDeadHost(id),
	toDraft: toSite,
	newDraft: () => newSite,
	tidy: tidySite,
	normalize: tidySite,
	validate: validateSite,
	toPayload: toSitePayload,
	isFrom: sameDomains,
	canRequestLater: true,
};

export const stream: Kind<Stream, StreamDraft> = {
	type: "stream",
	section: STREAMS,
	key: "stream",
	listKey: ["streams", { expand: undefined }],
	get: (id) => api.getStream(id, ["certificate"]),
	list: () => api.getStreams(),
	create: (payload) => api.createStream(payload),
	update: (payload) => api.updateStream(payload),
	toggle: (id, enabled) => api.toggleStream(id, enabled),
	remove: (id) => api.deleteStream(id),
	toDraft: toStreamDraft,
	newDraft: newStream,
	tidy: tidyStream,
	normalize: tidyStream,
	validate: validateStream,
	toPayload: toStreamPayload,
	// Ports aren't unique in NPM, so everything has to match
	isFrom: (host, draft) =>
		host.incomingPort === draft.incomingPort &&
		host.forwardingHost === draft.forwardingHost &&
		host.forwardingPort === draft.forwardingPort &&
		!!host.tcpForwarding === draft.tcpForwarding &&
		!!host.udpForwarding === draft.udpForwarding,
	// It takes the domains from the request, and changing a stream doesn't accept any
	canRequestLater: false,
};
