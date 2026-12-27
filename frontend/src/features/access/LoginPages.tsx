import { IconForms, IconLoader2 } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { ProxyHost } from "src/api/backend";
import { Button } from "src/components/ui/button";
import { Confirm } from "src/components/ui/confirm";
import { loginListOf } from "src/features/host/lib/draft";
import { proxy } from "src/features/host/lib/kinds";
import { Note } from "src/features/host/Step";
import { conflictsWithLoginPage, readLoginPage } from "src/features/hosts/lib/loginPage";
import { getLocale, T } from "src/locale";

const hasPage = (host: ProxyHost) => readLoginPage(host.advancedConfig ?? "").loginPage;

/** Turns it on for one host and gives back its name if that didn't work */
const turnOn = async ({ id, domainNames }: ProxyHost): Promise<string | null> => {
	try {
		const draft = { ...proxy.toDraft(await proxy.get(id)), loginPage: true };
		if (conflictsWithLoginPage(draft.advancedConfig) || !loginListOf(draft)) {
			return domainNames[0];
		}
		await proxy.update({ id, ...proxy.toPayload(draft, true) });
		// nginx looks at it after the answer was made
		const { enabled, meta } = await proxy.get(id);
		return enabled && meta?.nginxOnline !== true ? domainNames[0] : null;
	} catch {
		return domainNames[0];
	}
};

/** How many hosts of a list ask with a page instead of the popup of the browser, and a way to change all */
export function LoginPages({ hosts, canEdit }: { hosts: ProxyHost[]; canEdit: boolean }) {
	const queryClient = useQueryClient();
	const [asking, setAsking] = useState(false);
	const [done, setDone] = useState<number | null>(null);
	const [failed, setFailed] = useState<string[]>([]);
	const missing = hosts.filter((host) => !hasPage(host));
	const busy = done !== null;

	const turnAllOn = async () => {
		setAsking(false);
		setFailed([]);
		const names: string[] = [];
		// One after the other, because nginx reloads for each of them
		for (const [index, host] of missing.entries()) {
			setDone(index + 1);
			const name = await turnOn(host);
			if (name) {
				names.push(name);
			}
		}
		await queryClient.invalidateQueries({ queryKey: ["proxy-hosts"] });
		for (const key of ["proxy-host", "audit-logs", "host-report"]) {
			queryClient.invalidateQueries({ queryKey: [key] });
		}
		setFailed(names);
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
			{failed.length ? (
				<div role="alert">
					<Note tone="bad">
						<T
							id="ui.login-page.failed"
							data={{
								hosts: new Intl.ListFormat(getLocale(), { type: "conjunction" }).format(failed),
							}}
						/>
					</Note>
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
