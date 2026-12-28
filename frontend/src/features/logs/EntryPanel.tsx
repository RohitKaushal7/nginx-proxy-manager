import { IconArrowRight } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { AuditLog } from "src/api/backend";
import { Button } from "src/components/ui/button";
import { LIST_PARTS } from "src/features/hosts/useAddressNames";
import { useAccessLists, useCertificates } from "src/hooks";
import { intl, parseDate, T } from "src/locale";
import { Pane } from "src/shell/Pane";
import { changesOf, linkOf, nameOf, type Summary, toJson } from "./lib/activity";
import { formatMoment } from "./lib/days";
import { fieldName, sentence, typeName } from "./objects";

interface Props {
	entry: AuditLog;
	/** Everything that is loaded, newest first, to compare with */
	all: AuditLog[];
	onClose: () => void;
}

const BLOCK =
	"wrap-anywhere max-h-60 overflow-y-auto whitespace-pre-wrap rounded-xl bg-up p-3 font-mono text-[12.5px] leading-relaxed";

/** One change: what it was before, and what it became */
export function EntryPanel({ entry, all, onClose }: Props) {
	const changes = changesOf(entry, all);
	const known = changes.filter(({ from, news }) => from || news);
	const others = changes.filter(({ from, news }) => !from && !news);
	const link = linkOf(entry, all);
	const time = parseDate(entry.createdOn);
	const isUpdate = entry.action === "updated";

	return (
		<Pane
			onClose={onClose}
			title={<span className="wrap-anywhere">{sentence(entry, <bdi key="name">{nameOf(entry, all)}</bdi>)}</span>}
			description={typeName(entry)}
			footer={
				link ? (
					<Button asChild>
						<Link to={link}>
							<T id="ui.activity.open" />
							<IconArrowRight size={16} aria-hidden="true" className="rtl:rotate-180" />
						</Link>
					</Button>
				) : null
			}
		>
			<p className="text-mute">{time ? formatMoment(time) : entry.createdOn}</p>
			{known.length ? (
				<Part title="ui.activity.changes">
					<ul className="grid gap-4">
						{known.map(({ field, from, to, news }) => (
							<li key={field}>
								<h4 className="mb-1 text-mute text-sm">{fieldName(field)}</h4>
								{news ? null : <Value value={from} old />}
								<Value value={to} />
							</li>
						))}
					</ul>
				</Part>
			) : null}
			{isUpdate && !known.length && !others.length ? (
				<p className="mt-6">
					<T id="ui.activity.same" />
				</p>
			) : null}
			{others.length ? (
				<Part title={isUpdate ? "ui.activity.sent" : "ui.activity.as-it-was"}>
					{isUpdate ? (
						<p className="-mt-1.5 mb-3 text-mute text-sm">
							<T id="ui.activity.sent.text" />
						</p>
					) : null}
					<dl className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
						{others.map(({ field, to }) => (
							<div key={field} className={to.kind === "code" ? "sm:col-span-2" : undefined}>
								<dt className="text-mute text-sm">{fieldName(field)}</dt>
								<dd>
									<Value value={to} />
								</dd>
							</div>
						))}
					</dl>
				</Part>
			) : null}
			<details className="mt-7">
				<summary className="cursor-pointer py-1 pointer-coarse:py-3 text-mute hover:text-text">
					<T id="ui.activity.json" />
				</summary>
				<pre dir="ltr" className={`${BLOCK} mt-2 max-h-none`}>
					{toJson(entry.meta, intl.formatMessage({ id: "ui.activity.hidden" }))}
				</pre>
			</details>
		</Pane>
	);
}

function Part({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="mt-6">
			<h3 className="mb-3 font-semibold text-lg tracking-[-0.015em]">
				<T id={title} />
			</h3>
			{children}
		</section>
	);
}

function Value({ value, old }: { value: Summary | null; old?: boolean }) {
	if (value?.kind === "code") {
		return (
			<pre dir="ltr" className={`${BLOCK} mt-1 ${old ? "text-mute" : ""}`}>
				{value.text}
			</pre>
		);
	}
	const text = (
		<>
			{value?.kind === "text" ? <bdi>{value.text}</bdi> : null}
			{value?.kind === "flag" ? <T id={value.on ? "ui.activity.on" : "ui.activity.off"} /> : null}
			{value?.kind === "ref" ? <Name {...value} /> : null}
			{!value || value.kind === "none" ? <T id="ui.activity.none" /> : null}
		</>
	);
	return old ? (
		<del className="wrap-anywhere block text-mute">{text}</del>
	) : (
		<ins className="wrap-anywhere block font-medium no-underline">{text}</ins>
	);
}

/** The name it has now, if it is still there */
function Name({ to, id }: { to: "access-list" | "certificate"; id: number }) {
	const lists = useAccessLists(LIST_PARTS, { enabled: to === "access-list" && id > 0, retry: 1 });
	const certificates = useCertificates(undefined, { enabled: to === "certificate" && id > 0, retry: 1 });
	if (!id) {
		return <T id={`ui.activity.${to}.none`} />;
	}
	const name =
		to === "access-list"
			? lists.data?.find((list) => list.id === id)?.name
			: certificates.data?.find((certificate) => certificate.id === id)?.niceName;
	return <bdi>{name ?? `#${id}`}</bdi>;
}
