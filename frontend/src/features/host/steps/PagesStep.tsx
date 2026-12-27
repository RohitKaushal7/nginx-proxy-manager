import { IconArrowsSplit2, IconX } from "@tabler/icons-react";
import { useId } from "react";
import { Button } from "src/components/ui/button";
import type { PageAt } from "src/features/hosts/lib/page";
import { type Security, schemeOf } from "src/features/hosts/lib/url";
import { intl, T } from "src/locale";
import { ContentField } from "../ContentField";
import { LineInput } from "../LineInput";
import type { DeadDraft } from "../lib/dead";
import type { Problems } from "../lib/validate";
import { FieldProblem, Step } from "../Step";
import type { StepProps } from "./props";

interface Props extends StepProps<DeadDraft> {
	canEdit: boolean;
	/** The domain it's shown at in previews */
	domain: string;
	security: Security;
	onAdd: () => void;
}

/** Pages that only exist at one address */
export function PagesStep({ draft, onChange, problems, state, canEdit, domain, security, onAdd }: Props) {
	const { pages } = draft;
	const replace = (index: number, next: PageAt[]) =>
		onChange({ pages: [...pages.slice(0, index), ...next, ...pages.slice(index + 1)] });

	return (
		<Step
			id="paths"
			icon={IconArrowsSplit2}
			state={state}
			title={<T id="ui.step.pages" />}
			text={<T id="ui.step.pages.text" />}
		>
			<fieldset disabled={!canEdit} className="min-w-0">
				<ul className="mt-3.5 grid max-w-2xl gap-2.5">
					{pages.map((at, index) => (
						<PageCard
							key={index}
							value={at}
							prefix={`pages.${index}.`}
							problems={problems}
							canRemove={canEdit}
							domain={domain}
							security={security}
							onChange={(next) => replace(index, [next])}
							onRemove={() => replace(index, [])}
						/>
					))}
				</ul>
				{canEdit ? (
					<Button className="mt-3 group-data-view-only/page:hidden" onClick={onAdd}>
						<T id="ui.page.add" />
					</Button>
				) : null}
			</fieldset>
		</Step>
	);
}

interface CardProps {
	value: PageAt;
	prefix: string;
	problems: Problems;
	canRemove: boolean;
	domain: string;
	security: Security;
	onChange: (value: PageAt) => void;
	onRemove: () => void;
}

function PageCard({ value, prefix, problems, canRemove, domain, security, onChange, onRemove }: CardProps) {
	const id = useId();
	const { path } = value;
	const problem = problems[`${prefix}path`];

	return (
		<li className="relative min-w-0 rounded-2xl bg-up py-3 ps-5 pe-4 before:absolute before:inset-y-3 before:start-0 before:w-1 before:rounded-full before:bg-(--tone)">
			<div className="mb-3 flex items-start gap-2">
				<div className="min-w-0 flex-1">
					<LineInput
						value={path}
						placeholder="/hello"
						data-field={`${prefix}path`}
						aria-label={intl.formatMessage({ id: "ui.step.paths.path" })}
						aria-invalid={problem ? true : undefined}
						aria-describedby={problem ? id : undefined}
						onChange={(e) => onChange({ ...value, path: e.target.value })}
					/>
					<FieldProblem id={id} problem={problem} />
				</div>
				{canRemove ? (
					<Button
						variant="ghost"
						size="icon"
						className="-me-2 group-data-view-only/page:hidden"
						aria-label={intl.formatMessage({ id: "ui.step.paths.remove" }, { path })}
						onClick={onRemove}
					>
						<IconX size={18} />
					</Button>
				) : null}
			</div>
			<ContentField
				value={value}
				onChange={(content) => onChange({ ...content, path })}
				problems={problems}
				prefix={prefix}
				address={`${schemeOf(security)}://${domain}${path.startsWith("/") ? path : `/${path}`}`}
				security={security}
			/>
		</li>
	);
}
