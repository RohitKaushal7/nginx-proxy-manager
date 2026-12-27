import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useEffect, useId, useState } from "react";
import { type User, updateAuth, updateUser } from "src/api/backend";
import { Avatar } from "src/components/ui/avatar";
import { Button } from "src/components/ui/button";
import { LeaveGuard } from "src/components/ui/discard";
import { Field } from "src/components/ui/field";
import { Input } from "src/components/ui/input";
import { PasswordInput } from "src/components/ui/password-input";
import { useAuthState } from "src/context";
import { describeUser } from "src/features/settings/describeUser";
import { checkPerson, isGoodPassword, toUserDraft } from "src/features/settings/lib/users";
import { useUser } from "src/hooks";
import { T } from "src/locale";
import { Loading } from "src/shell/Message";
import { ScreenBar, useGoBack } from "src/shell/ScreenBar";
import { LoadFailed, PageTitle, SplitPage } from "src/shell/SplitPage";
import { Card, Outcome, useTask } from "./parts";
import { TwoFactor } from "./TwoFactor";

/** Your own name, password and second factor */
export default function AccountPage() {
	const { data: me, error, refetch, isLoading } = useUser("me", { retry: 1 });
	const goBack = useGoBack("/");

	if (isLoading) {
		return <Loading />;
	}
	return (
		<>
			<ScreenBar title={<bdi>{me?.name}</bdi>} onBack={goBack} />
			<SplitPage
				glow="pw"
				aside={
					me ? (
						<>
							<Avatar name={me.name} className="size-19 text-3xl" />
							<PageTitle title={<bdi className="wrap-anywhere">{me.name}</bdi>}>
								<bdi className="wrap-anywhere block">{me.email}</bdi>
								<p className="mt-2">{describeUser(toUserDraft(me))}</p>
							</PageTitle>
						</>
					) : null
				}
			>
				<div className="min-w-0 max-w-3xl lg:pt-6">
					{me ? (
						<AccountCards me={me} />
					) : (
						<LoadFailed
							title={<T id="ui.error.user" />}
							message={error?.message ?? ""}
							retry={
								<Button onClick={() => refetch()}>
									<T id="ui.retry" />
								</Button>
							}
						/>
					)}
				</div>
			</SplitPage>
		</>
	);
}

/** What you can change about yourself. Each part is saved by itself. */
export function AccountCards({ me }: { me: User }) {
	const [unsaved, setUnsaved] = useState(false);
	const [codesShown, setCodesShown] = useState(false);
	return (
		<div className="grid grid-cols-1 gap-4">
			<Profile me={me} onUnsaved={setUnsaved} />
			<Password email={me.email} />
			<TwoFactor onCodesShown={setCodesShown} />
			{/* There can only be one of these at a time. The codes can't be shown again. */}
			{codesShown ? (
				<LeaveGuard title="ui.2fa.leave" text="ui.2fa.leave.text" />
			) : unsaved ? (
				<LeaveGuard />
			) : null}
		</div>
	);
}

