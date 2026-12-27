import { IconArrowRight, IconLockOpen } from "@tabler/icons-react";
import { useState } from "react";
import type { Certificate } from "src/api/backend";
import { Pills } from "src/components/ui/pills";
import { intl, T } from "src/locale";
import { CertificateField, withCurrent } from "../CertificateField";
import { DomainsField } from "../DomainsField";
import { withoutRequest } from "../lib/draft";
import type { StreamDraft } from "../lib/stream";
import { Note, Step } from "../Step";
import type { StepProps } from "./props";

interface Props extends StepProps<StreamDraft> {
	/** As it is saved */
	saved: StreamDraft;
	certificates: Certificate[];
	/** The stream's own certificate, for users who can't see the others */
	current?: Certificate;
	canRequest: boolean;
	/** The list of certificates didn't load */
	failed: boolean;
}

/** Whether nginx decrypts what comes in on a stream */
export function TlsStep(props: Props) {
	const { draft, onChange, problems, state, refused, saved, certificates, current, canRequest, failed } = props;
	const [none, setNone] = useState(false);
	const all = withCurrent(certificates, current);
	const decrypts = draft.tcpForwarding && draft.certificateId !== 0;
	const how = draft.tcpForwarding ? (decrypts ? "on" : "off") : "udp";

	const pick = (certificateId: number | "new") => {
		if (certificateId === saved.certificateId) {
			onChange({ certificateId, meta: saved.meta, domainNames: [] });
		} else if (certificateId === "new") {
			onChange({ certificateId, meta: { ...draft.meta, dnsChallenge: true } });
		} else {
			onChange({ certificateId, meta: withoutRequest(draft.meta), domainNames: [] });
		}
	};

	return (
		<Step
			id="encryption"
			icon={decrypts ? IconLockOpen : IconArrowRight}
			state={state}
			refused={refused}
			title={<T id={`ui.step.tls.${how}`} />}
			text={<T id={`ui.step.tls.${how}.text`} />}
		>
			{draft.tcpForwarding ? (
				<Pills
					className="mt-3"
					label={intl.formatMessage({ id: "ui.step.encryption.pick" })}
					options={[
						{ value: "off", label: <T id="ui.step.tls.keep" /> },
						{ value: "on", label: <T id="ui.step.tls.decrypt" /> },
					]}
					value={decrypts ? "on" : "off"}
					onChange={(value) => {
						if ((value === "on") === decrypts) {
							return;
						}
						const first = saved.certificateId || all[0]?.id || (canRequest ? "new" : 0);
						setNone(value === "on" && !first);
						pick(value === "on" ? first : 0);
					}}
				/>
			) : null}
			{none && !decrypts && !all.length ? (
				<Note>
					<T id="ui.step.tls.none" />
				</Note>
			) : null}
			{failed ? (
				<Note tone="bad">
					<T id="ui.error.certificates" />
				</Note>
			) : null}
			{decrypts && draft.udpForwarding ? (
				<Note>
					<T id="ui.step.tls.both" />
				</Note>
			) : null}
			{decrypts ? (
				<CertificateField
					draft={draft}
					domains={[]}
					savedMeta={saved.meta}
					certificates={all}
					canRequest={canRequest}
					dnsOnly
					problems={problems}
					onPick={pick}
					onMeta={(meta) => onChange({ meta })}
				/>
			) : null}
			{decrypts && draft.certificateId === "new" ? (
				<div className="mt-4">
					<p className="text-mute text-sm">
						<T id="ui.step.tls.domains" />
					</p>
					<DomainsField
						value={draft.domainNames}
						onChange={(domainNames) => onChange({ domainNames })}
						problem={problems.domainNames}
					/>
				</div>
			) : null}
		</Step>
	);
}
