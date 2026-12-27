import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "src/components/ui/button";
import { FindAndAdd } from "src/components/ui/find-and-add";
import { Note } from "src/features/host/Step";
import { usePermissions } from "src/features/usePermissions";
import { useCertificates } from "src/hooks";
import { cn } from "src/lib/utils";
import { intl, T } from "src/locale";
import { CERTIFICATES, MANAGE, VIEW } from "src/modules/Permissions";
import { Loading, NoPermission } from "src/shell/Message";
import { LoadFailed, PageTitle, SplitPage } from "src/shell/SplitPage";
import { AddPanel } from "./AddPanel";
import { CertificatePanel } from "./CertificatePanel";
import { CertificateRow, COLUMNS } from "./CertificateRow";
import { Scale } from "./Life";
import { type CertificateItem, formatDay, needsFix, toItems } from "./lib/certificates";
import { useRenewals } from "./useRenewals";

/** Every certificate on a line of the next three months, the most urgent first */
export default function CertificatesPage() {
	const { id } = useParams();
	const navigate = useNavigate();
	const { me, may } = usePermissions();
	const { data, error, isLoading, refetch } = useCertificates(
		["owner", "proxy_hosts", "redirection_hosts", "dead_hosts", "streams"],
		{ retry: 1 },
	);
	const { renewals, renew } = useRenewals();
	const [query, setQuery] = useState("");

	if (isLoading || me.isLoading) {
		return <Loading />;
	}

	if (me.data && !may(CERTIFICATES, VIEW)) {
		return <NoPermission />;
	}

	const canManage = may(CERTIFICATES, MANAGE);
	const items = toItems(data ?? []);
	const text = query.trim().toLowerCase();
	const shown = items.filter((item) => item.search.includes(text));
	const chosen = items.find((item) => item.id === Number(id));
	const goTo = (path: string) => navigate(path, { replace: true, preventScrollReset: true });
	const close = () => goTo("/certificates");

	return (
		<SplitPage
			glow="ok"
			aside={
				<>
					<PageTitle title={<Title items={items} failed={!data} />}>
						<Summary items={items} />
					</PageTitle>
					{items.length || canManage ? (
						<FindAndAdd
							value={query}
							onChange={setQuery}
							label={intl.formatMessage({ id: "ui.cert.find" })}
							add={canManage ? { to: "/certificates/new", label: <T id="action.add" /> } : undefined}
						/>
					) : null}
				</>
			}
		>
			<div className="@container min-w-0 lg:pt-6">
				{error ? (
					<LoadFailed
						title={<T id="ui.error.certificates" />}
						message={error.message}
						retry={
							<Button onClick={() => refetch()}>
								<T id="ui.retry" />
							</Button>
						}
					/>
				) : null}
				{data && id && id !== "new" && !chosen ? (
					<div role="alert" className="mb-4">
						<Note>
							<T id="ui.cert.unknown" />
						</Note>
					</div>
				) : null}
				{shown.length ? (
					<>
						<div className={cn("grid gap-x-5 px-3 pb-1", COLUMNS)}>
							<Scale className="@2xl:col-start-2" />
						</div>
						<ul className="grid gap-0.5">
							{shown.map((item) => (
								<li key={item.id}>
									<CertificateRow item={item} renewing={renewals[item.id]?.state === "busy"} />
								</li>
							))}
						</ul>
					</>
				) : null}
				{data && !items.length ? (
					<p className="py-2 text-lg text-mute">
						<T id={canManage ? "ui.cert.none.add" : "ui.cert.none"} />
					</p>
				) : null}
				{items.length && !shown.length ? (
					<p className="py-6 text-lg text-mute">
						<T id="ui.cert.nothing" />
					</p>
				) : null}
			</div>
			{canManage && id === "new" ? (
				<AddPanel onClose={close} onAdded={(added) => goTo(`/certificates/${added}`)} />
			) : null}
			{chosen ? (
				<CertificatePanel
					key={chosen.id}
					item={chosen}
					canManage={canManage}
					renewal={renewals[chosen.id]}
					onRenew={() => renew(chosen.id)}
					onClose={close}
				/>
			) : null}
		</SplitPage>
	);
}

function Title({ items, failed }: { items: CertificateItem[]; failed: boolean }) {
	const broken = items.filter(needsFix).length;
	if (failed) {
		return <T id="ui.error.certificates" />;
	}
	if (!items.length) {
		return <T id="ui.cert.title.empty" />;
	}
	return <T id={broken ? "ui.cert.title.broken" : "ui.cert.title"} data={{ broken, total: items.length }} />;
}

/** What comes next, and how it works */
function Summary({ items }: { items: CertificateItem[] }) {
	const soon = items.filter(({ state }) => state === "soon").length;
	const [next] = items.filter(({ state, renews }) => state === "fine" && renews).sort((a, b) => a.days - b.days);
	return (
		<>
			{soon ? (
				<span className="font-semibold text-text">
					<T id="ui.cert.summary.soon" data={{ count: soon }} />{" "}
				</span>
			) : null}
			{next?.renews ? (
				<T id="ui.cert.summary.next" data={{ name: next.name, date: formatDay(next.renews) }} />
			) : (
				<T id="ui.cert.about" />
			)}
		</>
	);
}
