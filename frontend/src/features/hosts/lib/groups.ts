import type { AccessList, DeadHost, ProxyHost, RedirectionHost, Stream } from "src/api/backend";
import { decidesAccess } from "./accessConfig";
import { type ChosenIcon, chosenIcon } from "./appIcon";
import { describePage, readPages } from "./page";
import { hostReach, listReach, mainListId, type Place } from "./reach";
import { customPaths, hostAndPort, joinPort, mainDestination, type Security, securityOf, toUrl } from "./url";

export type HostType = "proxy" | "redirection" | "stream" | "dead";

/** Colour of a group: public, needs a login, limited by address, or not known */
export type Tone = "pub" | "pw" | "ip" | "mute";

export interface HostItem {
	type: HostType;
	id: number;
	/** First part of the domain, or all of it when that alone would be unclear */
	name: string;
	/** The rest of the domain */
	suffix: string;
	domains: string[];
	/** The name is the whole domain and shouldn't be cut off */
	spelled: boolean;
	/** How many more domains the host has */
	extra: number;
	to: string;
	/** The same with its protocol, when there is one */
	target: string;
	/** Null for streams, which aren't websites */
	security: Security | null;
	href: string;
	enabled: boolean;
	/** nginx rejected the config, or was never given one */
	broken: boolean;
	/** Addresses that go their own way */
	paths: { path: string; target: string }[];
	/** What a redirect or page does instead of what its type says */
	exception: string | null;
	search: string;
	/** Host it goes to, which often names the app */
	forwardHost?: string;
	/** Picked by hand */
	icon?: ChosenIcon;
	proxy?: ProxyHost;
}

export interface HostGroup {
	id: string;
	kind: "public" | "list" | "redirection" | "stream" | "dead";
	tone: Tone;
	list?: AccessList;
	listName?: string;
	/** The rules of the access list aren't available to this user */
	hidden: boolean;
	hosts: HostItem[];
}

export interface HostData {
	proxy: ProxyHost[];
	redirection: RedirectionHost[];
	stream: Stream[];
	dead: DeadHost[];
}

export interface Counts {
	total: number;
	open: number;
	login: number;
	closed: number;
	unclear: number;
	off: number;
	broken: number;
}

const INTERNET: Place = { id: "internet", kind: "internet" };

const compare = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true });

interface Source {
	id: number;
	enabled: boolean;
	meta?: Record<string, any>;
	domainNames?: string[];
	certificateId?: number;
	sslForced?: boolean;
	advancedConfig?: string;
	forwardHttpCode?: number;
}

interface About {
	to: string;
	target?: string;
	listName?: string;
	title?: string;
	forwardHost?: string;
}

/** nginx config of its own can replace what the type does, and code 300 only answers with text */
const findException = ({ advancedConfig, forwardHttpCode }: Source): string | null => {
	if (decidesAccess(advancedConfig ?? "")) {
		return "ui.host.custom";
	}
	return Number(forwardHttpCode) === 300 ? "ui.host.no-redirect" : null;
};

const toItem = (
	type: HostType,
	host: Source,
	{ to, target = to, listName = "", title, forwardHost }: About,
): HostItem => {
	const domains = host.domainNames ?? [];
	const full = title ?? domains[0] ?? `#${host.id}`;
	const dot = title || full.startsWith("*.") ? -1 : full.indexOf(".");
	return {
		type,
		id: host.id,
		name: dot > 0 ? full.slice(0, dot) : full,
		suffix: dot > 0 ? full.slice(dot) : "",
		spelled: dot < 0 && domains.length > 0,
		domains,
		extra: Math.max(domains.length - 1, 0),
		to,
		target,
		forwardHost,
		icon: chosenIcon(host),
		paths: [],
		security:
			type === "stream"
				? null
				: securityOf({ certificateId: host.certificateId ?? 0, sslForced: !!host.sslForced }),
		href: `/hosts/${type}/${host.id}`,
		enabled: host.enabled,
		exception: type === "proxy" ? null : findException(host),
		broken: host.enabled && host.meta?.nginxOnline !== true,
		search: [full, ...domains, to, listName].join(" ").toLowerCase(),
	};
};

/** Sorts hosts and spells out the domains that share a first part */
const arrange = (hosts: HostItem[]): HostItem[] => {
	const seen = new Map<string, number>();
	for (const { name } of hosts) {
		seen.set(name, (seen.get(name) ?? 0) + 1);
	}
	return hosts
		.map((host) =>
			(seen.get(host.name) ?? 0) > 1
				? { ...host, name: host.name + host.suffix, suffix: "", spelled: true }
				: host,
		)
		.sort((a, b) => compare(a.name + a.suffix, b.name + b.suffix));
};

