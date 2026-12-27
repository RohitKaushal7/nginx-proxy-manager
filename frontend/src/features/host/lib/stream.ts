import type { Stream } from "src/api/backend";
import { parseRange } from "src/features/hosts/lib/address";
import type { CertificateDraft } from "./draft";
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

/** nginx listens here for websites and for NPM itself. NPM accepts a stream here, but nginx then refuses to reload. */
const NGINX_PORTS = [80, 81, 443];

// backend/schema/components/stream-object.json
const HOST = /^(?=[^\s\p{Cc};{}"'#\\$/]+$)[^.*]+(?:\.[^.*]+)*\.?[^.]$/u;
const isHost = (host: string) => HOST.test(host) || (!host.includes("/") && parseRange(host) !== null);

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

export const tidyStream = (draft: StreamDraft): StreamDraft => ({
	...draft,
	forwardingHost: draft.forwardingHost.trim(),
	domainNames: [...new Set(draft.domainNames.flatMap(readDomains))],
});

export const toStreamPayload = ({ domainNames, ...draft }: StreamDraft): Record<string, any> => ({
	...draft,
	...(draft.certificateId === "new" ? { domainNames } : {}),
});

/** The stream that already uses the port, for one of the same protocols */
export const findSamePort = (streams: Stream[], draft: StreamDraft, id: number | "new"): Stream | undefined =>
	streams.find(
		(stream) =>
			stream.id !== id &&
			stream.incomingPort === draft.incomingPort &&
			((stream.tcpForwarding && draft.tcpForwarding) || (stream.udpForwarding && draft.udpForwarding)),
	);

export const validateStream = (draft: StreamDraft): Problems => {
	const problems: Problems = {};
	if (!isPort(draft.incomingPort)) {
		problems.incomingPort = { id: "ui.problem.port" };
	} else if (draft.tcpForwarding && NGINX_PORTS.includes(Number(draft.incomingPort))) {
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
		problems.forwardingHost = { id: "ui.problem.host" };
	}
	if (!isPort(draft.forwardingPort)) {
		problems.forwardingPort = { id: "ui.problem.port" };
	}
	return problems;
};
