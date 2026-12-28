import type { AuditLog } from "src/api/backend";
import type { HostType } from "src/features/hosts/lib/groups";
import { fromStoredName, isStoredName } from "src/features/hosts/lib/names";
import { joinPort } from "src/features/hosts/lib/url";

const HOSTS: Record<string, HostType> = {
	"proxy-host": "proxy",
	"redirection-host": "redirection",
	"dead-host": "dead",
	stream: "stream",
};

export const hostTypeOf = ({ objectType }: AuditLog): HostType | null => HOSTS[objectType] ?? null;

export const isSameObject = (a: AuditLog, b: AuditLog) => a.objectType === b.objectType && a.objectId === b.objectId;

const ownName = ({ objectType, meta }: AuditLog): string => {
	if (objectType === "stream") {
		return meta?.incomingPort ? String(meta.incomingPort) : "";
	}
	return meta?.domainNames?.[0] || meta?.niceName || meta?.name || "";
};

/** Names for addresses are stored as access lists */
export const isAddressName = ({ objectType, meta }: AuditLog) =>
	objectType === "access-list" && isStoredName(meta?.name ?? "");

/** What it was about, by the name it had then. Not every entry says so itself. */
export const nameOf = (entry: AuditLog, all: AuditLog[]): string => {
	const name =
		ownName(entry) ||
		all
			.filter((other) => isSameObject(entry, other))
			.map(ownName)
			.find(Boolean) ||
		`#${entry.objectId}`;
	return entry.objectType === "access-list" ? fromStoredName(name) : name;
};

/** Where it can be seen, unless it was deleted since */
export const linkOf = (entry: AuditLog, all: AuditLog[]): string | null => {
	if (!entry.objectId || all.some((other) => isSameObject(entry, other) && other.action === "deleted")) {
		return null;
	}
	const host = hostTypeOf(entry);
	if (host) {
		return `/hosts/${host}/${entry.objectId}`;
	}
	const page = { "access-list": "/access", certificate: "/certificates", user: "/settings/users" }[entry.objectType];
	return page ? `${page}/${entry.objectId}` : null;
};

/** A value the way it can be shown and compared */
export type Summary =
	| { kind: "none" }
	| { kind: "text"; text: string }
	/** Config, or something with a line for each part */
	| { kind: "code"; text: string }
	| { kind: "flag"; on: boolean }
	| { kind: "ref"; to: "access-list" | "certificate"; id: number };

export interface Change {
	field: string;
	/** Null when no earlier entry tells */
	from: Summary | null;
	/** The change itself, instead of what something is now */
	news?: boolean;
	to: Summary;
}

// Parts of other things, or only of use to NPM itself
const SKIPPED = new Set([
	"id",
	"createdOn",
	"modifiedOn",
	"ownerUserId",
	"owner",
	"certificate",
	"accessList",
	"proxyHosts",
	"redirectionHosts",
	"deadHosts",
	"streams",
	"proxyHostCount",
	"avatar",
	"authType",
	"isDeleted",
	"meta",
	"provider",
]);

const FLAGS = new Set([
	"enabled",
	"sslForced",
	"cachingEnabled",
	"blockExploits",
	"allowWebsocketUpgrade",
	"http2Support",
	"hstsEnabled",
	"hstsSubdomains",
	"trustForwardedProto",
	"preservePath",
	"tcpForwarding",
	"udpForwarding",
	"satisfyAny",
	"passAuth",
	"isDisabled",
	"passwordChanged",
]);

const text = (value: string): Summary => (value ? { kind: "text", text: value } : { kind: "none" });
const code = (value: string): Summary => (value ? { kind: "code", text: value } : { kind: "none" });
const rows = (value: unknown): Record<string, any>[] => (Array.isArray(value) ? value : []);

const hostIds = (permissions: any): number[] => [...(permissions?.meta?.proxyHostIds ?? [])].sort((a, b) => a - b);

