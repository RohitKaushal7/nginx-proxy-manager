import { IconAdjustmentsHorizontal } from "@tabler/icons-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "src/components/ui/button";
import { CodeArea } from "src/components/ui/textarea";
import { T } from "src/locale";
import type { SiteDraft } from "../lib/draft";
import { Option, OptionRow, Options } from "../Option";
import { Step } from "../Step";
import type { StepProps } from "./props";

interface Props extends StepProps {
	canConfigure: boolean;
	/** Missing once there are custom paths, which have a step of their own */
	onAddPath?: () => void;
	/** Visitors sign in on a page */
	hasLoginPage: boolean;
}

export function ExtrasStep({ draft, onChange, state, refused, canConfigure, onAddPath, hasLoginPage }: Props) {
	return (
		<Step
			id="extras"
			icon={IconAdjustmentsHorizontal}
			state={state}
			refused={refused}
			title={<T id="ui.step.extras" />}
			text={<T id="ui.step.extras.text" />}
		>
			<Options>
				<Option
					title="ui.step.extras.websockets"
					text="ui.step.extras.websockets.text"
					checked={draft.allowWebsocketUpgrade}
					onChange={(allowWebsocketUpgrade) => onChange({ allowWebsocketUpgrade })}
				/>
				<Option
					title="ui.step.extras.cache"
					text="ui.step.extras.cache.text"
					checked={draft.cachingEnabled}
					onChange={(cachingEnabled) => onChange({ cachingEnabled })}
					needs={hasLoginPage && !draft.cachingEnabled && "ui.login-page.cache"}
				/>
				{onAddPath ? (
					<OptionRow
						wide
						title="ui.step.extras.path"
						text="ui.step.extras.path.text"
						action={
							<Button className="group-data-view-only/page:hidden" onClick={onAddPath}>
								<T id="ui.step.extras.path.add" />
							</Button>
						}
					/>
				) : null}
				{canConfigure ? (
					<ConfigRow
						value={draft.advancedConfig}
						onChange={(advancedConfig) => onChange({ advancedConfig })}
					/>
				) : null}
			</Options>
		</Step>
	);
}

/** The step of hosts that have no other extras */
export function ConfigStep({ draft, onChange, state, refused }: StepProps<Pick<SiteDraft, "advancedConfig">>) {
	return (
		<Step
			id="extras"
			icon={IconAdjustmentsHorizontal}
			state={state}
			refused={refused}
			title={<T id="ui.step.extras" />}
			text={<T id="ui.step.extras.site.text" />}
		>
			<Options>
				<ConfigRow value={draft.advancedConfig} onChange={(advancedConfig) => onChange({ advancedConfig })} />
			</Options>
		</Step>
	);
}

function ConfigRow({ value, onChange }: { value: string; onChange: (value: string) => void }) {
	const id = useId();
	const [opened, setOpened] = useState(false);
	const area = useRef<HTMLTextAreaElement>(null);
	const open = opened || value !== "";

	useEffect(() => {
		if (opened) {
			area.current?.focus();
		}
	}, [opened]);

	return (
		<OptionRow
			wide
			title="ui.step.extras.config.title"
			text="ui.step.extras.config.text"
			textId={`${id}-text`}
			action={
				open ? null : (
					<Button className="group-data-view-only/page:hidden" onClick={() => setOpened(true)}>
						<T id="ui.step.extras.config.add" />
					</Button>
				)
			}
		>
			{open ? (
				<>
					<label htmlFor={id} className="sr-only">
						<T id="ui.step.extras.config" />
					</label>
					<CodeArea
						ref={area}
						id={id}
						className="mt-2.5"
						aria-describedby={`${id}-text`}
						value={value}
						onChange={(e) => onChange(e.target.value)}
					/>
				</>
			) : null}
		</OptionRow>
	);
}
