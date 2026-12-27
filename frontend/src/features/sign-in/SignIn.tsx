import { IconLanguage, IconMoon, IconSun } from "@tabler/icons-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { Button } from "src/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "src/components/ui/dropdown-menu";
import { useTheme } from "src/context";
import { useHealth } from "src/hooks";
import { intl, T } from "src/locale";
import { Languages } from "src/shell/Languages";
import { Logo } from "src/shell/Logo";

/** The page around a form for someone who isn't signed in yet */
export function SignInPage({ children }: { children: ReactNode }) {
	return (
		<main className="mx-auto grid min-h-dvh max-w-sm content-center px-6 pt-[max(3rem,env(safe-area-inset-top))] pb-[max(3rem,env(safe-area-inset-bottom))]">
			<Logo className="mb-8 size-10" />
			{children}
			<Preferences />
		</main>
	);
}

interface FormProps {
	title: ReactNode;
	submit: ReactNode;
	onSubmit: (data: FormData) => Promise<void>;
	children: ReactNode;
	extra?: ReactNode;
}

export function SignInForm({ title, submit, onSubmit, children, extra }: FormProps) {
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
				<Button type="submit" variant="solid" className="max-md:h-12 max-md:flex-1" disabled={busy}>
					{submit}
				</Button>
				{extra}
			</div>
		</form>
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
