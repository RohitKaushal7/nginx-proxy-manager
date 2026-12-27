import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import type { AccessList, ProxyHost } from "src/api/backend";
import { useAccessLists, useCertificates, useUser } from "src/hooks";
import { ACCESS_LISTS, CERTIFICATES, hasPermission, isAdmin, MANAGE, VIEW } from "src/modules/Permissions";
import type { CertificateDraft } from "./lib/draft";
import type { AnyHost, Kind } from "./lib/kinds";

export type HostId = number | "new";

const usePermissions = () => {
	const me = useUser("me", { retry: 1 });
	const permissions = me.data?.permissions;
	const roles = me.data?.roles;
	return {
		me,
		roles,
		may: (section: Parameters<typeof hasPermission>[0], level: typeof MANAGE | typeof VIEW) =>
			hasPermission(section, level, permissions, roles),
	};
};

/** What the page needs to show a host, limited to what the user may see */
export const useHostData = <H extends AnyHost, D extends CertificateDraft>(kind: Kind<H, D>, id: HostId) => {
	const isNew = id === "new";
	const queryClient = useQueryClient();
	const { me, roles, may } = usePermissions();
	const canManage = may(kind.section, MANAGE);

	const host = useQuery<H, Error>({
		queryKey: [kind.key, id],
		queryFn: () => kind.get(Number(id)),
		enabled: !isNew,
		retry: 1,
		// The homepage already has most of it, so the page is there at once
		placeholderData: () => queryClient.getQueryData<H[]>(kind.listKey)?.find((known) => known.id === id) as any,
	});
	// The others are needed for suggestions, and to see whether a port is taken
	const needsOthers = isNew || kind.type === "stream";
	const hosts = useQuery<H[], Error>({
		queryKey: kind.listKey,
		queryFn: kind.list,
		staleTime: 60 * 1000,
		enabled: needsOthers && canManage,
		retry: 1,
	});
	const certificates = useCertificates(undefined, { enabled: may(CERTIFICATES, VIEW), retry: 1 });

	return {
		may: {
			manage: canManage,
			addCertificates: may(CERTIFICATES, MANAGE),
			config: isAdmin(roles),
		},
		host: host.data ?? null,
		hosts: hosts.data ?? [],
		/** Whether `hosts` can be relied on */
		hostsLoaded: hosts.data !== undefined,
		certificates: certificates.data ?? [],
		isLoading: me.isLoading || (isNew ? hosts.isLoading || certificates.isLoading : host.isLoading),
		// A failed refresh doesn't matter while there is something to show
		error: (me.data ? null : me.error) ?? (isNew || host.data ? null : host.error),
		certificatesError: certificates.error,
		retry: () => {
			for (const query of [me, host, certificates]) {
				if (query.error) {
					query.refetch();
				}
			}
		},
	};
};

export type HostData<H extends AnyHost> = Omit<
	ReturnType<typeof useHostData<H, CertificateDraft>>,
	"host" | "hosts"
> & {
	host: H | null;
	hosts: H[];
};

/** The access lists, which only proxy hosts have */
export const useLists = (host: ProxyHost | null, hosts: ProxyHost[]) => {
	const { may } = usePermissions();
	const accessLists = useAccessLists(["items", "clients"], { enabled: may(ACCESS_LISTS, VIEW), retry: 1 });

	const lists = useMemo(
		() => new Map((accessLists.data ?? []).map((list): [number, AccessList] => [Number(list.id), list])),
		[accessLists.data],
	);

	/** Names of the lists, also those whose rules this user can't see */
	const listNames = useMemo(() => {
		const names = new Map<number, string>();
		for (const list of [...hosts, host].map((known) => known?.accessList)) {
			if (list?.id) {
				names.set(list.id, list.name);
			}
		}
		for (const [listId, { name }] of lists) {
			names.set(listId, name);
		}
		return new Map([...names].sort(([, a], [, b]) => a.localeCompare(b, "en", { numeric: true })));
	}, [hosts, host, lists]);

	return {
		lists,
		listNames,
		canAdd: may(ACCESS_LISTS, MANAGE),
		isLoading: accessLists.isLoading,
		error: accessLists.error,
	};
};
