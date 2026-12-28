import { useMemo } from "react";
import type { AccessList, AccessListExpansion, ProxyHost } from "src/api/backend";
import { usePermissions } from "src/features/usePermissions";
import { useAccessLists } from "src/hooks";
import { ACCESS_LISTS, VIEW } from "src/modules/Permissions";
import { splitNames } from "./lib/names";

/** Asked for in the same way everywhere, so the pages share what they loaded */
export const LIST_PARTS: AccessListExpansion[] = ["items", "clients", "owner"];

const NOTHING: AccessList[] = [];
const NO_HOSTS: ProxyHost[] = [];

/** The names people gave to addresses, and the access lists without them. Leave out the hosts when only names matter. */
export const useAddressNames = (hosts = NO_HOSTS) => {
	const { may } = usePermissions();
	const query = useAccessLists(LIST_PARTS, { enabled: may(ACCESS_LISTS, VIEW), retry: 1 });
	const split = useMemo(() => splitNames(query.data ?? NOTHING, hosts), [query.data, hosts]);
	return { ...split, query };
};
