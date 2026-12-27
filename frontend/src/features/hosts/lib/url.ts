import type { ProxyHost } from "src/api/backend";

/** "https": plain HTTP is sent on to HTTPS. "both": the site also answers plain HTTP. */
export type Security = "https" | "both" | "http";

export const securityOf = ({
	certificateId,
	sslForced,
}: {
	certificateId: number | "new";
	sslForced: boolean;
}): Security => {
	if (!certificateId) {
		return "http";
	}
	return sslForced ? "https" : "both";
};

/** The scheme a visitor ends up with */
export const schemeOf = (security: Security) => (security === "http" ? "http" : "https");

type Destination = Pick<ProxyHost, "forwardScheme" | "forwardHost"> & { forwardPort: number | "" };

/** Puts an IPv6 address in brackets, so its end can be told from the port */
export const joinPort = (host: string, port: number | ""): string => {
	const name = host.split(":").length > 2 && !host.startsWith("[") ? `[${host}]` : host;
	return port ? `${name}:${port}` : name;
};

/** NPM allows a path after the host, which comes after the port in an address */
export const hostAndPort = ({ forwardHost, forwardPort }: Destination): string => {
	const slash = forwardHost.indexOf("/");
	const [host, path] = slash < 0 ? [forwardHost, ""] : [forwardHost.slice(0, slash), forwardHost.slice(slash)];
	return `${joinPort(host, forwardPort)}${path}`;
};

export const toUrl = (destination: Destination): string =>
	`${destination.forwardScheme || "http"}://${hostAndPort(destination)}`;

/** Where most visits go. A custom path "/" replaces the host's own destination. */
export const mainDestination = <T extends Destination>(host: T & { locations?: ProxyHost["locations"] }): Destination =>
	host.locations?.find(({ path, forwardHost }) => path.trim() === "/" && forwardHost) ?? host;

/** The paths that don't go where the rest of the site goes */
export const customPaths = ({ locations }: { locations?: ProxyHost["locations"] }) =>
	(locations ?? [])
		.filter(({ path, forwardHost }) => path && path.trim() !== "/" && forwardHost)
		.map((location) => ({ path: location.path, target: toUrl(location) }));
