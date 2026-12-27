import { IconForms, IconLoader2 } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { AccessList, ProxyHost } from "src/api/backend";
import { Button } from "src/components/ui/button";
import { Confirm } from "src/components/ui/confirm";
import { type HostDraft, hasLoginConflict, loginListsOf } from "src/features/host/lib/draft";
import { proxy } from "src/features/host/lib/kinds";
import { Note } from "src/features/host/Step";
import { readLoginPage } from "src/features/hosts/lib/loginPage";
import { getLocale, T } from "src/locale";

const hasPage = (host: ProxyHost) => readLoginPage(host.advancedConfig ?? "").loginPage;

type Outcome = "done" | "conflict" | "refused";

/** Turns it on for one host. When nginx refuses that, the host gets back what it had, so it stays reachable. */
const turnOn = async (id: number, lists: Map<number, AccessList>): Promise<Outcome> => {
	const before = proxy.toDraft(await proxy.get(id));
	if (hasLoginConflict(before) || !loginListsOf(before, lists).length) {
		return "conflict";
	}
	const store = async (draft: HostDraft) => {
		await proxy.update({ id, ...proxy.toPayload(draft, true, lists) });
		// nginx looks at it after the answer was made
		const { enabled, meta } = await proxy.get(id);
		return !enabled || meta?.nginxOnline === true;
	};
	try {
		if (await store({ ...before, loginPage: true, cachingEnabled: false })) {
			return "done";
		}
	} catch (error) {
		// NPM can store a host and fail later on
		await store(before).catch(() => {});
		throw error;
	}
	await store(before);
	return "refused";
};

interface Props {
	hosts: ProxyHost[];
	lists: Map<number, AccessList>;
	canEdit: boolean;
}

interface Trouble {
	/** Hosts with nginx config of their own that does the same */
	conflicts: string[];
	/** Where it stopped, and the message if there is one */
	stopped?: { host: string; message: string };
}

/** How many hosts of a list ask with a page instead of the popup of the browser, and a way to change all */
export function LoginPages({ hosts, lists, canEdit }: Props) {
	const queryClient = useQueryClient();
	const [asking, setAsking] = useState(false);
	const [done, setDone] = useState<number | null>(null);
	const [trouble, setTrouble] = useState<Trouble>({ conflicts: [] });
	const missing = hosts.filter((host) => !hasPage(host));
	const busy = done !== null;

	const turnAllOn = async () => {
		setAsking(false);
		const found: Trouble = { conflicts: [] };
		setTrouble(found);
		// One after the other, because nginx reloads for each of them. The first refusal ends it.
		for (const [index, { id, domainNames }] of missing.entries()) {
			setDone(index + 1);
			try {
				const outcome = await turnOn(id, lists);
				if (outcome === "conflict") {
					found.conflicts.push(domainNames[0]);
				} else if (outcome === "refused") {
					found.stopped = { host: domainNames[0], message: "" };
				}
			} catch (error) {
				found.stopped = { host: domainNames[0], message: (error as Error).message };
			}
			if (found.stopped) {
				break;
			}
		}
		await queryClient.invalidateQueries({ queryKey: ["proxy-hosts"] });
		for (const key of ["proxy-host", "audit-logs", "host-report"]) {
			queryClient.invalidateQueries({ queryKey: [key] });
		}
		setTrouble(found);
		setDone(null);
	};

	return (
		<div>
			<div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
				<p className="flex min-w-0 items-center gap-2" role="status">
					{busy ? (
						<IconLoader2 size={17} aria-hidden="true" className="shrink-0 animate-spin" />
					) : (
						<IconForms size={17} aria-hidden="true" className="shrink-0 text-mute" />
					)}
					{busy ? (
						<T id="ui.login-page.busy" data={{ done, total: missing.length }} />
					) : (
						<T
							id="ui.login-page.count"
							data={{ count: hosts.length - missing.length, total: hosts.length }}
						/>
					)}
				</p>
				{canEdit && missing.length && !busy ? (
					<Button
						className="h-8.5 bg-(--tone)/12 px-3 text-sm hover:bg-(--tone)/22"
						onClick={() => setAsking(true)}
					>
						<T id="ui.login-page.all" data={{ count: missing.length }} />
					</Button>
				) : null}
			</div>
			{trouble.conflicts.length || trouble.stopped ? (
				<div role="alert">
					{trouble.stopped ? (
						<Note tone="bad">
							<T id="ui.login-page.stopped" data={{ host: trouble.stopped.host }} />{" "}
							{trouble.stopped.message}
						</Note>
					) : null}
					{trouble.conflicts.length ? (
						<Note>
							<T
								id="ui.login-page.conflicts"
								data={{
									hosts: new Intl.ListFormat(getLocale(), { type: "conjunction" }).format(
										trouble.conflicts,
									),
								}}
							/>
						</Note>
					) : null}
				</div>
			) : null}
			<Confirm
				open={asking}
				title={<T id="ui.login-page.ask" data={{ count: missing.length }} />}
				confirm={<T id="ui.host.turn-on" />}
				cancel={<T id="cancel" />}
				harmless
				onConfirm={turnAllOn}
				onCancel={() => setAsking(false)}
			>
				<T id="ui.login-page.ask.text" />
			</Confirm>
		</div>
	);
}
