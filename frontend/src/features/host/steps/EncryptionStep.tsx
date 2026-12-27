import { IconLock, IconLockOpen } from "@tabler/icons-react";
import { useRef, useState } from "react";
import type { Certificate } from "src/api/backend";
import { Pills } from "src/components/ui/pills";
import { intl, T } from "src/locale";
import { CertificateField, withCurrent } from "../CertificateField";
import { TextButton } from "../DomainsField";
import { isExposed, type SiteDraft, tlsOf, withCertificate } from "../lib/draft";
import { findCertificate } from "../lib/suggest";
import { Option, Options } from "../Option";
import { Note, Step } from "../Step";
import type { StepProps } from "./props";

interface Props extends StepProps<SiteDraft> {
	/** As it is saved */
	saved: SiteDraft;
	viewOnly: boolean;
	certificates: Certificate[];
	/** The host's own certificate, for users who can't see the others */
	current?: Certificate;
	/** The access list asks for a password somewhere on the site */
	asksForLogin?: boolean;
	/** Only proxy hosts can be told to trust a proxy in front */
	canTrustProxy?: boolean;
	canRequest: boolean;
	/** The list of certificates didn't load */
	failed: boolean;
}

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
		asksForLogin,
		canTrustProxy,
		canRequest,
		failed,
	} = props;
	const [more, setMore] = useState(false);
	const [none, setNone] = useState(false);
	const before = useRef<SiteDraft | null>(null);
	const { certificateId, domainNames, sslForced, hstsEnabled } = draft;
	const secure = certificateId !== 0;
	const exposed = isExposed(draft);
	const how = secure ? (exposed ? "both" : "on") : "off";

	const all = withCurrent(certificates, current);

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
					<CertificateField
						draft={draft}
						domains={domainNames}
						savedMeta={saved.meta}
						certificates={all}
						canRequest={canRequest}
						problems={problems}
						onPick={pick}
						onMeta={(meta) => onChange({ meta })}
					/>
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
							{canTrustProxy ? (
								<Option
									title="ui.tls.proto"
									text="ui.tls.proto.text"
									checked={draft.trustForwardedProto}
									needs={!sslForced && "ui.tls.needs-force"}
									onChange={(trustForwardedProto) => onChange({ trustForwardedProto })}
								/>
							) : null}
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
