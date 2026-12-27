import type { Stream } from "src/api/backend";
import { parseRange } from "src/features/hosts/lib/address";
import { type CertificateDraft, withoutRequest } from "./draft";
import { checkRequest, isDomain, isPort, type Problems, readDomains, required } from "./validate";

export interface StreamDraft extends CertificateDraft {
	incomingPort: number | "";
	forwardingHost: string;
	forwardingPort: number | "";
	tcpForwarding: boolean;
	udpForwarding: boolean;
	/** Only for a new certificate. A stream itself has no domains. */
	domainNames: string[];
}

/**
 * Websites use 80 and 443, NPM's own interface 81 and 3000, all in the same container.
 * NPM accepts a stream on them, but nginx then refuses to reload.
 */
const TAKEN_PORTS = [80, 81, 443, 3000];

// backend/schema/components/stream-object.json
const HOST = /^(?=[^\s\p{Cc};{}"'#\\$/]+$)[^.*]+(?:\.[^.*]+)*\.?[^.]$/u;
const isHost = (host: string) =>
	// A colon is only right in an IPv6 address. Otherwise it's a port, which has its own field.
	host.includes(":") ? !host.includes("/") && parseRange(host)?.v === 6 : HOST.test(host);

export const toStreamDraft = (host: Stream): StreamDraft => ({
	incomingPort: host.incomingPort || "",
	forwardingHost: host.forwardingHost ?? "",
	forwardingPort: host.forwardingPort || "",
	tcpForwarding: !!host.tcpForwarding,
	udpForwarding: !!host.udpForwarding,
	certificateId: host.certificateId || 0,
	meta: host.meta ?? {},
	domainNames: [],
});

export const newStream = (): StreamDraft => ({
	incomingPort: "",
	forwardingHost: "",
	forwardingPort: "",
	tcpForwarding: true,
	udpForwarding: false,
	certificateId: 0,
	meta: {},
	domainNames: [],
});

export const tidyStream = (draft: StreamDraft, saved?: StreamDraft): StreamDraft => ({
	...draft,
	forwardingHost: draft.forwardingHost.trim(),
	domainNames: [...new Set(draft.domainNames.flatMap(readDomains))],
	// Only TCP can be decrypted. The draft keeps the certificate, for when TCP is switched back on. One that was
	// stored without TCP already is left alone.
	...(draft.tcpForwarding ||
	!draft.certificateId ||
	(saved && !saved.tcpForwarding && saved.certificateId === draft.certificateId)
		? {}
		: { certificateId: 0, meta: withoutRequest(draft.meta), domainNames: [] }),
});

export const toStreamPayload = ({ domainNames, ...draft }: StreamDraft): Record<string, any> => ({
	...draft,
	...(draft.certificateId === "new" ? { domainNames } : {}),
});

/** The stream that already uses the port, for one of the same protocols. One that is off doesn't use it. */
export const findSamePort = (streams: Stream[], draft: StreamDraft, id: number | "new"): Stream | undefined =>
	streams.find(
		(stream) =>
			stream.enabled &&
			stream.id !== id &&
			stream.incomingPort === draft.incomingPort &&
			((stream.tcpForwarding && draft.tcpForwarding) || (stream.udpForwarding && draft.udpForwarding)),
	);

export const validateStream = (draft: StreamDraft): Problems => {
	const problems: Problems = {};
	if (!isPort(draft.incomingPort)) {
		problems.incomingPort = { id: "ui.problem.port" };
	} else if (draft.tcpForwarding && TAKEN_PORTS.includes(Number(draft.incomingPort))) {
		problems.incomingPort = { id: "ui.problem.port-nginx", data: { port: String(draft.incomingPort) } };
	}
	if (draft.certificateId === "new") {
		const invalid = draft.domainNames.find((domain) => !isDomain(domain));
		if (!draft.domainNames.length) {
			problems.domainNames = { id: "ui.problem.certificate-domains" };
		} else if (invalid) {
			problems.domainNames = { id: "ui.problem.domain", data: { domain: invalid } };
		}
		Object.assign(problems, checkRequest(draft.meta));
	}
	if (!draft.forwardingHost) {
		problems.forwardingHost = required;
	} else if (!isHost(draft.forwardingHost) || draft.forwardingHost.length > 255) {
		problems.forwardingHost = {
			id: /^[^:]+:\d+$/.test(draft.forwardingHost) ? "ui.problem.host-port" : "ui.problem.host",
		};
	}
	if (!isPort(draft.forwardingPort)) {
		problems.forwardingPort = { id: "ui.problem.port" };
	}
	return problems;
};
