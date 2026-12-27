import { IconX } from "@tabler/icons-react";
import { useEffect, useId, useRef } from "react";
import { Button } from "src/components/ui/button";
import { intl, T } from "src/locale";
import { LineInput } from "./LineInput";
import { type Problem, readDomains } from "./lib/validate";
import { FieldProblem } from "./Step";

interface Props {
	value: string[];
	onChange: (value: string[]) => void;
	problem?: Problem;
}

/** One line per domain. Takes anything people paste, such as a full link or a list. */
export function DomainsField({ value, onChange, problem }: Props) {
	const id = useId();
	const list = useRef<HTMLUListElement>(null);
	const added = useRef(false);
	const domains = value.length ? value : [""];

	useEffect(() => {
		if (added.current) {
			added.current = false;
			list.current?.querySelector<HTMLInputElement>("li:last-of-type input")?.focus();
		}
	});

	const replace = (index: number, next: string[]) => {
		const all = [...domains.slice(0, index), ...next, ...domains.slice(index + 1)];
		onChange(all.length === 1 && !all[0] ? [] : all);
	};

	return (
		<div className="mt-2">
			<ul ref={list}>
				{domains.map((domain, index) => (
					<li key={index} className="group flex min-w-0 items-center gap-1">
						<LineInput
							value={domain}
							inputMode="url"
							placeholder="photos.example.com"
							data-field={index === 0 ? "domainNames" : undefined}
							aria-label={intl.formatMessage({ id: "ui.step.address.field" }, { number: index + 1 })}
							aria-invalid={problem ? true : undefined}
							aria-describedby={problem ? id : undefined}
							onChange={(e) => {
								const text = e.target.value;
								replace(index, /[\s,]/.test(text.trim()) ? readDomains(text) : [text]);
							}}
							onBlur={() => {
								const read = readDomains(domain);
								if (read.join() !== domain) {
									replace(index, read.length || domains.length === 1 ? read : []);
								}
							}}
						/>
						{domains.length > 1 ? (
							<Button
								variant="ghost"
								size="icon"
								className="group-data-view-only/page:hidden"
								aria-label={intl.formatMessage({ id: "ui.step.address.remove" }, { domain })}
								onClick={() => replace(index, [])}
							>
								<IconX size={17} />
							</Button>
						) : null}
					</li>
				))}
			</ul>
			<FieldProblem id={id} problem={problem} />
			<TextButton
				onClick={() => {
					added.current = true;
					onChange([...domains, ""]);
				}}
			>
				<T id="ui.step.address.add" />
			</TextButton>
		</div>
	);
}

/** Reveals or adds something small. Gone when the page can't be edited. */
export function TextButton(props: React.ComponentProps<"button">) {
	return (
		<button
			type="button"
			className="mt-2.5 py-1 text-mute pointer-coarse:mt-1 pointer-coarse:min-h-11 underline decoration-line underline-offset-3 transition-colors hover:text-text group-data-view-only/page:hidden"
			{...props}
		/>
	);
}
