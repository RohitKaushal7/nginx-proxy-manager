import { IconLoader2 } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import {
	type Certificate,
	createCertificate,
	deleteCertificate,
	uploadCertificate,
	validateCertificate,
} from "src/api/backend";
import { Button } from "src/components/ui/button";
import { useDiscard } from "src/components/ui/discard";
import { Input } from "src/components/ui/input";
import { Pills } from "src/components/ui/pills";
import { Sheet } from "src/components/ui/sheet";
import { DomainsField } from "src/features/host/DomainsField";
import { tidyDomains } from "src/features/host/lib/draft";
import { newSite } from "src/features/host/lib/suggest";
import { type Problems, required, validateSite } from "src/features/host/lib/validate";
import { NewCertificate } from "src/features/host/NewCertificate";
import { FieldProblem } from "src/features/host/Step";
import { intl, T } from "src/locale";
import { FilesField, type PickedFile } from "./FilesField";
import { type CertificateFiles, sortFiles } from "./lib/pem";
import { Reachability } from "./Reachability";

type Source = "letsencrypt" | "own";
type KeyType = "ecdsa" | "rsa";

const upload = async (niceName: string, { certificate, chain, keys }: CertificateFiles): Promise<number> => {
	const form = new FormData();
	const attach = (field: string, text: string) => form.append(field, new File([`${text}\n`], `${field}.pem`));
	attach("certificate", certificate ?? "");
	attach("certificate_key", keys[0]);
	if (chain.length) {
		attach("intermediate_certificate", chain.join("\n"));
	}
	await validateCertificate(form);
	const { id } = await createCertificate({ niceName, provider: "other" } as Certificate);
	try {
		await uploadCertificate(id, form);
	} catch (error) {
		// Otherwise an empty certificate stays behind
		await deleteCertificate(id).catch(() => {});
		throw error;
	}
	return id;
};

interface Props {
	onClose: () => void;
	onAdded: (id: number) => void;
}

