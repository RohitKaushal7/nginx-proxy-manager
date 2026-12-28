import type { AccessList, ProxyHost } from "src/api/backend";
import { parseRange, type Range } from "./address";

/*
 * NPM has no place for names, so each one is an access list that allows just these addresses and that no host uses. The
 * end of its name tells them apart, and says what it is to someone who sees it in another interface.
 */
const MARK = " (address name)";

export interface NamedRange {
	address: string;
	range: Range;
}

export interface AddressName {
	/** Of the access list it is stored as */
	id: number;
	name: string;
	ranges: NamedRange[];
	/** A host uses it as a real access list, so that is what it has to be shown as */
	inUse: boolean;
	list: AccessList;
}

export const toStoredName = (name: string) => `${name}${MARK}`;

export const isStoredName = (name: string) => name.endsWith(MARK) && name.length > MARK.length;

/** What someone called it, also for the name of an ordinary list */
export const fromStoredName = (name: string) => (isStoredName(name) ? name.slice(0, -MARK.length) : name);

const isUsed = ({ id, proxyHostCount }: AccessList, hosts: ProxyHost[]) =>
	Number(proxyHostCount ?? 0) > 0 ||
	hosts.some((host) => host.accessListId === id || host.locations?.some((path) => path.accessListId === id));

/** Null for an ordinary access list, which includes one with the mark that does more than a name */
export const readName = (list: AccessList, hosts: ProxyHost[] = []): AddressName | null => {
	const { id, name, items, clients } = list;
	if (!id || !isStoredName(name) || !items || items.length || !clients?.length) {
		return null;
	}
	const ranges: NamedRange[] = [];
	for (const { address, directive } of clients) {
		const range = parseRange(address);
		if (!range || directive !== "allow") {
			return null;
		}
		ranges.push({ address, range });
	}
	return { id, name: fromStoredName(name), ranges, inUse: isUsed(list, hosts), list };
};

/** The access lists that guard something or could, and the names that are stored among them */
export const splitNames = (all: AccessList[], hosts: ProxyHost[]): { lists: AccessList[]; names: AddressName[] } => {
	const lists: AccessList[] = [];
	const names: AddressName[] = [];
	for (const list of all) {
		const name = readName(list, hosts);
		if (name) {
			names.push(name);
		}
		if (!name || name.inUse) {
			lists.push(list);
		}
	}
	return { lists, names: names.sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true })) };
};
