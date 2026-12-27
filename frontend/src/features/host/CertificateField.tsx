import { useId } from "react";
import type { Certificate } from "src/api/backend";
import { Select, type SelectOption } from "src/components/ui/select";
import { getLocale, intl, parseDate, T } from "src/locale";
import type { CertificateDraft } from "./lib/draft";
import { covers, isExpired } from "./lib/suggest";
import type { Problems } from "./lib/validate";
import { NewCertificate } from "./NewCertificate";
import { FieldProblem, Note } from "./Step";

const formatDay = (value: string) =>
	new Intl.DateTimeFormat(getLocale(), { dateStyle: "medium" }).format(parseDate(value) ?? undefined);

/** Adds the host's own certificate for users who can't see the others */
export const withCurrent = (certificates: Certificate[], current?: Certificate): Certificate[] =>
	current && !certificates.some((known) => known.id === current.id) ? [current, ...certificates] : certificates;

const toOption = (certificate: Certificate): SelectOption<number | "new"> => {
	const domains = certificate.domainNames.join(", ");
	const label = certificate.niceName || domains;
	const expiry = certificate.expiresOn
		? intl.formatMessage(
				{ id: isExpired(certificate) ? "ui.certificate.hint.expired" : "ui.certificate.hint.until" },
				{ date: formatDay(certificate.expiresOn) },
			)
		: "";
	return {
		value: certificate.id,
		label,
		hint: [label === domains ? "" : domains, expiry].filter(Boolean).join(" · "),
	};
};

interface Props {
	draft: CertificateDraft;
	/** What the certificate should be valid for, if that is known */
	domains: string[];
	/** Settings for requests as they are saved */
	savedMeta: CertificateDraft["meta"];
	certificates: Certificate[];
	canRequest: boolean;
	/** Streams can only prove a domain through DNS */
	dnsOnly?: boolean;
	problems: Problems;
	onPick: (id: number | "new") => void;
	onMeta: (meta: CertificateDraft["meta"]) => void;
}

/** Picks a certificate, or sets up a new one, and says when it doesn't fit */
export function CertificateField(props: Props) {
	const { draft, domains, savedMeta, certificates, canRequest, dnsOnly, problems, onPick, onMeta } = props;
	const id = useId();
	const { certificateId } = draft;
	const certificate = certificates.find((known) => known.id === certificateId);
	const expired = !!certificate && isExpired(certificate);
	const uncovered = certificate ? domains.filter((domain) => domain && !covers(certificate, domain)) : [];

	const options: SelectOption<number | "new">[] = certificates.map(toOption);
	if (certificateId && certificateId !== "new" && !certificate) {
		options.unshift({ value: certificateId, label: intl.formatMessage({ id: "ui.certificate.current" }) });
	}
	if (canRequest || certificateId === "new") {
		options.unshift({
			value: "new",
			label: intl.formatMessage({ id: "ui.certificate.new" }),
			hint: intl.formatMessage({ id: "ui.certificate.new.hint" }),
		});
	}

	return (
		<>
			<div className="mt-4 max-w-md">
				<label htmlFor={id} className="mb-1.5 block text-mute text-sm">
					<T id="ui.certificate" />
				</label>
				<Select<number | "new">
					id={id}
					data-field="certificateId"
					options={options}
					value={certificateId}
					aria-invalid={problems.certificateId ? true : undefined}
					aria-describedby={`${id}-about`}
					onChange={onPick}
				/>
			</div>
			<div id={`${id}-about`}>
				<p className="mt-1.5 max-w-[58ch] text-mute text-sm">
					{certificateId === "new" ? <T id="ui.certificate.new.text" /> : null}
					{certificate?.expiresOn && !expired ? (
						<T
							id={
								certificate.provider === "letsencrypt"
									? "ui.certificate.renews"
									: "ui.certificate.expires"
							}
							data={{ date: formatDay(certificate.expiresOn) }}
						/>
					) : null}
				</p>
				<FieldProblem id={`${id}-problem`} problem={problems.certificateId} />
				{certificate && expired ? (
					<Note>
						<T id="ui.certificate.expired" data={{ date: formatDay(certificate.expiresOn) }} />
					</Note>
				) : null}
				{uncovered.length ? (
					<Note>
						<T
							id="ui.certificate.mismatch"
							data={{
								domains: new Intl.ListFormat(getLocale(), { type: "conjunction" }).format(uncovered),
							}}
						/>
					</Note>
				) : null}
			</div>
			{certificateId === "new" ? (
				<NewCertificate
					meta={draft.meta}
					saved={savedMeta}
					dnsOnly={dnsOnly}
					onChange={onMeta}
					problems={problems}
				/>
			) : null}
		</>
	);
}
