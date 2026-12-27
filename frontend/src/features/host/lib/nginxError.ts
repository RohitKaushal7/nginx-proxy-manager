import type { ProxyHost } from "src/api/backend";

export interface NginxError {
	/** What nginx said */
	message: string;
	/** The step to look at, if the message gives it away */
	step: "certificate" | "paths" | "config" | null;
	/** nginx checks all hosts together, so the cause can be in another one */
	otherHost: number | null;
}

type Source = Pick<ProxyHost, "id" | "meta" | "locations" | "advancedConfig">;

const findStep = (message: string, host: Source): NginxError["step"] => {
	if (/cannot load certificate|SSL_CTX|BIO_new_file|PEM_read_bio/i.test(message)) {
		return "certificate";
	}
	const upstream = message.match(/host not found in upstream "([^"]+)"/)?.[1];
	if (upstream) {
		const name = upstream.split(":")[0];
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
export const readNginxError = (host: Source): NginxError | null => {
	if (host.meta?.nginxOnline !== false) {
		return null;
	}
	const message = String(host.meta.nginxErr ?? "").trim();
	// Warnings about other hosts come first
	const cause = message.split("\n").find((line) => line.includes("[emerg]")) ?? message;
	const file = cause.match(/\/proxy_host\/(\d+)\.conf/)?.[1];
	const otherHost = file && Number(file) !== host.id ? Number(file) : null;
	return { message, step: otherHost ? null : findStep(cause, host), otherHost };
};