/** Entries hold the same value in more than one form, such as "0", 0 and false */
export const summarize = (field: string, value: unknown): Summary => {
	if (FLAGS.has(field)) {
		return { kind: "flag", on: value === true || Number(value) === 1 };
	}
	switch (field) {
		case "accessListId":
			return { kind: "ref", to: "access-list", id: Number(value) || 0 };
		case "certificateId":
			return { kind: "ref", to: "certificate", id: Number(value) || 0 };
		case "domainNames":
		case "roles":
			return text(Array.isArray(value) ? value.join(", ") : "");
		case "items":
			return text(
				rows(value)
					.map(({ username }) => username)
					.join(", "),
			);
		case "clients":
			return code(
				rows(value)
					.map(({ directive, address }) => `${directive} ${address}`)
					.join("\n"),
			);
		case "locations":
			return code(
				rows(value)
					.map(({ path, forwardScheme, forwardHost, forwardPort, accessListId, advancedConfig }) =>
						[
							`${path} → ${forwardScheme}://${joinPort(forwardHost ?? "", forwardPort)}`,
							...(Number(accessListId) ? [`accessListId: ${accessListId}`] : []),
							...(advancedConfig ? [advancedConfig] : []),
						].join("\n  "),
					)
					.join("\n"),
			);
		case "permissions":
			return code(
				Object.entries((value ?? {}) as object)
					.filter(([key, level]) => typeof level === "string" && !/On$/.test(key))
					.map(([key, level]) => `${key}: ${level}`)
					.sort()
					.concat(hostIds(value).length ? [`proxyHostIds: ${hostIds(value).join(", ")}`] : [])
					.join("\n"),
			);
		case "advancedConfig":
			return code(String(value ?? "").trim());
	}
	if (value === null || value === undefined || value === "") {
		return { kind: "none" };
	}
	return typeof value === "object" ? code(JSON.stringify(value, null, 2)) : text(String(value));
};

/** The hint of a login starts with "*" when no password came along */
const newPasswords = (entry: AuditLog, older: AuditLog[]): string[] => {
	if (entry.objectType !== "access-list" || entry.action !== "updated") {
		return [];
	}
	const before = rows(older.find(({ meta }) => meta && "items" in meta)?.meta.items).map(({ username }) => username);
	return rows(entry.meta?.items)
		.filter(({ username, hint }) => before.includes(username) && hint && !hint.startsWith("*"))
		.map(({ username }) => username);
};

const isSame = (a: Summary, b: Summary) => JSON.stringify(a) === JSON.stringify(b);

/**
 * What is different since the entry before, which isn't always what this one changed: deleting an access list also
 * changes the hosts that had it, without an entry for them. So turning something on or off isn't compared at all.
 * `all` is in order, newest first. What stayed the same is left out, and what can't be told has no `from`.
 */
export const changesOf = (entry: AuditLog, all: AuditLog[]): Change[] => {
	const older = all
		.slice(all.findIndex(({ id }) => id === entry.id) + 1)
		.filter((other) => isSameObject(entry, other));
	const passwords = newPasswords(entry, older);
	const isUpdate = entry.action === "updated";
	return Object.entries(entry.meta ?? {})
		.filter(([field]) => !SKIPPED.has(field))
		.flatMap(([field, value]): Change[] => {
			const to = summarize(field, value);
			// This says that something happened, not what it is now
			if (field === "passwordChanged") {
				return [{ field, from: null, to, news: true }];
			}
			const before = older.find(({ meta }) => meta && field in meta);
			const from = before && isUpdate ? summarize(field, before.meta[field]) : null;
			return from && isSame(from, to) ? [] : [{ field, from, to }];
		})
		.concat(
			passwords.length
				? [{ field: "passwords", from: null, to: { kind: "text", text: passwords.join(", ") }, news: true }]
				: [],
		)
		.filter(({ from, to }) => from || to.kind !== "none");
};

// A hint has the first letter of a password, and how long it is
const SECRET = /password$|^hint$|secret|credentials|certificateKey|privateKey/i;

/** All of it as text, without passwords and keys */
export const toJson = (meta: unknown, hidden: string): string =>
	JSON.stringify(
		meta,
		(key, value) => (SECRET.test(key) && value && typeof value !== "boolean" ? hidden : value),
		2,
	) ?? "";
