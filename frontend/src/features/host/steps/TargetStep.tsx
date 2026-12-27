import { IconArrowForwardUp } from "@tabler/icons-react";
import { useId } from "react";
import { Select } from "src/components/ui/select";
import { intl, T } from "src/locale";
import { LineInput } from "../LineInput";
import { findLoop, REDIRECT_CODES, type RedirectDraft, readTarget } from "../lib/redirection";
import { Option, Options } from "../Option";
import { FieldProblem, Note, Step } from "../Step";
import type { StepProps } from "./props";

interface Props extends StepProps<RedirectDraft> {
	/** The draft as it would be saved */
	tidied: RedirectDraft;
	/** As it is saved */
	saved: RedirectDraft;
}

/** Where a redirect sends its visitors, and how */
export function TargetStep({ draft, onChange, problems, state, tidied, saved }: Props) {
	const id = useId();
	const problem = problems.forwardDomainName;
	const loop = findLoop(tidied);
	const codes = REDIRECT_CODES.includes(draft.forwardHttpCode)
		? REDIRECT_CODES
		: [...REDIRECT_CODES, draft.forwardHttpCode];
	const text = (name: string) => intl.formatMessage({ id: `ui.step.target.${name}` });

	return (
		<Step
			id="destination"
			last
			icon={IconArrowForwardUp}
			state={state}
			title={<T id="ui.step.target" />}
			text={<T id="ui.step.target.text" />}
		>
			<div dir="ltr" className="mt-2 flex max-w-full flex-wrap items-center rtl:justify-end">
				<Select
					variant="inline"
					className="-ms-2 me-0.5 text-lg"
					aria-label={intl.formatMessage({ id: "ui.destination.scheme" })}
					options={[
						{ value: "auto", label: text("auto"), hint: text("auto.text") },
						{ value: "http", label: "http://" },
						{ value: "https", label: "https://" },
					]}
					value={draft.forwardScheme}
					onChange={(forwardScheme) => onChange({ forwardScheme })}
				/>
				<LineInput
					value={draft.forwardDomainName}
					inputMode="url"
					placeholder="new.example.com"
					data-field="forwardDomainName"
					aria-label={text("domain")}
					aria-invalid={problem ? true : undefined}
					aria-describedby={problem ? id : undefined}
					onChange={(e) => onChange({ forwardDomainName: e.target.value })}
					onBlur={(e) => {
						const read = readTarget(e.target.value, draft.preservePath);
						if (e.target.value !== saved.forwardDomainName && read.forwardDomainName !== e.target.value) {
							onChange(read);
						}
					}}
				/>
			</div>
			<FieldProblem id={id} problem={problem} />
			{loop ? (
				<Note>
					<T id={`ui.step.target.loop${loop.sure ? "" : ".wildcard"}`} data={{ domain: loop.domain }} />
				</Note>
			) : null}
			<div className="mt-4 max-w-md">
				<label htmlFor={`${id}-code`} className="mb-1.5 block text-mute text-sm">
					<T id="ui.step.target.kind" />
				</label>
				<Select
					id={`${id}-code`}
					options={codes.map((code) => ({
						value: code,
						label: text(String(code)),
						hint: text(`${code}.text`),
					}))}
					value={draft.forwardHttpCode}
					aria-describedby={`${id}-about`}
					onChange={(forwardHttpCode) => onChange({ forwardHttpCode })}
				/>
				<p id={`${id}-about`} className="mt-1.5 text-mute text-sm">
					<T id={`ui.step.target.${draft.forwardHttpCode}.text`} />
				</p>
			</div>
			<Options>
				<Option
					title="ui.step.target.keep"
					text="ui.step.target.keep.text"
					checked={draft.preservePath}
					onChange={(preservePath) => onChange({ preservePath })}
				/>
			</Options>
		</Step>
	);
}
