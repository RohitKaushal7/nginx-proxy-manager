import { IconLock, IconLockOpen } from "@tabler/icons-react";
import { useId, useRef, useState } from "react";
import type { AccessList, Certificate } from "src/api/backend";
import { Pills } from "src/components/ui/pills";
import { Select, type SelectOption } from "src/components/ui/select";
import { getLocale, intl, parseDate, T } from "src/locale";
import { TextButton } from "../DomainsField";
import { type HostDraft, isExposed, tlsOf, withCertificate } from "../lib/draft";
import { covers, findCertificate, isExpired } from "../lib/suggest";
import { NewCertificate } from "../NewCertificate";
import { Option, Options } from "../Option";
import { FieldProblem, Note, Step } from "../Step";
import type { StepProps } from "./props";

interface Props extends StepProps {
	/** As it is saved */
	saved: HostDraft;
	viewOnly: boolean;
	certificates: Certificate[];
	/** The host's own certificate, for users who can't see the others */
	current?: Certificate;
	lists: Map<number, AccessList>;
	canRequest: boolean;
	/** The list of certificates didn't load */
	failed: boolean;
}

const formatDay = (value: string) =>
	new Intl.DateTimeFormat(getLocale(), { dateStyle: "medium" }).format(parseDate(value) ?? undefined);

export function EncryptionStep(props: Props) {
	const {
		draft,
		onChange,
		problems,
		state,
		refused,
		saved,
		viewOnly,
		certificates,
		current,
		lists,
		canRequest,
		failed,
	} = props;
	const id = useId();
	const [more, setMore] = useState(false);
	const [none, setNone] = useState(false);
	const before = useRef<HostDraft | null>(null);
	const { certificateId, domainNames, sslForced, hstsEnabled } = draft;
	const secure = certificateId !== 0;
	const exposed = isExposed(draft);
	const how = secure ? (exposed ? "both" : "on") : "off";

	const all =
		current && !certificates.some((known) => known.id === current.id) ? [current, ...certificates] : certificates;
	const certificate = all.find((known) => known.id === certificateId);
	const options: SelectOption<number | "new">[] = [
		...(canRequest || certificateId === "new"
			? [
					{
						value: "new" as const,
						label: intl.formatMessage({ id: "ui.certificate.new" }),
						hint: intl.formatMessage({ id: "ui.certificate.new.hint" }),
					},
				]
			: []),
		...(secure && certificateId !== "new" && !certificate
			? [{ value: certificateId, label: intl.formatMessage({ id: "ui.certificate.current" }) }]
			: []),
		...all.map((known) => {
			const domains = known.domainNames.join(", ");
			const label = known.niceName || domains;
			return {
				value: known.id,
				label,
				hint: [
					label === domains ? "" : domains,
					known.expiresOn
						? intl.formatMessage(
								{ id: isExpired(known) ? "ui.certificate.hint.expired" : "ui.certificate.hint.until" },
								{ date: formatDay(known.expiresOn) },
							)
						: "",
				]
					.filter(Boolean)
					.join(" · "),
			};
		}),
	];
	const asksForLogin = [draft.accessListId, ...draft.locations.map((path) => path.accessListId)].some(
		(listId) => listId && lists.get(listId)?.items?.length,
	);

	const pick = (next: number | "new") => {
		const changed = tlsOf(withCertificate(draft, next));
		if (next === saved.certificateId) {
			// Back to how it was saved, so nothing is left to save
			changed.meta = saved.meta;
		} else if (next === "new") {
			// The server also uses what is stored from an earlier request, so show it
			changed.meta = { ...saved.meta, ...changed.meta };
		}
		onChange(changed);
	};

	const turn = (on: boolean) => {
		if (on === secure) {
			return;
		}
		if (!on) {
			before.current = draft;
			pick(0);
		} else if (before.current) {
			onChange(tlsOf(before.current));
		} else {
			const found = findCertificate(all, domainNames)?.id ?? (canRequest ? "new" : (all[0]?.id ?? 0));
			setNone(!found);
			pick(found);
		}
	};

	const uncovered = certificate ? domainNames.filter((domain) => domain && !covers(certificate, domain)) : [];
	const expired = !!certificate && isExpired(certificate);

	return (
		<Step
			id="encryption"
			icon={exposed ? IconLockOpen : IconLock}
			state={state}
			exposed={exposed}
			refused={refused}
			title={<T id={`ui.step.encryption.${how}`} />}
			text={<T id={`ui.step.encryption.${how}.text`} />}
		>
			<Pills
				className="mt-3"
				label={intl.formatMessage({ id: "ui.step.encryption.pick" })}
				options={[
					{ value: "https", label: <T id="ui.step.encryption.https" /> },
					{ value: "http", label: <T id="ui.step.encryption.http" /> },
				]}
				value={secure ? "https" : "http"}
				onChange={(value) => turn(value === "https")}
			/>
			{exposed && asksForLogin ? (
				<Note>
					<T id="ui.step.encryption.login" />
				</Note>
			) : null}
			{!secure && none ? (
				<Note>
					<T id="ui.certificate.none" />
				</Note>
			) : null}
			{failed ? (
				<Note tone="bad">
					<T id="ui.error.certificates" />
				</Note>
			) : null}
			{secure ? (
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
							onChange={pick}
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
										domains: new Intl.ListFormat(getLocale(), { type: "conjunction" }).format(
											uncovered,
										),
									}}
								/>
							</Note>
						) : null}
					</div>
					{certificateId === "new" ? (
						<NewCertificate
							meta={draft.meta}
							saved={saved.meta}
							onChange={(meta) => onChange({ meta })}
							problems={problems}
						/>
					) : null}
					{more || viewOnly || !sslForced ? (
						<Options>
							<Option
								title="ui.tls.force"
								text="ui.tls.force.text"
								checked={sslForced}
								onChange={(on) => {
									setMore(true);
									// The others only work together with this one, and the server turns them off too
									onChange(
										on
											? { sslForced: on }
											: {
													sslForced: on,
													hstsEnabled: false,
													hstsSubdomains: false,
													trustForwardedProto: false,
												},
									);
								}}
							/>
							<Option
								title="ui.tls.http2"
								text="ui.tls.http2.text"
								checked={draft.http2Support}
								onChange={(http2Support) => onChange({ http2Support })}
							/>
							<Option
								title="ui.tls.hsts"
								text="ui.tls.hsts.text"
								checked={hstsEnabled}
								needs={!sslForced && "ui.tls.needs-force"}
								onChange={(on) =>
									onChange(on ? { hstsEnabled: on } : { hstsEnabled: on, hstsSubdomains: false })
								}
							/>
							<Option
								title="ui.tls.subdomains"
								text="ui.tls.subdomains.text"
								checked={draft.hstsSubdomains}
								needs={!hstsEnabled && "ui.tls.needs-hsts"}
								onChange={(hstsSubdomains) => onChange({ hstsSubdomains })}
							/>
							<Option
								title="ui.tls.proto"
								text="ui.tls.proto.text"
								checked={draft.trustForwardedProto}
								needs={!sslForced && "ui.tls.needs-force"}
								onChange={(trustForwardedProto) => onChange({ trustForwardedProto })}
							/>
						</Options>
					) : (
						<ShowMore onClick={() => setMore(true)} />
					)}
				</>
			) : null}
		</Step>
	);
}

const ShowMore = ({ onClick }: { onClick: () => void }) => (
	<TextButton onClick={onClick}>
		<T id="ui.tls.more" />
	</TextButton>
);
