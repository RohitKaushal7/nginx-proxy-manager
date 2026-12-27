import { useDeferredValue, useId } from "react";
import { Pills } from "src/components/ui/pills";
import { Select } from "src/components/ui/select";
import { CodeArea } from "src/components/ui/textarea";
import { PAGES_FOLDER, type PageContent } from "src/features/hosts/lib/page";
import type { Security } from "src/features/hosts/lib/url";
import { SecurityIcon } from "src/features/hosts/SecurityIcon";
import { intl, T } from "src/locale";
import { LineInput } from "./LineInput";
import { STARTER } from "./lib/dead";
import type { Problems } from "./lib/validate";
import { FieldProblem } from "./Step";

const STATUSES = [200, 404, 503];

interface Props {
	value: PageContent;
	onChange: (value: PageContent) => void;
	problems: Problems;
	/** Where to find the problems, such as "pages.0." */
	prefix: string;
	/** Whether "not found" is one of the choices */
	canBeMissing?: boolean;
	/** Where visitors see it, shown above the preview */
	address: string;
	security: Security;
}

/** Picks what nginx answers with: nothing, a page typed here, or files */
export function ContentField({ value, onChange, problems, prefix, canBeMissing, address, security }: Props) {
	const id = useId();
	const { kind, html, status, folder } = value;
	const kinds: PageContent["kind"][] = canBeMissing ? ["missing", "html", "folder"] : ["html", "folder"];
	const problem = (field: string) => problems[`${prefix}${field}`];
	const text = (name: string) => intl.formatMessage({ id: `ui.page.${name}` });

	return (
		<div>
			<Pills
				label={text("pick")}
				field={`${prefix}kind`}
				options={kinds.map((option) => ({ value: option, label: <T id={`ui.page.${option}`} /> }))}
				value={kind}
				invalid={!!problem("kind")}
				describedBy={`${id}-kind`}
				onChange={(next) => onChange({ ...value, kind: next, html: html || (next === "html" ? STARTER : "") })}
			/>
			<FieldProblem id={`${id}-kind`} problem={problem("kind")} />
			{kind === "html" ? (
				<div className="mt-4 grid max-w-2xl grid-cols-1 gap-4">
					<div>
						<label htmlFor={`${id}-html`} className="mb-1.5 block text-mute text-sm">
							<T id="ui.page.code" />
						</label>
						<CodeArea
							id={`${id}-html`}
							className="max-h-96 min-h-44 bg-up"
							data-field={`${prefix}html`}
							value={html}
							aria-invalid={problem("html") ? true : undefined}
							aria-describedby={`${id}-problem`}
							onChange={(e) => onChange({ ...value, html: e.target.value })}
						/>
						<FieldProblem id={`${id}-problem`} problem={problem("html")} />
					</div>
					<PagePreview html={html} address={address} security={security} />
					<div className="max-w-md">
						<label htmlFor={`${id}-status`} className="mb-1.5 block text-mute text-sm">
							<T id="ui.page.status" />
						</label>
						<Select
							id={`${id}-status`}
							options={(STATUSES.includes(status) ? STATUSES : [...STATUSES, status]).map((code) => ({
								value: code,
								label: STATUSES.includes(code) ? text(`status.${code}`) : String(code),
								hint: STATUSES.includes(code) ? text(`status.${code}.text`) : undefined,
							}))}
							value={status}
							onChange={(next) => onChange({ ...value, status: next })}
						/>
					</div>
				</div>
			) : null}
			{kind === "folder" ? (
				<div className="mt-3.5">
					<div dir="ltr" className="flex max-w-full flex-wrap items-baseline rtl:justify-end">
						<span className="text-lg text-mute">{PAGES_FOLDER}</span>
						<LineInput
							value={folder}
							placeholder="my-page"
							data-field={`${prefix}folder`}
							aria-label={text("folder.field")}
							aria-invalid={problem("folder") ? true : undefined}
							aria-describedby={`${id}-folder`}
							onChange={(e) => onChange({ ...value, folder: e.target.value })}
						/>
					</div>
					<div id={`${id}-folder`}>
						<FieldProblem id={`${id}-folder-problem`} problem={problem("folder")} />
						<p className="mt-2 max-w-[58ch] text-mute text-sm">
							<T id="ui.page.folder.text" />
						</p>
					</div>
				</div>
			) : null}
		</div>
	);
}

/** Loads images and styles from the site instead of from NPM, and keeps links from opening anything */
const forPreview = (html: string, address: string): string => {
	const own = /<base\s/i.test(html);
	const base = `<base${own ? "" : ` href="${address.replace(/"/g, "%22")}"`} target="_blank">`;
	// Anything before the doctype would change how browsers draw the page
	const [before = ""] = html.match(/^\s*(?:<!doctype[^>]*>)?\s*(?:<html[^>]*>)?\s*(?:<head[^>]*>)?/i) ?? [];
	return before + base + html.slice(before.length);
};

/** The page the way a visitor gets it. Kept apart from this one, so its scripts can't run. */
export function PagePreview({ html, address, security }: { html: string; address: string; security: Security }) {
	const shown = useDeferredValue(html);
	return (
		<div className="overflow-hidden rounded-2xl border bg-up">
			<div className="flex items-center gap-2 border-b px-3.5 py-2 text-sm">
				<SecurityIcon security={security} />
				<span dir="ltr" className="min-w-0 truncate text-mute">
					{address}
				</span>
				<span className="ms-auto shrink-0 text-mute">
					<T id="ui.page.preview" />
				</span>
			</div>
			<iframe
				title={intl.formatMessage({ id: "ui.page.preview" })}
				sandbox=""
				srcDoc={forPreview(shown, address)}
				// White or dark, like the empty page of a browser. Pages without a dark side stay white.
				className="block h-72 w-full bg-[Canvas]"
			/>
			<p className="border-t px-3.5 py-2 text-mute text-sm">
				<T id="ui.page.preview.text" />
			</p>
		</div>
	);
}
