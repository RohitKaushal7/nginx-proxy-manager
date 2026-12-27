import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { type AccessList, getProxyHost, type ProxyHost, type ProxyHostExpansion } from "src/api/backend";
import { useAccessLists, useCertificates, useProxyHosts, useUser } from "src/hooks";
import { ACCESS_LISTS, CERTIFICATES, hasPermission, isAdmin, MANAGE, PROXY_HOSTS, VIEW } from "src/modules/Permissions";

export type HostId = number | "new";

export const HOST_EXPAND: ProxyHostExpansion[] = ["access_list", "certificate"];
const LIST_EXPAND: ProxyHostExpansion[] = ["access_list"];

/** What the page needs to show a host, limited to what the user may see */
export const useHostData = (id: HostId) => {
	const isNew = id === "new";
	const queryClient = useQueryClient();
	const me = useUser("me", { retry: 1 });
	const permissions = me.data?.permissions;
	const roles = me.data?.roles;
	const may = {
		manage: hasPermission(PROXY_HOSTS, MANAGE, permissions, roles),
		addLists: hasPermission(ACCESS_LISTS, MANAGE, permissions, roles),
		addCertificates: hasPermission(CERTIFICATES, MANAGE, permissions, roles),
		config: isAdmin(roles),
	};

	const host = useQuery<ProxyHost, Error>({
		queryKey: ["proxy-host", id],
		queryFn: () => getProxyHost(Number(id), HOST_EXPAND),
		enabled: !isNew,
		retry: 1,
		// The homepage already has most of it, so the page is there at once
		placeholderData: () =>
			queryClient
				.getQueryData<ProxyHost[]>(["proxy-hosts", { expand: LIST_EXPAND }])
				?.find((known) => known.id === id),
	});
	// Other hosts are only needed for suggestions, and to name one that is in the way
	const hosts = useProxyHosts(LIST_EXPAND, { enabled: isNew && may.manage, retry: 1 });
	const accessLists = useAccessLists(["items", "clients"], {
		enabled: hasPermission(ACCESS_LISTS, VIEW, permissions, roles),
		retry: 1,
	});
	const certificates = useCertificates(undefined, {
		enabled: hasPermission(CERTIFICATES, VIEW, permissions, roles),
		retry: 1,
	});

	const lists = useMemo(
		() => new Map((accessLists.data ?? []).map((list): [number, AccessList] => [Number(list.id), list])),
		[accessLists.data],
	);

	/** Names of the lists, also those whose rules this user can't see */
	const listNames = useMemo(() => {
		const names = new Map<number, string>();
		for (const list of [...(hosts.data ?? []), host.data].map((known) => known?.accessList)) {
			if (list?.id) {
				names.set(list.id, list.name);
			}
		}
		for (const [listId, { name }] of lists) {
			names.set(listId, name);
		}
		return new Map([...names].sort(([, a], [, b]) => a.localeCompare(b, "en", { numeric: true })));
	}, [hosts.data, host.data, lists]);

	return {
		may,
		host: host.data ?? null,
		hosts: hosts.data ?? [],
		lists,
		listNames,
		certificates: certificates.data ?? [],
		isLoading:
			me.isLoading ||
			accessLists.isLoading ||
			(isNew ? hosts.isLoading || certificates.isLoading : host.isLoading),
		// A failed refresh doesn't matter while there is something to show
		error: (me.data ? null : me.error) ?? (isNew || host.data ? null : host.error),
		listsError: accessLists.error,
		certificatesError: certificates.error,
		retry: () => {
			for (const query of [me, host, accessLists, certificates]) {
				if (query.error) {
					query.refetch();
				}
			}
		},
	};
};

export type HostData = ReturnType<typeof useHostData>;
