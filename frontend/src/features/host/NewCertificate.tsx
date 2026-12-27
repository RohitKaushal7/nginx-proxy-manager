import { useId } from "react";
import { Input } from "src/components/ui/input";
import { Pills } from "src/components/ui/pills";
import { Select } from "src/components/ui/select";
import { CodeArea } from "src/components/ui/textarea";
import { useDnsProviders } from "src/hooks";
import { intl, T } from "src/locale";
import type { HostDraft } from "./lib/draft";
import type { Problems } from "./lib/validate";
import { FieldProblem, Note } from "./Step";

interface Props {
	meta: HostDraft["meta"];
	/** As it is saved. The server adds what is sent to this. */
	saved: HostDraft["meta"];
	/** There is nothing to choose */
	dnsOnly?: boolean;
	onChange: (meta: HostDraft["meta"]) => void;
	problems: Problems;
}

/** How Let's Encrypt checks the domain for a new certificate */
export function NewCertificate({ meta, saved, dnsOnly, onChange, problems }: Props) {
	const dns = dnsOnly || !!meta.dnsChallenge;

	const turn = (on: boolean) => {
		const {
			dnsChallenge: _,
			dnsProvider: __,
			dnsProviderCredentials: ___,
			propagationSeconds: ____,
			...rest
		} = meta;
		if (on) {
			onChange({ ...meta, dnsChallenge: true });
		} else {
			// Leaving it out wouldn't turn it off
			onChange(saved.dnsChallenge ? { ...rest, dnsChallenge: false } : rest);
		}
	};

	return (
		<div className="mt-4 max-w-xl">
			<div className="mb-1.5 text-mute text-sm">
				<T id="ui.certificate.proof" />
			</div>
			{dnsOnly ? null : (
				<Pills
					label={intl.formatMessage({ id: "ui.certificate.proof" })}
					options={[
						{ value: "http", label: <T id="ui.certificate.proof.http" /> },
						{ value: "dns", label: <T id="ui.certificate.proof.dns" /> },
					]}
					value={dns ? "dns" : "http"}
					onChange={(value) => turn(value === "dns")}
				/>
			)}
			<p className="mt-2 text-mute text-sm">
				<T id={`ui.certificate.proof.${dns ? "dns" : "http"}.text`} />
			</p>
			{dns ? <DnsFields meta={meta} onChange={onChange} problems={problems} /> : null}
		</div>
	);
}

function DnsFields({ meta, onChange, problems }: Pick<Props, "meta" | "onChange" | "problems">) {
	const id = useId();
	const { data: providers = [], isLoading, error } = useDnsProviders();
	const provider = problems["meta.dnsProvider"];
	const credentials = problems["meta.dnsProviderCredentials"];

	return (
		<div className="mt-3 grid grid-cols-1 gap-4">
			{error ? <Note tone="bad">{error.message}</Note> : null}
			<div>
				<label htmlFor={`${id}-provider`} className="mb-1.5 block text-mute text-sm">
					<T id="certificates.dns.provider" />
				</label>
				<Select
					id={`${id}-provider`}
					data-field="meta.dnsProvider"
					disabled={isLoading}
					placeholder={intl.formatMessage({ id: "certificates.dns.provider.placeholder" })}
					options={providers.map(({ id: value, name }) => ({ value, label: name }))}
					value={meta.dnsProvider ?? null}
					aria-invalid={provider ? true : undefined}
					aria-describedby={`${id}-provider-problem`}
					onChange={(dnsProvider) =>
						onChange({
							...meta,
							dnsProvider,
							dnsProviderCredentials: providers.find((known) => known.id === dnsProvider)?.credentials,
						})
					}
				/>
				<FieldProblem id={`${id}-provider-problem`} problem={provider} />
			</div>
			{meta.dnsProvider ? (
				<>
					<div>
						<label htmlFor={`${id}-credentials`} className="mb-1.5 block text-mute text-sm">
							<T id="certificates.dns.credentials" />
						</label>
						<CodeArea
							id={`${id}-credentials`}
							data-field="meta.dnsProviderCredentials"
							value={meta.dnsProviderCredentials ?? ""}
							aria-invalid={credentials ? true : undefined}
							aria-describedby={`${id}-credentials-about`}
							onChange={(e) => onChange({ ...meta, dnsProviderCredentials: e.target.value })}
						/>
						<div id={`${id}-credentials-about`} className="mt-1.5 text-mute text-sm">
							<FieldProblem id={`${id}-credentials-problem`} problem={credentials} />
							<T id="certificates.dns.credentials-note" />.{" "}
							<T id="certificates.dns.credentials-warning" />
						</div>
					</div>
					<div>
						<label htmlFor={`${id}-wait`} className="mb-1.5 block text-mute text-sm">
							<T id="certificates.dns.propagation-seconds" />
						</label>
						<Input
							id={`${id}-wait`}
							type="number"
							min={0}
							max={7200}
							className="h-11 max-w-40 rounded-xl"
							value={meta.propagationSeconds ?? ""}
							aria-describedby={`${id}-wait-about`}
							onChange={(e) => {
								const { propagationSeconds: _, ...rest } = meta;
								onChange(
									e.target.value === ""
										? rest
										: { ...rest, propagationSeconds: Number(e.target.value) },
								);
							}}
						/>
						<p id={`${id}-wait-about`} className="mt-1.5 text-mute text-sm">
							<T id="certificates.dns.propagation-seconds-note" />
						</p>
					</div>
				</>
			) : null}
		</div>
	);
}