function Profile({ me, onUnsaved }: { me: User; onUnsaved: (unsaved: boolean) => void }) {
	const id = useId();
	const queryClient = useQueryClient();
	const [edits, setEdits] = useState<Partial<Pick<User, "name" | "nickname" | "email">>>({});
	const [wrong, setWrong] = useState<string | null>(null);
	const { busy, done, error, run } = useTask();
	const draft = { name: me.name, nickname: me.nickname, email: me.email, ...edits };
	const changed = Object.entries(draft).filter(([field, value]) => value.trim() !== me[field as keyof typeof draft]);

	const unsaved = changed.length > 0;
	useEffect(() => onUnsaved(unsaved), [unsaved, onUnsaved]);

	const save = (e: FormEvent) => {
		e.preventDefault();
		const problem = checkPerson(draft);
		setWrong(problem);
		if (problem) {
			document.getElementById(`${id}-${problem}`)?.focus();
			return;
		}
		run(async () => {
			const values = Object.fromEntries(changed.map(([field, value]) => [field, value.trim()]));
			await updateUser({ ...values, id: me.id } as unknown as User);
			await queryClient.invalidateQueries({ queryKey: ["user"] });
			for (const key of ["users", "audit-logs"]) {
				queryClient.invalidateQueries({ queryKey: [key] });
			}
			setEdits({});
		});
	};

	const input = (field: keyof typeof draft) => ({
		id: `${id}-${field}`,
		value: draft[field],
		"aria-invalid": wrong === field || undefined,
		"aria-describedby": wrong === field ? `${id}-${field}-problem` : undefined,
		onChange: (e: React.ChangeEvent<HTMLInputElement>) => setEdits({ ...edits, [field]: e.target.value }),
	});
	const problem = (field: string) => (wrong === field ? <T id={`ui.users.problem.${field}`} /> : null);

	return (
		<Card title="ui.account.profile">
			<form noValidate onSubmit={save}>
				<fieldset disabled={busy} className="grid min-w-0 grid-cols-1 gap-4">
					<div className="grid gap-4 sm:grid-cols-2">
						<Field id={`${id}-name`} label="ui.users.name" problem={problem("name")}>
							<Input className="bg-bg" autoComplete="name" maxLength={50} {...input("name")} />
						</Field>
						<Field
							id={`${id}-nickname`}
							label="ui.account.nickname"
							hint={<T id="ui.users.nickname.text" />}
						>
							<Input className="bg-bg" autoComplete="nickname" maxLength={30} {...input("nickname")} />
						</Field>
					</div>
					<Field
						id={`${id}-email`}
						label="email-address"
						hint={<T id="ui.users.email.text" />}
						problem={problem("email")}
					>
						<Input className="bg-bg" type="email" autoComplete="email" {...input("email")} />
					</Field>
					<div className="flex flex-wrap items-center gap-4">
						<Button type="submit" variant="solid" disabled={!changed.length}>
							<T id={busy ? "ui.save.busy" : "save"} />
						</Button>
						<Outcome error={error} done={done ? <T id="ui.save.saved" /> : null} />
					</div>
				</fieldset>
			</form>
		</Card>
	);
}

function Password({ email }: { email: string }) {
	const id = useId();
	const { login, logout } = useAuthState();
	const [current, setCurrent] = useState("");
	const [next, setNext] = useState("");
	const [wrong, setWrong] = useState(false);
	const { busy, done, error, run } = useTask();

	const save = (e: FormEvent) => {
		e.preventDefault();
		const good = isGoodPassword(next);
		setWrong(!good);
		if (!good) {
			document.getElementById(`${id}-next`)?.focus();
			return;
		}
		run(async () => {
			await updateAuth("me", next, current);
			// That ended every session, this one too
			await login(email, next).catch(logout);
			setCurrent("");
			setNext("");
		});
	};

	return (
		<Card title="password" text="ui.account.password.text">
			<form noValidate onSubmit={save}>
				<fieldset disabled={busy} className="grid min-w-0 grid-cols-1 gap-4">
					{/* Tells a password manager which login this is */}
					<input
						type="text"
						autoComplete="username"
						value={email}
						readOnly
						tabIndex={-1}
						aria-hidden="true"
						className="sr-only"
					/>
					<Field id={`${id}-current`} label="ui.account.password.current">
						<PasswordInput
							id={`${id}-current`}
							className="bg-bg"
							autoComplete="current-password"
							maxLength={64}
							value={current}
							onChange={(e) => setCurrent(e.target.value)}
						/>
					</Field>
					<Field
						id={`${id}-next`}
						label="ui.users.password.new"
						hint={<T id="ui.account.password.rule" />}
						problem={wrong ? <T id="ui.users.problem.password" /> : null}
					>
						<PasswordInput
							id={`${id}-next`}
							className="bg-bg"
							autoComplete="new-password"
							maxLength={64}
							value={next}
							aria-invalid={wrong || undefined}
							aria-describedby={wrong ? `${id}-next-problem` : undefined}
							onChange={(e) => setNext(e.target.value)}
							onGenerate={setNext}
						/>
					</Field>
					<div className="flex flex-wrap items-center gap-4">
						<Button type="submit" variant="solid" disabled={!current || !next}>
							<T id={busy ? "ui.save.busy" : "ui.account.password.change"} />
						</Button>
						<Outcome
							error={error === "error.invalid-auth" ? <T id="ui.account.password.wrong" /> : error}
							done={done ? <T id="ui.account.password.done" /> : null}
						/>
					</div>
				</fieldset>
			</form>
		</Card>
	);
}
