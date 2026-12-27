import type { User, UserPermissions } from "src/api/backend";
import {
	ACCESS_LISTS,
	CERTIFICATES,
	DEAD_HOSTS,
	HIDDEN,
	isAdmin,
	MANAGE,
	PROXY_HOSTS,
	REDIRECTION_HOSTS,
	STREAMS,
	VIEW,
} from "src/modules/Permissions";

export type Level = typeof HIDDEN | typeof VIEW | typeof MANAGE;
export type Area =
	| typeof PROXY_HOSTS
	| typeof REDIRECTION_HOSTS
	| typeof STREAMS
	| typeof DEAD_HOSTS
	| typeof ACCESS_LISTS
	| typeof CERTIFICATES;

export const AREAS: Area[] = [PROXY_HOSTS, REDIRECTION_HOSTS, STREAMS, DEAD_HOSTS, ACCESS_LISTS, CERTIFICATES];
export const LEVELS: Level[] = [HIDDEN, VIEW, MANAGE];
const HOSTS: Area[] = [PROXY_HOSTS, REDIRECTION_HOSTS, STREAMS, DEAD_HOSTS];

export type Permissions = Record<Area, Level> & {
	/** "user": only what they added themselves */
	visibility: "all" | "user";
	/** Proxy hosts of others that they may use too */
	extraHosts: number[];
};

export interface UserDraft {
	name: string;
	nickname: string;
	email: string;
	admin: boolean;
	canSignIn: boolean;
	permissions: Permissions;
	/** Empty leaves it as it is */
	password: string;
}

const toLevel = (value: unknown): Level => (LEVELS.includes(value as Level) ? (value as Level) : HIDDEN);

export const readPermissions = (permissions?: UserPermissions): Permissions => ({
	...(Object.fromEntries(AREAS.map((area) => [area, toLevel(permissions?.[area])])) as Record<Area, Level>),
	visibility: permissions?.visibility === "all" ? "all" : "user",
	extraHosts: permissions?.meta?.proxyHostIds ?? [],
});

export const toUserDraft = (user: User): UserDraft => ({
	name: user.name,
	nickname: user.nickname,
	email: user.email,
	admin: isAdmin(user.roles),
	canSignIn: !user.isDisabled,
	permissions: readPermissions(user.permissions),
	password: "",
});

export const newUser: UserDraft = {
	name: "",
	nickname: "",
	email: "",
	admin: false,
	canSignIn: true,
	permissions: {
		proxyHosts: MANAGE,
		redirectionHosts: MANAGE,
		streams: MANAGE,
		deadHosts: MANAGE,
		accessLists: MANAGE,
		certificates: MANAGE,
		visibility: "user",
		extraHosts: [],
	},
	password: "",
};

/**
 * The least an area needs, because of the others: every host shows its certificate, and a proxy host its access list.
 * NPM doesn't load the hosts for someone without it.
 */
export const leastOf = (area: Area, permissions: Permissions): Level => {
	const needed =
		(area === ACCESS_LISTS && permissions.proxyHosts !== HIDDEN) ||
		(area === CERTIFICATES && HOSTS.some((host) => permissions[host] !== HIDDEN));
	return needed ? VIEW : HIDDEN;
};

export const setLevel = (permissions: Permissions, area: Area, level: Level): Permissions => {
	const next = { ...permissions, [area]: level };
	for (const other of [ACCESS_LISTS, CERTIFICATES] as const) {
		if (next[other] === HIDDEN) {
			next[other] = leastOf(other, next);
		}
	}
	return next;
};

/** Whether hosts of others can be added to what they see */
export const canHaveExtras = ({ visibility, proxyHosts }: Permissions) =>
	visibility === "user" && proxyHosts !== HIDDEN;

/**
 * An admin may do everything. What was picked before still counts once they aren't one any more: `before` is what they
 * could see then.
 */
export const setAdmin = (draft: UserDraft, admin: boolean, before: Permissions["visibility"]): UserDraft => ({
	...draft,
	admin,
	// An admin with only their own things would miss most of what there is
	permissions: { ...draft.permissions, visibility: admin ? "all" : before },
});

export const toPermissionsPayload = (permissions: Permissions): UserPermissions => {
	const { extraHosts, ...rest } = permissions;
	return { ...rest, meta: { proxyHostIds: canHaveExtras(permissions) ? extraHosts : [] } };
};

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export const tidyUser = (draft: UserDraft): UserDraft => {
	const name = draft.name.trim();
	return {
		...draft,
		name,
		nickname: draft.nickname.trim() || name.split(/\s+/)[0],
		email: draft.email.trim().toLowerCase(),
		permissions: { ...draft.permissions, extraHosts: [...draft.permissions.extraHosts].sort((a, b) => a - b) },
	};
};

/** What has to be sent to get from one to the other */
export const changesBetween = (saved: UserDraft, draft: UserDraft) => {
	const profile: Partial<User> = {
		...(saved.name === draft.name ? {} : { name: draft.name }),
		...(saved.nickname === draft.nickname ? {} : { nickname: draft.nickname }),
		...(saved.email === draft.email ? {} : { email: draft.email }),
		...(saved.admin === draft.admin ? {} : { roles: draft.admin ? ["admin"] : [] }),
		...(saved.canSignIn === draft.canSignIn ? {} : { isDisabled: !draft.canSignIn }),
	};
	const before = toPermissionsPayload(saved.permissions);
	const after = toPermissionsPayload(draft.permissions);
	return {
		profile: Object.keys(profile).length ? profile : null,
		permissions: isSame(before, after) ? null : after,
		password: draft.password || null,
	};
};

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 64;

export type PersonField = "name" | "email" | "taken" | "password";

export const checkPerson = ({ name, email }: Pick<UserDraft, "name" | "email">) =>
	name.trim() ? (/^\S+@[^\s@]+$/.test(email.trim()) ? null : "email") : "name";

export const isGoodPassword = (password: string) => password.length >= PASSWORD_MIN && password.length <= PASSWORD_MAX;
