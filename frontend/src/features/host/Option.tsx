import { type ReactNode, useId } from "react";
import { Switch } from "src/components/ui/switch";
import { cn } from "src/lib/utils";
import { T } from "src/locale";

/** Rows of options that belong together. `inset` is for on a card. */
export function Options({ inset, children }: { inset?: boolean; children: ReactNode }) {
	return (
		<div
			className={cn(
				"mt-3.5 max-w-2xl divide-y divide-bg overflow-hidden rounded-2xl bg-up",
				inset && "max-w-none divide-up bg-bg",
			)}
		>
			{children}
		</div>
	);
}

interface RowProps {
	title: string;
	text: string;
	/** Id for the title, so a switch can be named after it */
	titleId?: string;
	textId?: string;
	action?: ReactNode;
	/** Puts a wide action below the text on phones */
	wide?: boolean;
	children?: ReactNode;
}

export function OptionRow({ title, text, titleId, textId, action, wide, children }: RowProps) {
	return (
		<div className="px-4 py-3">
			<div className={cn("flex items-center gap-x-4 gap-y-2.5", wide && "max-sm:flex-wrap")}>
				<div className={cn("min-w-0 flex-1", wide && "max-sm:basis-full")}>
					<b id={titleId} className="block font-semibold text-base">
						<T id={title} />
					</b>
					<p id={textId} className="text-mute text-sm">
						<T id={text} />
					</p>
				</div>
				{action}
			</div>
			{children}
		</div>
	);
}

interface Props {
	title: string;
	text: string;
	checked: boolean;
	onChange: (checked: boolean) => void;
	/** What has to be on first. The option can't be used without it. */
	needs?: string | false;
}

/** Something to turn on or off, with what it does and when it causes trouble */
export function Option({ title, text, checked, onChange, needs }: Props) {
	const id = useId();
	return (
		<OptionRow
			title={title}
			text={text}
			titleId={id}
			textId={`${id}-text`}
			action={
				<Switch
					checked={checked}
					onCheckedChange={onChange}
					disabled={!!needs}
					aria-labelledby={id}
					aria-describedby={`${id}-text`}
				/>
			}
		>
			{needs ? (
				<p className="mt-1 text-mute text-sm">
					<T id={needs} />
				</p>
			) : null}
		</OptionRow>
	);
}
