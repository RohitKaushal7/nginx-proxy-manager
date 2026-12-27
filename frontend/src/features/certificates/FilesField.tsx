import { IconCheck, IconFileUpload, IconX } from "@tabler/icons-react";
import { useId, useRef, useState } from "react";
import { Button } from "src/components/ui/button";
import { FieldProblem, Note } from "src/features/host/Step";
import { cn } from "src/lib/utils";
import { getLocale, intl, T } from "src/locale";
import { formatDay } from "./lib/certificates";
import { type CertificateFiles, readBlocks } from "./lib/pem";

export interface PickedFile {
	name: string;
	text: string;
}

// Certificates and keys are a few kB
const MAX_SIZE = 1024 * 1024;

interface Props {
	files: PickedFile[];
	sorted: CertificateFiles;
	onChange: (files: PickedFile[]) => void;
	/** Show what is still missing as a problem */
	checked: boolean;
}

/** Takes the files someone was given in any order and says what each of them is */
export function FilesField({ files, sorted, onChange, checked }: Props) {
	const id = useId();
	const input = useRef<HTMLInputElement>(null);
	const [over, setOver] = useState(false);
	const [refused, setRefused] = useState<string[]>([]);
	const { certificate, info, chain, others, keys, fits, mismatch, locked } = sorted;

	const add = async (list: FileList | null) => {
		const picked = await Promise.all(
			[...(list ?? [])].map(async (file) => ({
				name: file.name,
				text: file.size > MAX_SIZE ? "" : await file.text(),
			})),
		);
		const useful = picked.filter(({ text }) => readBlocks(text).length);
		setRefused(picked.filter((file) => !useful.includes(file)).map(({ name }) => name));
		const names = new Set(useful.map(({ name }) => name));
		onChange([...files.filter(({ name }) => !names.has(name)), ...useful]);
	};

	const until = info ? formatDay(info.to) : "";
	const past = !!info && info.to.getTime() < Date.now();
	let keyProblem: string | undefined;
	if (locked) {
		keyProblem = "ui.cert.files.locked";
	} else if (keys.length > 1) {
		keyProblem = "ui.cert.files.keys";
	} else if (mismatch) {
		keyProblem = "ui.cert.files.mismatch";
	}

	return (
		<div>
			{/* biome-ignore lint/a11y/noStaticElementInteractions: dropping files is a shortcut, the button does the same */}
			<div
				onDragOver={(e) => {
					e.preventDefault();
					setOver(true);
				}}
				onDragLeave={() => setOver(false)}
				onDrop={(e) => {
					e.preventDefault();
					setOver(false);
					add(e.dataTransfer.files);
				}}
				className={cn(
					"grid justify-items-center gap-3 rounded-[18px] border-2 border-dashed px-5 py-6 text-center transition-colors",
					over && "border-ok bg-ok/10",
				)}
			>
				<IconFileUpload size={30} stroke={1.6} aria-hidden="true" className="text-mute" />
				<p id={`${id}-about`} className="max-w-[36ch] text-mute">
					<T id="ui.cert.files.drop" />
				</p>
				<Button data-files aria-describedby={`${id}-about`} onClick={() => input.current?.click()}>
					<T id="ui.cert.files.choose" />
				</Button>
				<input
					ref={input}
					type="file"
					multiple
					hidden
					accept=".pem,.crt,.cer,.cert,.key,.txt,.ca-bundle"
					data-testid="certificate-files"
					onChange={(e) => {
						add(e.target.files);
						// So the same file can be picked again
						e.target.value = "";
					}}
				/>
			</div>

			{files.length ? (
				<ul className="mt-3 flex flex-wrap gap-1.5">
					{files.map((file) => (
						<li
							key={file.name}
							className="flex min-w-0 items-center gap-0.5 rounded-lg bg-up2 ps-2.5 text-sm"
						>
							<span className="wrap-anywhere min-w-0">{file.name}</span>
							<Button
								variant="ghost"
								size="icon"
								className="size-8"
								aria-label={intl.formatMessage({ id: "ui.cert.files.remove" }, { name: file.name })}
								onClick={() => onChange(files.filter((other) => other !== file))}
							>
								<IconX size={15} />
							</Button>
						</li>
					))}
				</ul>
			) : null}

			<div role="status">
				{refused.length ? (
					<FieldProblem
						id={`${id}-refused`}
						problem={{
							id: "ui.cert.files.refused",
							data: { names: new Intl.ListFormat(getLocale()).format(refused) },
						}}
					/>
				) : null}
			</div>

			<ul className="mt-4 grid gap-2.5">
				<Found
					found={!!certificate}
					title="ui.cert.files.certificate"
					missing="ui.cert.files.certificate.missing"
					problem={past ? "ui.cert.files.expired" : undefined}
					wrong={checked && !certificate}
				>
					{info ? (
						<T
							id="ui.cert.files.certificate.found"
							data={{ names: new Intl.ListFormat(getLocale()).format(info.names), date: until }}
						/>
					) : null}
				</Found>
				<Found
					found={keys.length === 1 && !locked}
					title="ui.cert.files.key"
					missing="ui.cert.files.key.missing"
					problem={keyProblem}
					wrong={checked && !keys.length}
				>
					<T id={fits ? "ui.cert.files.key.fits" : "ui.cert.files.key.found"} />
				</Found>
				<Found found={chain.length > 0} title="ui.cert.files.chain" missing="ui.cert.files.chain.missing">
					<T id="ui.cert.files.chain.found" data={{ count: chain.length }} />
				</Found>
			</ul>
			{others.length ? (
				<Note>
					<T
						id="ui.cert.files.others"
						data={{
							count: others.length,
							names: new Intl.ListFormat(getLocale()).format(
								others.map((other) =>
									[other?.names[0] ?? "?", other ? formatDay(other.to) : ""]
										.filter(Boolean)
										.join(", "),
								),
							),
						}}
					/>
				</Note>
			) : null}
		</div>
	);
}

interface FoundProps {
	found: boolean;
	title: string;
	missing: string;
	problem?: string;
	/** It has to be there */
	wrong?: boolean;
	children: React.ReactNode;
}

/** One of the parts NPM needs, and whether it is there */
function Found({ found, title, missing, problem, wrong, children }: FoundProps) {
	const fine = found && !problem;
	return (
		<li className="flex gap-2.5">
			<span
				aria-hidden="true"
				className={cn(
					"mt-0.5 grid size-5.5 shrink-0 place-items-center rounded-full border-2 border-dashed",
					fine && "border-ok border-solid bg-ok text-bg",
					(problem || wrong) && "border-bad",
				)}
			>
				{fine ? <IconCheck size={14} stroke={3} /> : null}
			</span>
			<span className="min-w-0">
				<b className="block font-semibold">
					<T id={title} />
				</b>
				<span className={cn("wrap-anywhere text-mute text-sm", (problem || wrong) && "font-medium text-bad")}>
					{problem ? <T id={problem} /> : found ? children : <T id={missing} />}
				</span>
			</span>
		</li>
	);
}
