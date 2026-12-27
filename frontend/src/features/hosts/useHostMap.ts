import { useMemo } from "react";
import type { AccessList } from "src/api/backend";
import { useAccessLists, useDeadHosts, useProxyHosts, useRedirectionHosts, useStreams, useUser } from "src/hooks";
import {
	ACCESS_LISTS,
	DEAD_HOSTS,
	hasPermission,
	MANAGE,
	PROXY_HOSTS,
	REDIRECTION_HOSTS,
	type Section,
	STREAMS,
	VIEW,
} from "src/modules/Permissions";
import { buildGroups, type HostType } from "./lib/groups";
import { getPlaces } from "./lib/reach";

export const SECTIONS: Record<HostType, Section> = {
	proxy: PROXY_HOSTS,
	redirection: REDIRECTION_HOSTS,
	stream: STREAMS,
	dead: DEAD_HOSTS,
};

export interface LoadError {
	type: HostType | "user" | "lists";
	message: string;
	retry: () => void;
}

/** Everything the homepage shows, limited to what the user may view */
export const useHostMap = () => {
	const me = useUser("me", { retry: 1 });
	const user = me.data;
	const may = (section: Section, permission: typeof VIEW | typeof MANAGE = VIEW) =>
		hasPermission(section, permission, user?.permissions, user?.roles);
	const options = (section: Section) => ({ enabled: may(section), retry: 1 });

	const queries = {
		proxy: useProxyHosts(["access_list"], options(PROXY_HOSTS)),
		redirection: useRedirectionHosts(undefined, options(REDIRECTION_HOSTS)),
		stream: useStreams(undefined, options(STREAMS)),
		dead: useDeadHosts(undefined, options(DEAD_HOSTS)),
	};
	// Without the access lists the map still works, it just can't tell who gets in
	const accessLists = useAccessLists(["items", "clients"], options(ACCESS_LISTS));

	const { data: proxy } = queries.proxy;
	const { data: redirection } = queries.redirection;
	const { data: stream } = queries.stream;
	const { data: dead } = queries.dead;

	const map = useMemo(() => {
		const lists = new Map<number, AccessList>();
		for (const list of accessLists.data ?? []) {
			if (list.id) {
				lists.set(list.id, list);
			}
		}
		return {
			lists,
			places: getPlaces([...lists.values()]),
			groups: buildGroups(
				{ proxy: proxy ?? [], redirection: redirection ?? [], stream: stream ?? [], dead: dead ?? [] },
				lists,
			),
		};
	}, [accessLists.data, proxy, redirection, stream, dead]);

	const types = Object.keys(queries) as HostType[];
	const failed = (type: LoadError["type"], { error, refetch }: { error: Error | null; refetch: () => void }) =>
		error ? [{ type, message: error.message, retry: () => refetch() }] : [];

	return {
		...map,
		isLoading: me.isLoading || accessLists.isLoading || types.some((type) => queries[type].isLoading),
		errors: [
			...failed("user", me),
			...failed("lists", accessLists),
			...types.flatMap((type) => failed(type, queries[type])),
		] as LoadError[],
		/** The kinds of host this user may add */
		canAdd: types.filter((type) => may(SECTIONS[type], MANAGE)),
	};
};
