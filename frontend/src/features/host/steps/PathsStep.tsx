import { IconArrowsSplit2, IconX } from "@tabler/icons-react";
import { useId, useState } from "react";
import type { AccessList, ProxyLocation } from "src/api/backend";
import { Button } from "src/components/ui/button";
import { Select } from "src/components/ui/select";
import { CodeArea } from "src/components/ui/textarea";
import { describeList } from "src/features/hosts/lib/groups";
import { intl, T } from "src/locale";
import { Destination } from "../Destination";
import { TextButton } from "../DomainsField";
import { LineInput } from "../LineInput";
import type { Problems } from "../lib/validate";
import { FieldProblem, Step } from "../Step";
import type { StepProps } from "./props";

interface Props extends StepProps {
	lists: Map<number, AccessList>;
	listNames: Map<number, string>;
	canConfigure: boolean;
	onAdd: () => void;
}

export function PathsStep(props: Props) {
	const { draft, onChange, problems, state, refused, lists, listNames, canConfigure, onAdd } = props;
	const { locations } = draft;

	const replace = (index: number, next: ProxyLocation[]) =>
		onChange({ locations: [...locations.slice(0, index), ...next, ...locations.slice(index + 1)] });

	return (
		<Step
			id="paths"
			icon={IconArrowsSplit2}
			state={state}
			refused={refused}
			title={<T id="ui.step.paths" />}
			text={<T id="ui.step.paths.text" />}
		>
			<ul className="mt-3.5 grid max-w-2xl gap-2.5">
				{locations.map((location, index) => (
					<PathCard
						key={index}
						value={location}
						prefix={`locations.${index}.`}
						problems={problems}
						lists={lists}
						listNames={listNames}
						canConfigure={canConfigure}
						onChange={(patch) => replace(index, [{ ...location, ...patch }])}
						onRemove={() => replace(index, [])}
					/>
				))}
			</ul>
			<Button className="mt-3 group-data-view-only/page:hidden" onClick={onAdd}>
				<T id="ui.step.extras.path.add" />
			</Button>
		</Step>
	);
}

interface CardProps {
	value: ProxyLocation;
	prefix: string;
	problems: Problems;
	lists: Map<number, AccessList>;
	listNames: Map<number, string>;
	canConfigure: boolean;
	onChange: (patch: Partial<ProxyLocation>) => void;
	onRemove: () => void;
}

/** A branch off the main line, with its own gate and destination */
function PathCard({ value, prefix, problems, lists, listNames, canConfigure, onChange, onRemove }: CardProps) {
	const id = useId();
	const [configuring, setConfiguring] = useState(false);
	const { path, advancedConfig, accessListId = 0 } = value;
	const problem = problems[`${prefix}path`];
	const tone = accessListId ? `var(--${describeList(lists.get(accessListId)).tone})` : undefined;

	return (
		<li
			style={tone ? ({ "--tone": tone } as React.CSSProperties) : undefined}
			className="relative min-w-0 rounded-2xl bg-up py-3 ps-5 pe-4 before:absolute before:inset-y-3 before:start-0 before:w-1 before:rounded-full before:bg-(--tone)"
		>
			<div className="flex items-start gap-2">
				<div className="min-w-0 flex-1">
					<LineInput
						value={path}
						placeholder="/api"
						data-field={`${prefix}path`}
						aria-label={intl.formatMessage({ id: "ui.step.paths.path" })}
						aria-invalid={problem ? true : undefined}
						aria-describedby={problem ? `${id}-path` : undefined}
						onChange={(e) => onChange({ path: e.target.value })}
					/>
					<FieldProblem id={`${id}-path`} problem={problem} />
				</div>
				<Button
					variant="ghost"
					size="icon"
					className="-me-2 group-data-view-only/page:hidden"
					aria-label={intl.formatMessage({ id: "ui.step.paths.remove" }, { path })}
					onClick={onRemove}
				>
					<IconX size={18} />
				</Button>
			</div>
			<div className="mt-2.5 grid items-start gap-x-6 gap-y-3 sm:grid-cols-2">
				<div className="min-w-0">
					<div className="mb-0.5 text-mute text-sm">
						<T id="ui.step.paths.to" />
					</div>
					<Destination
						className="text-lg"
						value={value}
						prefix={prefix}
						problems={problems}
						onChange={(patch) => onChange(patch as Partial<ProxyLocation>)}
					/>
				</div>
				<div className="min-w-0">
					<label htmlFor={`${id}-who`} className="mb-1 block text-mute text-sm">
						<T id="ui.step.paths.who" />
					</label>
					<Select
						id={`${id}-who`}
						className="bg-bg"
						options={[
							{ value: 0, label: intl.formatMessage({ id: "ui.step.paths.same" }) },
							...(accessListId && !listNames.has(accessListId)
								? [
										{
											value: accessListId,
											label: intl.formatMessage({ id: "ui.group.unnamed" }),
											tone: "mute",
										},
									]
								: []),
							...[...listNames].map(([listId, label]) => ({
								value: listId,
								label,
								tone: describeList(lists.get(listId)).tone,
							})),
						]}
						value={accessListId}
						onChange={(next) => onChange({ accessListId: next })}
					/>
				</div>
			</div>
			{canConfigure && (configuring || advancedConfig) ? (
				<CodeArea
					className="mt-3 min-h-20"
					aria-label={intl.formatMessage({ id: "ui.step.paths.config" }, { path })}
					value={advancedConfig}
					onChange={(e) => {
						setConfiguring(true);
						onChange({ advancedConfig: e.target.value });
					}}
				/>
			) : null}
			{canConfigure && !configuring && !advancedConfig ? (
				<TextButton
					aria-label={intl.formatMessage({ id: "ui.step.paths.config.add" }, { path })}
					onClick={() => setConfiguring(true)}
				>
					<T id="ui.step.extras.config.add" />
				</TextButton>
			) : null}
			{!canConfigure && advancedConfig ? (
				<p className="mt-2.5 text-mute text-sm">
					<T id="ui.step.paths.config.hidden" />
				</p>
			) : null}
		</li>
	);
}
