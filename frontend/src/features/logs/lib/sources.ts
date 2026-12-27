import type { LogSources } from "src/api/backend";
import type { HostType } from "src/features/hosts/lib/groups";
import { intl } from "src/locale";

/** What a log is about. `id` is how it looks in the address of the page. */
export type Source =
	{ id: "system" | "letsencrypt" } | { id: `${HostType}-${number}`; hostType: HostType; hostId: number };

export interface NamedSource {
	source: Source;
	name: string;
	/** All domains, or where a stream goes */
	about: string;
}

export interface SourceGroup {
	id: HostType | "server";
	sources: NamedSource[];
}

export const HOST_TYPES: HostType[] = ["proxy", "redirection", "stream", "dead"];

export const hostSource = (hostType: HostType, hostId: number): Source => ({
	id: `${hostType}-${hostId}`,
	hostType,
	hostId,
});

export const parseSource = (id = ""): Source | null => {
	if (id === "system" || id === "letsencrypt") {
		return { id };
	}
	const [, type, number] = id.match(/^(proxy|redirection|stream|dead)-([1-9]\d*)$/) ?? [];
	return type ? hostSource(type as HostType, Number(number)) : null;
};

/** The server has these as one line of text, a stream as "Port 25565 → host:port" */
const readLabel = (type: HostType, label: string): { name: string; about: string } => {
	const [, port, target] = (type === "stream" && label.match(/^Port (\d+) → (.*)$/)) || [];
	if (port) {
		return { name: intl.formatMessage({ id: "ui.logs.port" }, { port }), about: `→ ${target}` };
	}
	const [name, ...others] = label.split(", ");
	return { name, about: others.join(", ") };
};

export const serverSource = (id: "system" | "letsencrypt"): NamedSource => ({
	source: { id },
	name: intl.formatMessage({ id: `ui.logs.${id}` }),
	about: intl.formatMessage({ id: `ui.logs.${id}.text` }),
});

/** Every log there is, the hosts first */
export const groupSources = ({ hosts }: LogSources): SourceGroup[] => [
	...HOST_TYPES.map((type) => ({
		id: type,
		sources: (hosts[type] ?? [])
			.map(({ id, label }) => ({ source: hostSource(type, id), ...readLabel(type, label) }))
			.sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true })),
	})).filter(({ sources }) => sources.length),
	{ id: "server", sources: [serverSource("system"), serverSource("letsencrypt")] },
];

/** Where the server keeps it */
export const fileOf = (source: Source, channel: "access" | "error"): string => {
	if (!("hostId" in source)) {
		return `/data/logs/${source.id === "system" ? "backend" : "letsencrypt"}.log`;
	}
	const { hostType, hostId } = source;
	return `/data/logs/${hostType === "stream" ? "stream" : `${hostType}-host`}-${hostId}_${channel}.log`;
};
