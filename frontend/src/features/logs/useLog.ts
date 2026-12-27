import { useQuery } from "@tanstack/react-query";
import { getLogTail, getProxyHostLogs, type LogChannel, type LogTail } from "src/api/backend";
import type { Source } from "./lib/sources";

const LIVE_EVERY = 5000;

interface Options {
	source: Source;
	channel: LogChannel;
	lines: number;
	/** Keeps looking for new lines while the page is in view */
	live: boolean;
	isAdmin: boolean;
}

const load = async ({ source, channel, lines, isAdmin }: Omit<Options, "live">): Promise<Partial<LogTail>> => {
	if (!("hostId" in source)) {
		return getLogTail({ type: source.id, lines });
	}
	const { hostType, hostId } = source;
	if (isAdmin) {
		return getLogTail({ type: "host", hostType, hostId, channel, lines });
	}
	// The only log that isn't just for admins
	const { logs } = await getProxyHostLogs(hostId, channel);
	const all = logs.split("\n").filter(Boolean);
	return { lines: all.slice(-lines) };
};

export const useLog = ({ live, ...options }: Options) => {
	const { source, channel, lines } = options;
	return useQuery<Partial<LogTail>, Error>({
		queryKey: ["log-tail", source.id, channel, lines],
		queryFn: () => load(options),
		refetchInterval: live ? LIVE_EVERY : false,
		retry: 1,
		// More or fewer lines of the same log can replace each other in place
		placeholderData: (previous, query) =>
			query?.queryKey[1] === source.id && query?.queryKey[2] === channel ? previous : undefined,
	});
};
