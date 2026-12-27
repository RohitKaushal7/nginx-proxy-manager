import { IconBan, IconCornerUpRight, IconFileText, IconHeartHandshake, IconWorldQuestion } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useState } from "react";
import { type Setting, updateSetting } from "src/api/backend";
import { Button } from "src/components/ui/button";
import { LeaveGuard } from "src/components/ui/discard";
import { Pills } from "src/components/ui/pills";
import { CodeArea } from "src/components/ui/textarea";
import { useKeepFocus } from "src/components/ui/useKeepFocus";
import { PagePreview } from "src/features/host/ContentField";
import { LineInput } from "src/features/host/LineInput";
import { STARTER } from "src/features/host/lib/dead";
import { Option, Options } from "src/features/host/Option";
import { SaveBar } from "src/features/host/SaveBar";
import { FieldProblem, Step } from "src/features/host/Step";
import { usePermissions } from "src/features/usePermissions";
import { useSetting } from "src/hooks";
import { intl, T } from "src/locale";
import { isAdmin } from "src/modules/Permissions";
import { Loading, NoPermission } from "src/shell/Message";
import { LoadFailed, PageTitle, SplitPage } from "src/shell/SplitPage";
import {
	checkSite,
	SITE_KINDS,
	type SiteDraft,
	type SiteKind,
	tidySite,
	toSetting,
	toSiteDraft,
} from "./lib/defaultSite";
import { SettingsNav } from "./SettingsNav";

const ICONS: Record<SiteKind, typeof IconBan> = {
	congratulations: IconHeartHandshake,
	"404": IconWorldQuestion,
	"444": IconBan,
	redirect: IconCornerUpRight,
	html: IconFileText,
};

/** What visitors get at an address NPM doesn't know */
export default function DefaultSitePage() {
	const { me, roles } = usePermissions();
	const admin = isAdmin(roles);
	const { data, error, refetch, isLoading } = useSetting("default-site", { enabled: admin, retry: 1 });

	if (me.isLoading || isLoading) {
		return <Loading />;
	}
	if (!admin) {
		return <NoPermission />;
	}

	return (
		<SplitPage
			aside={
				<>
					<SettingsNav />
					<PageTitle title={<T id="ui.default-site.title" />}>
						<T id="ui.default-site.about" />
					</PageTitle>
				</>
			}
		>
			<div className="min-w-0 lg:pt-6">
				{error && !data ? (
					<LoadFailed
						title={<T id="ui.default-site.failed" />}
						message={error.message}
						retry={
							<Button onClick={() => refetch()}>
								<T id="ui.retry" />
							</Button>
						}
					/>
				) : null}
				{data ? <Editor setting={data} /> : null}
			</div>
		</SplitPage>
	);
}

/** Something to start with, that goes away again when it isn't used */
const startHtml = (kind: SiteKind, html: string, saved: string) =>
	kind === "html" ? html || STARTER : html === STARTER ? saved : html;