/** How closed a list is, and the colour that goes with it */
export const describeList = (list: AccessList | undefined): { rank: number; tone: Tone; hidden: boolean } => {
	switch (listReach(list, INTERNET)) {
		case "unknown":
			return { rank: 5, tone: "mute", hidden: true };
		case "open":
			return { rank: 1, tone: "pub", hidden: false };
		case "login":
			return { rank: 2, tone: "pw", hidden: false };
		default:
			return { rank: list?.items?.length ? 4 : 3, tone: "ip", hidden: false };
	}
};

export const buildGroups = (data: HostData, lists: Map<number, AccessList>): HostGroup[] => {
	const byList = new Map<number, ProxyHost[]>();
	for (const host of data.proxy) {
		const id = mainListId(host);
		byList.set(id, [...(byList.get(id) ?? []), host]);
	}

	const access = [...byList]
		.map(([id, hosts]) => {
			const list = lists.get(id);
			const listName = list?.name ?? hosts.find((host) => host.accessListId === id)?.accessList?.name;
			const items = hosts.map((host) => ({
				...toItem("proxy", host, {
					to: hostAndPort(mainDestination(host)),
					target: toUrl(mainDestination(host)),
					listName,
					forwardHost: host.forwardHost,
				}),
				paths: customPaths(host),
				proxy: host,
			}));
			const { rank, ...about } = id ? describeList(list) : { rank: 0, tone: "pub" as const, hidden: false };
			const group: HostGroup = {
				id: id ? `list-${id}` : "public",
				kind: id ? "list" : "public",
				list,
				listName,
				hosts: arrange(items),
				...about,
			};
			return { rank, group };
		})
		.sort((a, b) => a.rank - b.rank || compare(a.group.listName ?? "", b.group.listName ?? ""))
		.map(({ group }) => group);

	const others: [HostType, HostItem[]][] = [
		[
			"redirection",
			data.redirection.map((host) =>
				toItem("redirection", host, {
					to: host.forwardDomainName,
					// "auto" and "$scheme" keep the protocol of the visit
					target: /^https?$/.test(host.forwardScheme)
						? `${host.forwardScheme}://${host.forwardDomainName}`
						: host.forwardDomainName,
				}),
			),
		],
		[
			"stream",
			data.stream.map((host) =>
				toItem("stream", host, {
					to: joinPort(host.forwardingHost, host.forwardingPort),
					title: String(host.incomingPort),
					forwardHost: host.forwardingHost,
				}),
			),
		],
		[
			"dead",
			data.dead.map((host) => {
				const { config, page, pages } = readPages(host.advancedConfig ?? "");
				return {
					...toItem("dead", { ...host, advancedConfig: config }, { to: describePage(page) }),
					paths: pages.map((at) => ({ path: at.path, target: describePage(at) })),
				};
			}),
		],
	];

	return [
		...access,
		...others
			.filter(([, hosts]) => hosts.length)
			.map(([type, hosts]) => ({
				id: type,
				kind: type as HostGroup["kind"],
				tone: "pub" as const,
				hidden: false,
				hosts: arrange(hosts),
			})),
	];
};

export const filterGroups = (groups: HostGroup[], query: string): HostGroup[] => {
	const text = query.trim().toLowerCase();
	if (!text) {
		return groups;
	}
	return groups
		.map((group) => ({ ...group, hosts: group.hosts.filter((host) => host.search.includes(text)) }))
		.filter((group) => group.hosts.length);
};

/** Counts proxy hosts by what happens to a visitor. Broken hosts are counted for every type. */
export const countHosts = (groups: HostGroup[], lists: Map<number, AccessList>, place: Place): Counts => {
	const counts: Counts = { total: 0, open: 0, login: 0, closed: 0, unclear: 0, off: 0, broken: 0 };
	for (const host of groups.flatMap((group) => group.hosts)) {
		if (host.broken) {
			counts.broken++;
		}
		if (!host.proxy) {
			continue;
		}
		counts.total++;
		if (!host.enabled) {
			counts.off++;
		} else if (!host.broken) {
			const reach = hostReach(host.proxy, lists, place);
			counts[reach === "open" || reach === "login" || reach === "closed" ? reach : "unclear"]++;
		}
	}
	return counts;
};
