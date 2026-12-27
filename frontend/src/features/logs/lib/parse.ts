import { type Outcome, outcomeOfStatus } from "./outcome";

export interface Visit {
	status: number;
	method: string;
	scheme: string;
	host: string;
	uri: string;
	bytes: number | null;
	agent: string;
	referer: string;
}

export interface Connection {
	status: number;
	protocol: string;
	/** What the visitor got, and what it sent */
	sent: number;
	received: number;
	seconds: number;
	target: string;
}

export interface Message {
	text: string;
	/** Part of the program it is from, or the request it is about */
	about: string;
}

/** One thing that happened, from one line of a log or more */
export interface Entry {
	key: string;
	raw: string;
	time: Date | null;
	/** The log doesn't say which time zone it uses, so `time` shows what is written there */
	serverTime?: boolean;
	outcome: Outcome;
	/** Address of the visitor */
	client: string;
	visit?: Visit;
	connection?: Connection;
	message?: Message;
}

type Parsed = Omit<Entry, "key" | "raw">;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// nginx writes a quote inside a value as \x22, so a value ends at the next quote
const NGINX_TIME = String.raw`\[(\d\d)\/(\w{3})\/(\d{4}):(\d\d:\d\d:\d\d) ([+-]\d\d)(\d\d)\]`;
// docker/rootfs/etc/nginx/conf.d/include/log-proxy.conf. "proxy" has the state of the cache and of the app first.
const VISIT = new RegExp(
	String.raw`^${NGINX_TIME} (?:.* )?(\d{3}) - (\S*) (\S*) (\S*) "([^"]*)" \[Client ([^\]]*)\] \[Length ([^\]]*)\] \[Gzip [^\]]*\](?: \[Sent-to [^\]]*\])? "([^"]*)" "([^"]*)"$`,
);
// docker/rootfs/etc/nginx/conf.d/include/log-stream.conf
const CONNECTION = new RegExp(
	String.raw`^${NGINX_TIME} \[Client (.*):(\d+)\] (\S+) (\d{3}) (\d+) (\d+) ([\d.]+) \[Sent-to ([^\]]*)\]`,
);
const NGINX_ERROR = /^(\d{4})\/(\d\d)\/(\d\d) (\d\d:\d\d:\d\d) \[(\w+)\] \d+#\d+: (?:\*\d+ )?(.*)$/;
const CERTBOT = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d),\d+:(\w+):([^:]*):(.*)$/;
const BACKEND = /^(\d{4}-\d\d-\d\dT[\d:.]+Z) (\w+)\s+(?:\[([^\]]*)\]\s*)?(.*)$/;

const LEVELS: Record<string, Outcome> = {
	emerg: "error",
	alert: "error",
	crit: "error",
	error: "error",
	fatal: "error",
	critical: "error",
	warn: "warning",
	warning: "warning",
};
const levelOf = (level: string): Outcome => LEVELS[level.toLowerCase()] ?? "info";

const given = (value: string) => (value === "-" ? "" : value);

const nginxTime = ([, day, month, year, clock, hours, minutes]: string[]): Date | null => {
	const number = MONTHS.indexOf(month) + 1;
	return toDate(`${year}-${String(number).padStart(2, "0")}-${day}T${clock}${hours}:${minutes}`);
};

const toDate = (text: string): Date | null => {
	const date = new Date(text);
	return Number.isNaN(date.getTime()) ? null : date;
};

const parseVisit = (line: string): Parsed | null => {
	const match = line.match(VISIT);
	if (!match) {
		return null;
	}
	const [status, method, scheme, host, uri, client, length, agent, referer] = match.slice(7);
	return {
		time: nginxTime(match),
		outcome: outcomeOfStatus(Number(status)),
		client: given(client),
		visit: {
			status: Number(status),
			method: given(method),
			scheme: given(scheme),
			host: given(host),
			uri: given(uri),
			bytes: /^\d+$/.test(length) ? Number(length) : null,
			agent: given(agent),
			referer: given(referer),
		},
	};
};

const parseConnection = (line: string): Parsed | null => {
	const match = line.match(CONNECTION);
	if (!match) {
		return null;
	}
	const [client, , protocol, status, sent, received, seconds, target] = match.slice(7);
	return {
		time: nginxTime(match),
		outcome: outcomeOfStatus(Number(status)),
		client,
		connection: {
			status: Number(status),
			protocol,
			sent: Number(sent),
			received: Number(received),
			seconds: Number(seconds),
			target: given(target),
		},
	};
};

const parseNginxError = (line: string): Parsed | null => {
	const match = line.match(NGINX_ERROR);
	if (!match) {
		return null;
	}
	const [, year, month, day, clock, level, rest] = match;
	// The visit it happened in comes after the message. nginx writes usernames and referrers there as they are, so they
	// can pretend to be another visitor. With more than one to pick from, only the whole line tells.
	const [text, visitor = "", ...others] = rest.split(", client: ");
	const [, client, more] = (!others.length && visitor.match(/^([\da-f.:]+)(, server: .*|)$/i)) || [null, "", ""];
	const [method, uri] = (more.match(/, request: "([^"]*)"/)?.[1] ?? "").split(" ");
	return {
		time: toDate(`${year}-${month}-${day}T${clock}`),
		serverTime: true,
		outcome: levelOf(level),
		client,
		message: { text: client ? text : rest, about: uri ? `${method} ${uri}` : "" },
	};
};

const parseCertbot = (line: string): Parsed | null => {
	const match = line.match(CERTBOT);
	if (!match) {
		return null;
	}
	const [, date, clock, level, about, text] = match;
	return {
		time: toDate(`${date}T${clock}`),
		serverTime: true,
		outcome: levelOf(level),
		client: "",
		message: { text, about },
	};
};

const parseBackend = (line: string): Parsed | null => {
	const match = line.match(BACKEND);
	if (!match) {
		return null;
	}
	const [, time, level, about = "", text] = match;
	return { time: toDate(time), outcome: levelOf(level), client: "", message: { text, about: about.trim() } };
};

const PARSERS = [parseVisit, parseConnection, parseNginxError, parseBackend, parseCertbot];

const parseLine = (line: string): Parsed | null => {
	for (const parse of PARSERS) {
		const parsed = parse(line);
		if (parsed) {
			return parsed;
		}
	}
	return null;
};

/**
 * Reads the lines of a log, newest first. A line in no known format belongs to the message before it, such as the rest
 * of a stack trace. With `single` every line stands on its own, which is so for a log of visits.
 */
export const parseLog = (lines: string[], single = false): Entry[] => {
	const entries: Entry[] = [];
	const seen = new Map<string, number>();
	for (const line of lines) {
		const parsed = parseLine(line);
		const last = entries[entries.length - 1] as Entry | undefined;
		if (!parsed && !single && last?.message) {
			last.raw += `\n${line}`;
			// Nothing but the cut off end of something
			if (!last.time) {
				last.message.text = last.raw;
			}
			continue;
		}
		if (!parsed && !line.trim()) {
			continue;
		}
		// The same line can be there more than once, and older ones drop out while new ones arrive
		const count = (seen.get(line) ?? 0) + 1;
		seen.set(line, count);
		entries.push({
			key: `${line}#${count}`,
			raw: line,
			...(parsed ?? { time: null, outcome: "info", client: "", message: { text: line, about: "" } }),
		});
	}
	return entries.reverse();
};
