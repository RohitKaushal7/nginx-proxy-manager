import { useId } from "react";
import { intl } from "src/locale";
import { LineInput } from "./LineInput";
import type { Problems } from "./lib/validate";
import { FieldProblem } from "./Step";

export interface DestinationValue {
	forwardScheme: string;
	forwardHost: string;
	forwardPort: number | "";
}

interface Props {
	value: DestinationValue;
	onChange: (patch: Partial<DestinationValue>) => void;
	problems: Problems;
	/** Where to find the problems, such as "locations.0." */
	prefix?: string;
	className?: string;
}

/** Protocol, host and port in one line, the way an address is written */
export function Destination({ value, onChange, problems, prefix = "", className }: Props) {
	const id = useId();
	const host = problems[`${prefix}forwardHost`];
	const port = problems[`${prefix}forwardPort`];
	const label = (name: string) => intl.formatMessage({ id: `ui.destination.${name}` });

	return (
		<div>
			<div dir="ltr" className="flex max-w-full flex-wrap items-center rtl:justify-end">
				<select
					aria-label={label("scheme")}
					value={value.forwardScheme}
					onChange={(e) => onChange({ forwardScheme: e.target.value })}
					className="field-sizing-content me-1 cursor-pointer appearance-none rounded-md bg-transparent py-1 text-lg text-mute transition-colors hover:text-text disabled:cursor-default"
				>
					<option value="http">http://</option>
					<option value="https">https://</option>
				</select>
				<LineInput
					className={className}
					value={value.forwardHost}
					placeholder={intl.formatMessage({ id: "ui.destination.host" }).toLowerCase()}
					data-field={`${prefix}forwardHost`}
					aria-label={label("host")}
					aria-invalid={host ? true : undefined}
					aria-describedby={host ? `${id}-host` : undefined}
					onChange={(e) => onChange({ forwardHost: e.target.value })}
				/>
				<span aria-hidden="true" className="px-0.5 text-[22px] text-mute">
					:
				</span>
				<LineInput
					className={className}
					value={value.forwardPort || ""}
					inputMode="numeric"
					maxLength={5}
					placeholder="80"
					data-field={`${prefix}forwardPort`}
					aria-label={label("port")}
					aria-invalid={port ? true : undefined}
					aria-describedby={port ? `${id}-port` : undefined}
					onChange={(e) => onChange({ forwardPort: Number(e.target.value.replace(/\D/g, "")) || "" })}
				/>
			</div>
			<FieldProblem id={`${id}-host`} problem={host} />
			<FieldProblem id={`${id}-port`} problem={port} />
		</div>
	);
}
