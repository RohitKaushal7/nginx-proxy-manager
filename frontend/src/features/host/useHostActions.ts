import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
	createProxyHost,
	deleteProxyHost,
	getProxyHost,
	getProxyHosts,
	type ProxyHost,
	toggleProxyHost,
	updateProxyHost,
} from "src/api/backend";
import { type HostDraft, toPayload } from "./lib/draft";
import { HOST_EXPAND, type HostId } from "./useHostData";

/** What a new host takes along to its own page once it exists */
interface Handover {
	id: number;
	saved?: boolean;
	draft?: HostDraft;
	/** Why its certificate wasn't issued */
	error?: string;
}

// Not in the browser's history, because a draft can hold credentials for a DNS provider
let handover: Handover | null = null;

export const useHandover = (id: HostId): Handover | null => {
	const [mine] = useState(() => (handover?.id === id ? handover : null));
	useEffect(() => {
		handover = null;
	}, []);
	return mine;
};

const sameDomains = (a: string[], b: string[]) => [...a].sort().join() === [...b].sort().join();
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

interface Options {
	id: HostId;
	isAdmin: boolean;
	/** The hosts there were before a new one is added */
	hosts: ProxyHost[];
	/** Called before the page is left on purpose */
	onLeave: () => void;
}

/** Saving, turning off and deleting. Each reports a problem as text, or null when it worked. */
export const useHostActions = ({ id, isAdmin, hosts, onLeave }: Options) => {
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	const [busy, setBusy] = useState(false);

	const store = (host: ProxyHost) =>
		queryClient.setQueryData<ProxyHost>(["proxy-host", host.id], (old) => ({ ...old, ...host }));

	const refresh = () => {
		for (const key of ["proxy-hosts", "audit-logs", "host-report", "certificates"]) {
			queryClient.invalidateQueries({ queryKey: [key] });
		}
	};

	const goTo = (next: Handover) => {
		handover = next;
		onLeave();
		navigate(`/hosts/proxy/${next.id}`, { replace: true });
	};

	const run = async (action: () => Promise<void>): Promise<string | null> => {
		setBusy(true);
		try {
			await action();
			return null;
		} catch (error) {
			return messageOf(error);
		} finally {
			setBusy(false);
			refresh();
		}
	};

	const create = async (draft: HostDraft) => {
		let created: ProxyHost;
		try {
			created = await createProxyHost(toPayload(draft, isAdmin) as ProxyHost);
		} catch (error) {
			// NPM adds the host before it asks for the certificate, and keeps it when that fails
			const message = messageOf(error);
			const added =
				draft.certificateId === "new" && !/already in use/.test(message)
					? (await getProxyHosts(HOST_EXPAND).catch(() => [])).find(
							(host) =>
								sameDomains(host.domainNames, draft.domainNames) &&
								!hosts.some((known) => known.id === host.id),
						)
					: undefined;
			if (!added) {
				throw error;
			}
			store(added);
			goTo({ id: added.id, draft, error: message });
			return;
		}
		// The answer was read before nginx looked at the host
		const checked = await getProxyHost(created.id, HOST_EXPAND).catch(() => null);
		if (checked) {
			store(checked);
		}
		goTo({ id: created.id, saved: true });
	};

	return {
		busy,
		save: (draft: HostDraft) =>
			run(async () => {
				if (id === "new") {
					await create(draft);
				} else {
					store(await updateProxyHost({ id, ...toPayload(draft, isAdmin) } as ProxyHost));
				}
			}),
		toggle: (enabled: boolean) =>
			run(async () => {
				await toggleProxyHost(Number(id), enabled);
				store(await getProxyHost(Number(id), HOST_EXPAND));
			}),
		remove: () =>
			run(async () => {
				await deleteProxyHost(Number(id));
				onLeave();
				navigate("/", { replace: true });
			}),
	};
};
