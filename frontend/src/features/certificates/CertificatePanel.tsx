import { IconCheck, IconDownload, IconRefresh, IconTrash } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { deleteCertificate, downloadCertificate } from "src/api/backend";
import { Button } from "src/components/ui/button";
import { Confirm } from "src/components/ui/confirm";
import { OptionRow, Options } from "src/features/host/Option";
import { Note } from "src/features/host/Step";
import { useDnsProviders } from "src/hooks";
import { intl, T } from "src/locale";
import { Pane } from "src/shell/Pane";
import { HostLinks } from "./HostRefs";
import { LifeBar, LifeText, Scale } from "./Life";
import { type CertificateItem, formatDay } from "./lib/certificates";
import type { Renewal } from "./useRenewals";

interface Props {
	item: CertificateItem;
	canManage: boolean;
	renewal?: Renewal;
	onRenew: () => void;
	onClose: () => void;
	onDeleted: () => void;
}

/** Everything about one certificate, and what can be done with it */
export function CertificatePanel({ item, canManage, renewal, onRenew, onClose, onDeleted }: Props) {
	const { id, name, names, kind, state, hosts, createdOn, owner } = item;
	const queryClient = useQueryClient();
	const [asking, setAsking] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<{ at: "download" | "delete"; message: string } | null>(null);
	const provider = useDnsProviders({ enabled: !!item.dnsProvider }).data?.find(
		(known) => known.id === item.dnsProvider,
	);

	const run = async (at: "download" | "delete", action: () => Promise<unknown>) => {
		setBusy(true);
		setError(null);
		try {
			await action();
		} catch (failure) {
			setError({ at, message: (failure as Error).message });
		} finally {
			setBusy(false);
		}
	};

	const remove = () => {
		setAsking(false);
		run("delete", async () => {
			await deleteCertificate(id);
			onDeleted();
			for (const key of ["certificates", "certificate", "audit-logs"]) {
				queryClient.invalidateQueries({ queryKey: [key] });
			}
		});
	};

	const renewing = renewal?.state === "busy";

	return (
		<Pane onClose={onClose} title={<bdi className="wrap-anywhere">{name}</bdi>}>
			{state === "empty" ? (
				<Note tone="bad">
					<T id="ui.cert.empty.long" />
				</Note>
			) : state === "pending" ? (
				<p className="mb-7">
					<T id="ui.cert.pending.long" />
				</p>
			) : (
				<div className="mt-1 mb-7">
					<LifeBar item={item} />
					<Scale className="mt-2 mb-3" />
					<p>
						<LifeText item={item} long />
					</p>
				</div>
			)}

			<Section title="ui.cert.covers">
				{names.length ? (
					<ul className="flex flex-wrap gap-1.5">
						{names.map((domain) => (
							<li key={domain} className="wrap-anywhere rounded-lg bg-up2 px-2.5 py-1" dir="ltr">
								{domain}
							</li>
						))}
					</ul>
				) : null}
				<p className="mt-2.5 text-mute text-sm">
					<T
						id={`ui.cert.about.${kind}`}
						data={{
							provider:
								provider?.name ?? item.dnsProvider ?? intl.formatMessage({ id: "ui.cert.provider" }),
						}}
					/>
				</p>
			</Section>

			<Section title="ui.cert.used-by">
				{hosts.length ? (
					<HostLinks hosts={hosts} />
				) : (
					<p className="text-mute">
						<T id="ui.cert.used-by.none" />
					</p>
				)}
			</Section>

			{canManage && state !== "pending" ? (
				<Options>
					{kind === "own" || state === "empty" ? null : (
						<OptionRow
							title="ui.cert.renew"
							text="ui.cert.renew.text"
							wide
							action={
								<Button disabled={renewing || busy} onClick={onRenew}>
									<IconRefresh
										size={16}
										aria-hidden="true"
										className={renewing ? "animate-spin" : undefined}
									/>
									<T id={renewing ? "ui.cert.renewing" : "action.renew"} />
								</Button>
							}
						>
							{renewal?.state === "failed" ? <Failure>{renewal.error}</Failure> : null}
							<p role="status">
								{renewal?.state === "done" ? (
									<span className="mt-2 flex items-center gap-1.5 font-semibold text-ok">
										<IconCheck size={17} aria-hidden="true" />
										<T id="ui.cert.renewed" />
									</span>
								) : null}
							</p>
						</OptionRow>
					)}
					{kind === "own" || state === "empty" ? null : (
						<OptionRow
							title="ui.cert.download"
							text="ui.cert.download.text"
							wide
							action={
								<Button disabled={busy} onClick={() => run("download", () => downloadCertificate(id))}>
									<IconDownload size={16} aria-hidden="true" />
									<T id="action.download" />
								</Button>
							}
						>
							{error?.at === "download" ? <Failure>{error.message}</Failure> : null}
						</OptionRow>
					)}
					<OptionRow
						title="ui.cert.delete"
						text={hosts.length ? "ui.cert.delete.used" : `ui.cert.delete.${kind === "own" ? "own" : "le"}`}
						wide
						action={
							<Button
								disabled={busy || renewing || hosts.length > 0}
								className="text-bad"
								onClick={() => setAsking(true)}
							>
								<IconTrash size={16} aria-hidden="true" />
								<T id="action.delete" />
							</Button>
						}
					>
						{error?.at === "delete" ? <Failure>{error.message}</Failure> : null}
					</OptionRow>
				</Options>
			) : null}

			<p className="mt-5 text-mute text-sm">
				<T
					id={owner ? "ui.cert.added.by" : "ui.cert.added"}
					data={{ date: formatDay(createdOn), name: owner?.name ?? "" }}
				/>
			</p>

			<Confirm
				open={asking}
				title={<T id="ui.host.delete" data={{ name }} />}
				confirm={<T id="action.delete" />}
				cancel={<T id="cancel" />}
				onConfirm={remove}
				onCancel={() => setAsking(false)}
			>
				<T id="ui.cert.delete.text" />
			</Confirm>
		</Pane>
	);
}

function Section({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="mb-6">
			<h3 className="mb-2 font-semibold text-lg tracking-[-0.015em]">
				<T id={title} />
			</h3>
			{children}
		</section>
	);
}

function Failure({ children }: { children: ReactNode }) {
	return (
		<div role="alert">
			<Note tone="bad">{children}</Note>
		</div>
	);
}
