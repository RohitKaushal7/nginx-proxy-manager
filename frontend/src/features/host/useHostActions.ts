import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { type ChosenIcon, withIcon } from "src/features/hosts/lib/appIcon";
import { type CertificateDraft, withoutRequest } from "./lib/draft";
import type { AnyHost, Kind } from "./lib/kinds";
import type { HostId } from "./useHostData";

/** What a new host takes along to its own page once it exists */
interface Handover<D> {
	/** Type and id, since each type counts on its own */
	to: string;
	saved?: boolean;
	draft?: D;
	/** What went wrong after it was added */
	error?: string;
	step?: "certificate" | "setup";
}

// Not in the browser's history, because a draft can hold credentials for a DNS provider
let handover: Handover<any> | null = null;

export const useHandover = <D>(type: string, id: HostId): Handover<D> | null => {
	const [mine] = useState(() => (handover?.to === `${type}/${id}` ? (handover as Handover<D>) : null));
	useEffect(() => {
		handover = null;
	}, []);
	return mine;
};

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

interface Options<H extends AnyHost, D extends CertificateDraft> {
	kind: Kind<H, D>;
	id: HostId;
	isAdmin: boolean;
	/** The hosts there were before a new one is added. Null when they never loaded. */
	hosts: H[] | null;
	/** Called before the page is left on purpose */
	onLeave: () => void;
}

/** `host` is what the server has now, also when only a part of it worked */
interface Saved<H> {
	error: string | null;
	host: H | null;
}

/** Someone else changed the same thing, so nothing was saved */
export const CLASH = "clash";

/** Saving, turning off and deleting. Each reports a problem as text, or null when it worked. */
export const useHostActions = <H extends AnyHost, D extends CertificateDraft>(options: Options<H, D>) => {
	const { kind, id, isAdmin, hosts, onLeave } = options;
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	const [busy, setBusy] = useState(false);

	// Someone who left in the meantime isn't pulled back
	const here = useRef(true);
	useEffect(() => {
		here.current = true;
		return () => {
			here.current = false;
		};
	}, []);

	const store = (host: H) => queryClient.setQueryData<any>([kind.key, host.id], (old: H) => ({ ...old, ...host }));

	const refresh = () => {
		for (const key of [kind.listKey[0], "audit-logs", "host-report", "certificates"]) {
			queryClient.invalidateQueries({ queryKey: [key] });
		}
	};

	const goTo = (hostId: number, next: Omit<Handover<D>, "to">) => {
		if (!here.current) {
			return;
		}
		handover = { ...next, to: `${kind.type}/${hostId}` };
		onLeave();
		navigate(`/hosts/${kind.type}/${hostId}`, { replace: true });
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

	const create = async (draft: D) => {
		let created: H;
		try {
			created = await kind.create(kind.toPayload(draft, isAdmin));
		} catch (error) {
			// NPM keeps the host when something fails after adding it, such as the request for its certificate
			const message = messageOf(error);
			const added =
				/already in use/.test(message) || !hosts
					? undefined
					: (await kind.list().catch(() => [])).find(
							(host) => kind.isFrom(host, draft) && !hosts.some((known) => known.id === host.id),
						);
			if (!added) {
				throw error;
			}
			store(added);
			const noCertificate = draft.certificateId === "new" && !added.certificateId;
			goTo(added.id, {
				error: message,
				step: noCertificate ? "certificate" : "setup",
				// With a certificate already issued, asking for another one would be a waste
				draft:
					noCertificate && kind.canRequestLater
						? draft
						: { ...draft, certificateId: added.certificateId || 0, meta: withoutRequest(added.meta) },
			});
			return;
		}
		// The answer was read before nginx looked at the host
		const checked = await kind.get(created.id).catch(() => null);
		if (checked) {
			store(checked);
		}
		goTo(created.id, { saved: true });
	};

	/** `merge` puts the changes on top of what the server has at that moment, or gives null when they don't fit it */
	const update = async (merge: (now: H) => D | null): Promise<Saved<H>> => {
		let host: H | null = null;
		const error = await run(async () => {
			const now = await kind.get(Number(id));
			const draft = merge(now);
			if (!draft) {
				store(now);
				throw new Error(CLASH);
			}
			try {
				host = await kind.update({ id, ...kind.toPayload(draft, isAdmin) });
			} catch (failure) {
				// It can be stored although nginx wasn't set up
				host = await kind.get(Number(id)).catch(() => null);
				throw failure;
			} finally {
				if (host) {
					store(host);
				}
			}
		});
		return { error, host };
	};

	return {
		busy,
		create: (draft: D) => run(() => create(draft)),
		update,
		toggle: (enabled: boolean) =>
			run(async () => {
				await kind.toggle(Number(id), enabled);
				store(await kind.get(Number(id)));
			}),
		/** Right away, because it has nothing to do with how the host works. What is being edited stays as it is. */
		setIcon: async (icon: ChosenIcon): Promise<string | null> => {
			try {
				const { meta } = await kind.get(Number(id));
				await kind.update({ id, meta: withIcon(meta, icon) });
				store(await kind.get(Number(id)));
				return null;
			} catch (error) {
				return messageOf(error);
			} finally {
				refresh();
			}
		},
		remove: () =>
			run(async () => {
				await kind.remove(Number(id));
				if (here.current) {
					onLeave();
					navigate("/", { replace: true });
				}
			}),
	};
};
