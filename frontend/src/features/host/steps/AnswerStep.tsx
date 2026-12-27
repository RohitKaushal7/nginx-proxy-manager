import { IconFile, IconFileUnknown, IconFolder } from "@tabler/icons-react";
import { Button } from "src/components/ui/button";
import { type Security, schemeOf } from "src/features/hosts/lib/url";
import { T } from "src/locale";
import { ContentField } from "../ContentField";
import type { DeadDraft } from "../lib/dead";
import { OptionRow, Options } from "../Option";
import { Note, Step } from "../Step";
import type { StepProps } from "./props";

const ICONS = { missing: IconFileUnknown, html: IconFile, folder: IconFolder };

interface Props extends StepProps<DeadDraft> {
	/** Pages are kept in nginx config, which only admins may change */
	canEdit: boolean;
	domain: string;
	security: Security;
	/** Missing once there are pages at addresses, which have a step of their own */
	onAddPage?: () => void;
}

/** What visitors of the domain see */
export function AnswerStep({ draft, onChange, problems, state, canEdit, domain, security, onAddPage }: Props) {
	const { kind } = draft.page;
	return (
		<Step
			id="destination"
			last
			icon={ICONS[kind]}
			state={state}
			title={<T id={`ui.step.answer.${kind}`} />}
			text={<T id={`ui.step.answer.${kind}.text`} />}
		>
			{canEdit ? null : (
				<Note>
					<T id="ui.page.admins" />
				</Note>
			)}
			<fieldset disabled={!canEdit} className="mt-3 min-w-0">
				<ContentField
					canBeMissing
					value={draft.page}
					onChange={(page) => onChange({ page })}
					problems={problems}
					prefix="page."
					address={`${schemeOf(security)}://${domain}`}
					security={security}
				/>
			</fieldset>
			{onAddPage ? (
				<Options>
					<OptionRow
						wide
						title="ui.step.pages.option"
						text="ui.step.pages.option.text"
						action={
							<Button className="group-data-view-only/page:hidden" onClick={onAddPage}>
								<T id="ui.page.add" />
							</Button>
						}
					/>
				</Options>
			) : null}
		</Step>
	);
}