function Editor({ setting }: { setting: Setting }) {
	const id = useId();
	const queryClient = useQueryClient();
	const saved = toSiteDraft(setting);
	const [edits, setEdits] = useState<Partial<SiteDraft>>({});
	const [busy, setBusy] = useState(false);
	const [checking, setChecking] = useState(false);
	const [error, setError] = useState<{ message: string; refused: boolean } | null>(null);
	const [done, setDone] = useState(false);

	useKeepFocus(busy);

	const draft: SiteDraft = { ...saved, ...edits };
	const tidied = tidySite(draft);
	const dirty = JSON.stringify(toSetting(tidied)) !== JSON.stringify(toSetting(tidySite(saved)));
	const problem = checking ? checkSite(tidied) : null;
	const { kind } = draft;
	const Icon = ICONS[kind];

	useEffect(() => {
		if (done) {
			const timer = setTimeout(() => setDone(false), 2500);
			return () => clearTimeout(timer);
		}
	}, [done]);

	const change = (patch: Partial<SiteDraft>) => {
		setEdits({ ...edits, ...patch });
		setDone(false);
	};

	const save = async () => {
		setChecking(true);
		const found = checkSite(tidied);
		if (found) {
			document.getElementById(`${id}-${found === "html" ? "html" : "address"}`)?.focus();
			return;
		}
		setEdits(tidied);
		setBusy(true);
		setError(null);
		try {
			const result = await updateSetting(toSetting(tidied));
			queryClient.setQueryData(["setting", "default-site"], result);
			setEdits({});
			setChecking(false);
			setDone(true);
		} catch (failure) {
			// NPM answers with nothing at all when nginx doesn't accept it
			setError({ message: (failure as Error).message, refused: failure instanceof SyntaxError });
			// It keeps the setting then, but not the config
			queryClient.invalidateQueries({ queryKey: ["setting", "default-site"] });
		}
		setBusy(false);
	};

	return (
		<div style={{ "--tone": "var(--pub)" } as React.CSSProperties}>
			<fieldset disabled={busy} className="min-w-0">
				<Step
					id="visit"
					icon={IconWorldQuestion}
					title={<T id="ui.default-site.visit" />}
					text={<T id="ui.default-site.visit.text" />}
					state="passes"
				/>
				<Step
					id="answer"
					icon={Icon}
					title={<T id={`ui.default-site.${kind}.title`} />}
					text={<T id={`ui.default-site.${kind}.text`} />}
					state={kind === "444" ? "stops" : "passes"}
					last
				>
					<Pills<SiteKind>
						className="mt-4"
						label={intl.formatMessage({ id: "ui.default-site.pick" })}
						options={SITE_KINDS.map((value) => ({ value, label: <T id={`ui.default-site.${value}`} /> }))}
						value={kind}
						onChange={(next) => change({ kind: next, html: startHtml(next, draft.html, saved.html) })}
					/>
					{kind === "redirect" ? (
						<div className="mt-5">
							<LineInput
								id={`${id}-address`}
								type="url"
								placeholder="https://example.com"
								aria-label={intl.formatMessage({ id: "ui.default-site.address" })}
								aria-invalid={problem?.startsWith("address") || undefined}
								aria-describedby={`${id}-problem`}
								value={draft.address}
								onChange={(e) => change({ address: e.target.value })}
								onBlur={() => draft.address !== tidied.address && change({ address: tidied.address })}
							/>
							<Problem id={id} problem={problem} />
							<Options>
								<Option
									title="ui.default-site.keep"
									text="ui.default-site.keep.text"
									checked={draft.keepPath}
									onChange={(keepPath) => change({ keepPath })}
								/>
							</Options>
						</div>
					) : null}
					{kind === "html" ? (
						<div className="mt-5 grid max-w-2xl grid-cols-1 gap-4">
							<div>
								<label htmlFor={`${id}-html`} className="mb-1.5 block text-mute text-sm">
									<T id="ui.page.code" />
								</label>
								<CodeArea
									id={`${id}-html`}
									className="max-h-96 min-h-44 bg-up"
									value={draft.html}
									aria-invalid={problem === "html" || undefined}
									aria-describedby={`${id}-problem`}
									onChange={(e) => change({ html: e.target.value })}
								/>
								<Problem id={id} problem={problem} />
							</div>
							<PagePreview
								html={draft.html}
								address={`http://${intl.formatMessage({ id: "ui.default-site.example" })}/`}
								security="http"
							/>
						</div>
					) : null}
				</Step>
			</fieldset>
			<SaveBar
				// Still offers to save what nginx refused, because visitors don't get it
				mode={dirty || busy || error ? "changed" : done ? "saved" : null}
				busy={busy}
				error={
					error ? (
						<>
							<b className="block">
								<T id={error.refused ? "ui.default-site.refused" : "ui.save.failed"} />
							</b>
							{error.refused ? <T id="ui.default-site.refused.text" /> : error.message}
						</>
					) : null
				}
				onSave={save}
				onUndo={() => {
					setEdits({});
					setChecking(false);
					setError(null);
				}}
			/>
			{dirty || busy ? <LeaveGuard busy={busy} /> : null}
		</div>
	);
}

const Problem = ({ id, problem }: { id: string; problem: string | null }) => (
	<FieldProblem id={`${id}-problem`} problem={problem ? { id: `ui.default-site.problem.${problem}` } : undefined} />
);
