import { IconDownload } from "@tabler/icons-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import QRCode from "react-qr-code";
import { disable2FA, enable2FA, get2FAStatus, regenerateBackupCodes, start2FASetup } from "src/api/backend";
import type { TwoFactorSetupResponse } from "src/api/backend/responseTypes";
import { Button } from "src/components/ui/button";
import { CopyButton } from "src/components/ui/copy-button";
import { Field } from "src/components/ui/field";
import { Input } from "src/components/ui/input";
import { Note } from "src/features/host/Step";
import { T } from "src/locale";
import { Card, Outcome, useTask } from "./parts";

type Step =
	| { at: "status" | "disable" | "renew" }
	| { at: "setup"; setup: TwoFactorSetupResponse }
	| { at: "codes"; codes: string[] };

/** Asks for a code from an app on the phone too when signing in */
export function TwoFactor({ onCodesShown }: { onCodesShown: (shown: boolean) => void }) {
	const queryClient = useQueryClient();
	const status = useQuery({ queryKey: ["2fa", "me"], queryFn: () => get2FAStatus("me"), retry: 1 });
	const [step, setStep] = useState<Step>({ at: "status" });
	const { busy, error, run, reset } = useTask();

	const go = (next: Step) => {
		setStep(next);
		onCodesShown(next.at === "codes");
		reset();
		queryClient.invalidateQueries({ queryKey: ["2fa", "me"] });
	};
	const cancel = (
		<Button type="button" disabled={busy} onClick={() => go({ at: "status" })}>
			<T id="cancel" />
		</Button>
	);
	const data = status.data;

	return (
		<Card title="ui.2fa" text="ui.2fa.text">
			{status.error ? <Outcome error={status.error.message} /> : null}
			{step.at === "status" && data ? (
				<>
					<p className="mb-4">
						<b className="font-semibold">
							<T id={data.enabled ? "ui.2fa.on" : "ui.2fa.off"} />
						</b>{" "}
						{data.enabled ? <T id="ui.2fa.left" data={{ count: data.backupCodesRemaining }} /> : null}
					</p>
					<div className="flex flex-wrap items-center gap-2">
						{data.enabled ? (
							<>
								<Button onClick={() => go({ at: "renew" })}>
									<T id="ui.2fa.renew" />
								</Button>
								<Button className="text-bad" onClick={() => go({ at: "disable" })}>
									<T id="ui.2fa.disable" />
								</Button>
							</>
						) : (
							<Button
								variant="solid"
								disabled={busy}
								onClick={() =>
									run(async () => setStep({ at: "setup", setup: await start2FASetup("me") }))
								}
							>
								<T id="ui.2fa.enable" />
							</Button>
						)}
						<Outcome error={error} />
					</div>
				</>
			) : null}
			{step.at === "setup" ? (
				<>
					<div className="flex flex-wrap items-center gap-6">
						{/* Scanners want dark on light, also in the dark theme */}
						<div className="rounded-2xl bg-white p-4">
							<QRCode value={step.setup.otpauthUrl} size={176} />
						</div>
						<div className="min-w-0 flex-1 basis-60">
							<p>
								<T id="ui.2fa.scan" />
							</p>
							<p className="mt-3 text-mute text-sm">
								<T id="ui.2fa.key" />
							</p>
							<code className="wrap-anywhere mt-1 mb-2.5 block font-mono" dir="ltr">
								{step.setup.secret.match(/.{1,4}/g)?.join(" ")}
							</code>
							<div className="flex flex-wrap gap-2">
								<CopyButton text={step.setup.secret} label="ui.2fa.key.copy" />
								<Button asChild>
									<a href={step.setup.otpauthUrl}>
										<T id="ui.2fa.app" />
									</a>
								</Button>
							</div>
						</div>
					</div>
					<CodeForm
						label="ui.2fa.code.first"
						submit="ui.2fa.finish"
						busy={busy}
						error={error}
						cancel={cancel}
						onSubmit={(code) =>
							run(async () => go({ at: "codes", codes: (await enable2FA("me", code)).backupCodes }))
						}
					/>
				</>
			) : null}
			{step.at === "codes" ? <Codes codes={step.codes} onDone={() => go({ at: "status" })} /> : null}
			{step.at === "disable" ? (
				<>
					<Note tone="bad">
						<T id="ui.2fa.disable.text" />
					</Note>
					<CodeForm
						label="ui.2fa.code"
						submit="ui.2fa.disable"
						busy={busy}
						error={error}
						cancel={cancel}
						onSubmit={(code) =>
							run(async () => {
								await disable2FA("me", code);
								go({ at: "status" });
							})
						}
					/>
				</>
			) : null}
			{step.at === "renew" ? (
				<>
					<p>
						<T id="ui.2fa.renew.text" />
					</p>
					<CodeForm
						label="ui.2fa.code"
						submit="ui.2fa.renew"
						busy={busy}
						error={error}
						cancel={cancel}
						onSubmit={(code) =>
							run(async () =>
								go({ at: "codes", codes: (await regenerateBackupCodes("me", code)).backupCodes }),
							)
						}
					/>
				</>
			) : null}
		</Card>
	);
}

interface CodeProps {
	label: string;
	submit: string;
	busy?: boolean;
	error?: ReactNode;
	cancel: ReactNode;
	onSubmit: (code: string) => void;
}

/** The six digits the app shows. The backup codes are only for signing in. */
function CodeForm({ label, submit, busy, error, cancel, onSubmit }: CodeProps) {
	const id = useId();
	const [code, setCode] = useState("");
	const field = useRef<HTMLInputElement>(null);

	// The next try needs another one anyway
	useEffect(() => {
		if (error) {
			setCode("");
			field.current?.focus();
		}
	}, [error]);

	const digits = code.replace(/\s/g, "");
	return (
		<form
			className="mt-6 grid gap-4"
			onSubmit={(e: FormEvent) => {
				e.preventDefault();
				onSubmit(digits);
			}}
		>
			<Field id={id} label={label}>
				<Input
					ref={field}
					id={id}
					className="max-w-44 bg-bg text-xl tracking-[0.2em]"
					dir="ltr"
					inputMode="numeric"
					autoComplete="one-time-code"
					maxLength={7}
					autoFocus
					value={code}
					onChange={(e) => setCode(e.target.value)}
				/>
			</Field>
			<div className="flex flex-wrap items-center gap-2">
				<Button type="submit" variant="solid" disabled={busy || !/^\d{6}$/.test(digits)}>
					<T id={submit} />
				</Button>
				{cancel}
				<Outcome error={error} />
			</div>
		</form>
	);
}

function Codes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
	const text = codes.join("\n");
	return (
		<>
			<Note>
				<T id="ui.2fa.codes" />
			</Note>
			<ul dir="ltr" className="my-4 grid max-w-sm grid-cols-2 gap-1.5 font-mono text-lg">
				{codes.map((code) => (
					<li key={code} className="rounded-lg bg-up2 px-3 py-1.5 text-center">
						{code}
					</li>
				))}
			</ul>
			<div className="flex flex-wrap gap-2">
				<Button variant="solid" onClick={onDone}>
					<T id="ui.2fa.done" />
				</Button>
				<CopyButton text={text} />
				<Button asChild>
					<a
						href={`data:text/plain;charset=utf-8,${encodeURIComponent(`${text}\n`)}`}
						download="nginx-proxy-manager-backup-codes.txt"
					>
						<IconDownload size={16} aria-hidden="true" />
						<T id="action.download" />
					</a>
				</Button>
			</div>
		</>
	);
}
