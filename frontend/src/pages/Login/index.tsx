import { IconLanguage, IconMoon, IconSun } from "@tabler/icons-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { Button } from "src/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "src/components/ui/dropdown-menu";
import { Input } from "src/components/ui/input";
import { useAuthState, useTheme } from "src/context";
import { useHealth } from "src/hooks";
import { intl, T } from "src/locale";
import { Languages } from "src/shell/Languages";
import { Logo } from "src/shell/Logo";

interface Props {
	title: ReactNode;
	submit: ReactNode;
	onSubmit: (data: FormData) => Promise<void>;
	children: ReactNode;
	extra?: ReactNode;
}

function SignInForm({ title, submit, onSubmit, children, extra }: Props) {
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);

	const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		setError("");
		setBusy(true);
		try {
			await onSubmit(new FormData(e.currentTarget));
		} catch (err) {
			setError(err instanceof Error ? err.message : String(err));
		}
		setBusy(false);
	};

	return (
		<form onSubmit={handleSubmit} className="grid gap-4">
			<h1 className="mb-2 font-semibold text-3xl leading-tight tracking-[-0.03em]">{title}</h1>
			{children}
			{error ? (
				<p role="alert" className="text-bad">
					{intl.messages[error] ? <T id={error} /> : error}
				</p>
			) : null}
			<div className="mt-2 flex gap-2">
				<Button type="submit" variant="solid" disabled={busy}>
					{submit}
				</Button>
				{extra}
			</div>
		</form>
	);
}

function Field({ label, children }: { label: string; children: ReactNode }) {
	return (
		// biome-ignore lint/a11y/noLabelWithoutControl: the control is passed in as children
		<label className="grid gap-1.5">
			<span className="text-mute">
				<T id={label} />
			</span>
			{children}
		</label>
	);
}

function Preferences() {
	const { theme, toggleTheme } = useTheme();
	const version = useHealth().data?.version;

	return (
		<div className="-ms-2.5 mt-12 flex items-center text-mute text-sm">
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button variant="ghost" size="icon" aria-label={intl.formatMessage({ id: "ui.language" })}>
						<IconLanguage size={20} />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="start">
					<Languages />
				</DropdownMenuContent>
			</DropdownMenu>
			<Button
				variant="ghost"
				size="icon"
				onClick={toggleTheme}
				aria-label={intl.formatMessage({ id: theme === "dark" ? "ui.theme.light" : "ui.theme.dark" })}
			>
				{theme === "dark" ? <IconSun size={20} /> : <IconMoon size={20} />}
			</Button>
			{version ? (
				<span className="ms-auto">{`v${version.major}.${version.minor}.${version.revision}`}</span>
			) : null}
		</div>
	);
}

export default function Login() {
	const { login, verifyTwoFactor, cancelTwoFactor, twoFactorChallenge } = useAuthState();

	return (
		<div className="mx-auto grid min-h-dvh max-w-sm content-center px-6 py-12">
			<Logo className="mb-8 size-10" />
			{twoFactorChallenge ? (
				<SignInForm
					key="code"
					title={<T id="login.2fa-title" />}
					submit={<T id="login.2fa-verify" />}
					onSubmit={(data) => verifyTwoFactor(String(data.get("code")))}
					extra={
						<Button type="button" variant="ghost" onClick={cancelTwoFactor}>
							<T id="cancel" />
						</Button>
					}
				>
					<p className="text-mute">
						<T id="login.2fa-description" />
					</p>
					<Field label="login.2fa-code">
						<Input
							name="code"
							inputMode="numeric"
							autoComplete="one-time-code"
							required
							minLength={6}
							maxLength={20}
							autoFocus
						/>
					</Field>
				</SignInForm>
			) : (
				<SignInForm
					key="login"
					title={<T id="login.title" />}
					submit={<T id="sign-in" />}
					onSubmit={(data) => login(String(data.get("email")), String(data.get("password")))}
				>
					<Field label="email-address">
						<Input name="email" type="email" autoComplete="username" required autoFocus />
					</Field>
					<Field label="password">
						<Input
							name="password"
							type="password"
							autoComplete="current-password"
							required
							maxLength={255}
						/>
					</Field>
				</SignInForm>
			)}
			<Preferences />
		</div>
	);
}