/** Asks Let's Encrypt for a certificate, or takes the files of one you already have */
export function AddPanel({ onClose, onAdded }: Props) {
	const id = useId();
	const queryClient = useQueryClient();
	const body = useRef<HTMLDivElement>(null);
	const [source, setSource] = useState<Source>("letsencrypt");
	const [domains, setDomains] = useState<string[]>([]);
	const [meta, setMeta] = useState<Record<string, any>>({});
	const [keyType, setKeyType] = useState<KeyType>("ecdsa");
	// Follows the files until it is changed by hand
	const [name, setName] = useState<string | null>(null);
	const [files, setFiles] = useState<PickedFile[]>([]);
	const [attempts, setAttempts] = useState(0);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<ReactNode>(null);
	const shown = useRef(true);
	useEffect(() => {
		shown.current = true;
		return () => {
			shown.current = false;
		};
	}, []);

	const own = source === "own";
	const sorted = sortFiles(files.map(({ text }) => text));
	const niceName = (name ?? sorted.info?.names[0] ?? "").trim();
	const site = { ...newSite, domainNames: domains, meta };
	const domainNames = tidyDomains(site);

	const problems: Problems = own ? (niceName ? {} : { name: required }) : validateSite({ ...site, domainNames });
	const incomplete = own && (!sorted.certificate || sorted.keys.length !== 1 || sorted.mismatch || sorted.locked);
	const visible = attempts ? problems : {};
	const dirty = domains.some(Boolean) || !!meta.dnsProviderCredentials || files.length > 0 || !!name;
	const { close, question } = useDiscard({ dirty, busy, onClose });

	useEffect(() => {
		if (attempts) {
			body.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-files]')?.focus();
		}
	}, [attempts]);

	const add = async () => {
		setError(null);
		if (incomplete || Object.keys(problems).length) {
			setError(incomplete ? <T id="ui.cert.files.incomplete" /> : null);
			setAttempts(attempts + 1);
			return;
		}
		setBusy(true);
		try {
			const added = own
				? await upload(niceName, sorted)
				: (
						await createCertificate({
							provider: "letsencrypt",
							domainNames,
							meta: { ...meta, keyType },
						} as unknown as Certificate)
					).id;
			await queryClient.invalidateQueries({ queryKey: ["certificates"] });
			if (shown.current) {
				onAdded(added);
			}
		} catch (failure) {
			setError((failure as Error).message);
			setBusy(false);
		} finally {
			for (const key of ["certificates", "audit-logs"]) {
				queryClient.invalidateQueries({ queryKey: [key] });
			}
		}
	};

	return (
		<Sheet
			open
			onClose={close}
			title={<T id="ui.cert.new" />}
			description={<T id={own ? "ui.cert.new.own" : "ui.cert.new.le"} />}
			footer={
				<div className="flex w-full flex-wrap items-center justify-end gap-3">
					<div className="min-w-0 flex-1 basis-60 text-sm">
						{error ? (
							<p role="alert" className="wrap-anywhere max-h-40 overflow-y-auto font-medium text-bad">
								{error}
							</p>
						) : null}
						<p role="status" className="text-mute">
							{busy ? <T id={own ? "ui.save.busy" : "ui.cert.new.busy"} /> : null}
						</p>
					</div>
					<Button variant="solid" disabled={busy} onClick={add}>
						{busy ? <IconLoader2 size={17} aria-hidden="true" className="animate-spin" /> : null}
						<T id={own ? "ui.cert.new.add" : "ui.cert.new.request"} />
					</Button>
				</div>
			}
		>
			<div ref={body} style={{ "--tone": "var(--ok)" } as React.CSSProperties}>
				<fieldset disabled={busy} className="contents">
					<Pills<Source>
						label={intl.formatMessage({ id: "ui.cert.new.source" })}
						options={[
							{ value: "letsencrypt", label: <T id="ui.cert.new.source.le" /> },
							{ value: "own", label: <T id="ui.cert.new.source.own" /> },
						]}
						value={source}
						onChange={(next) => {
							setSource(next);
							setAttempts(0);
							setError(null);
						}}
					/>

					{own ? (
						<>
							<div className="mt-6">
								<FilesField
									files={files}
									sorted={sorted}
									onChange={(next) => {
										setFiles(next);
										setError(null);
									}}
									checked={attempts > 0}
								/>
							</div>
							<Label htmlFor={`${id}-name`}>
								<T id="ui.cert.new.name" />
							</Label>
							<Input
								id={`${id}-name`}
								autoComplete="off"
								maxLength={255}
								value={name ?? sorted.info?.names[0] ?? ""}
								aria-invalid={visible.name ? true : undefined}
								aria-describedby={`${id}-name-problem`}
								onChange={(e) => setName(e.target.value)}
							/>
							<FieldProblem id={`${id}-name-problem`} problem={visible.name} />
						</>
					) : (
						<>
							<h3 className="mt-7 font-semibold text-lg tracking-[-0.015em]">
								<T id="ui.cert.new.domains" />
							</h3>
							<DomainsField value={domains} onChange={setDomains} problem={visible.domainNames} />
							<NewCertificate meta={meta} saved={{}} onChange={setMeta} problems={visible} />
							<FieldProblem id={`${id}-proof`} problem={visible.certificateId} />
							{meta.dnsChallenge ? null : <Reachability domains={domainNames} />}
							<Label>
								<T id="ui.cert.key" />
							</Label>
							<Pills<KeyType>
								label={intl.formatMessage({ id: "ui.cert.key" })}
								options={[
									{ value: "ecdsa", label: "ECDSA" },
									{ value: "rsa", label: "RSA" },
								]}
								value={keyType}
								onChange={setKeyType}
							/>
							<p className="mt-2 text-mute text-sm">
								<T id="ui.cert.key.text" />
							</p>
						</>
					)}
				</fieldset>
			</div>
			{question}
		</Sheet>
	);
}

function Label({ htmlFor, children }: { htmlFor?: string; children: ReactNode }) {
	const className = "mt-6 mb-1.5 block text-mute text-sm";
	return htmlFor ? (
		<label htmlFor={htmlFor} className={className}>
			{children}
		</label>
	) : (
		<p className={className}>{children}</p>
	);
}
