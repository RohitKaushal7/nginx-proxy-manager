import type { ProxyLocation } from "src/api/backend";
import type { HostType } from "src/features/hosts/lib/groups";

export interface NginxError {
	/** What nginx said */
	message: string;
	/** The step to look at, if the message gives it away */
	step: "certificate" | "paths" | "config" | "port" | "destination" | null;
	/** nginx checks all hosts together, so the cause can be in another one */
	otherHost: { type: HostType; id: number } | null;
}

interface Source {
	id: number;
	meta: Record<string, any>;
	locations?: ProxyLocation[];
	advancedConfig?: string;
	/** Of a stream. nginx looks it up when it checks the config. */
	forwardingHost?: string;
}

const SAME_PORT = /duplicate listen|address and port pair/;

const TYPES: Record<string, HostType> = {
	proxy_host: "proxy",
	redirection_host: "redirection",
	dead_host: "dead",
	stream: "stream",
};

const findStep = (message: string, host: Source): NginxError["step"] => {
	if (/cannot load certificate|SSL_CTX|BIO_new_file|PEM_read_bio/i.test(message)) {
		return "certificate";
	}
	if (SAME_PORT.test(message)) {
		return "port";
	}
	const upstream = message.match(/ in upstream "([^"]+)"/)?.[1];
	if (upstream) {
		const name = upstream.split(":")[0];
		if (host.forwardingHost && upstream.startsWith(host.forwardingHost)) {
			return "destination";
		}
		return host.locations?.some(({ forwardHost }) => forwardHost?.split("/")[0] === name) ? "paths" : null;
	}
	const quoted = [...message.matchAll(/"([^"]+)"/g)].map(([, text]) => text);
	if (quoted.some((text) => host.advancedConfig?.includes(text))) {
		return "config";
	}
	return host.locations?.some(({ advancedConfig }) => quoted.some((text) => advancedConfig?.includes(text)))
		? "paths"
		: null;
};

/** Why nginx refused a host's config, or null while it is in use */
export const readNginxError = (host: Source, type: HostType = "proxy"): NginxError | null => {
	if (host.meta?.nginxOnline !== false) {
		return null;
	}
	const message = String(host.meta.nginxErr ?? "").trim();
	// Warnings about other hosts come first
	const cause = message.split("\n").find((line) => line.includes("[emerg]")) ?? message;
	const [, folder, file] = cause.match(/\/(proxy_host|redirection_host|dead_host|stream)\/(\d+)\.conf/) ?? [];
	const isOther = folder && (TYPES[folder] !== type || Number(file) !== host.id);
	const otherHost = isOther ? { type: TYPES[folder], id: Number(file) } : null;
	// nginx names whichever stream it read last, but the port belongs to both
	const sharesPort = type === "stream" && otherHost?.type === "stream" && SAME_PORT.test(cause);
	return { message, step: otherHost && !sharesPort ? null : findStep(cause, host), otherHost };
};
