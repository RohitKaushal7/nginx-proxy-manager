import { IconLogin2, IconTrash } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useId, useRef, useState } from "react";
import { createUser, deleteUser, getUsers, setPermissions, type User, updateAuth, updateUser } from "src/api/backend";
import { Button } from "src/components/ui/button";
import { Confirm } from "src/components/ui/confirm";
import { useDiscard } from "src/components/ui/discard";
import { Field } from "src/components/ui/field";
import { Input } from "src/components/ui/input";
import { PasswordInput } from "src/components/ui/password-input";
import { useKeepFocus } from "src/components/ui/useKeepFocus";
import { useAuthState } from "src/context";
import { Card } from "src/features/account/parts";
import { Option, OptionRow, Options } from "src/features/host/Option";
import { Note } from "src/features/host/Step";
import { cn } from "src/lib/utils";
import { T } from "src/locale";
import { Pane } from "src/shell/Pane";
import { describeUser } from "./describeUser";
import {
	changesBetween,
	checkPerson,
	isGoodPassword,
	newUser,
	type PersonField,
	readPermissions,
	setAdmin,
	tidyUser,
	toUserDraft,
	type UserDraft,
} from "./lib/users";
import { Permissions } from "./Permissions";

interface Props {
	/** Leave out for a new one */
	user?: User;
	justSaved?: boolean;
	onClose: () => void;
	onSaved: (id: number) => void;
	onDeleted: () => void;
}

/** Everything about someone who can sign in */
export function UserPanel({ user, justSaved, onClose, onSaved, onDeleted }: Props) {
	const id = useId();
	const queryClient = useQueryClient();
	const { loginAs } = useAuthState();
	const [start] = useState(() => tidyUser(user ? toUserDraft(user) : newUser));
	const [draft, setDraft] = useState(start);
	const [wrong, setWrong] = useState<PersonField | null>(null);
	const [error, setError] = useState<{ message: string; unfinished?: boolean } | null>(null);
	const [busy, setBusy] = useState(false);
	const [asking, setAsking] = useState(false);
	// What the server has. It takes up to three requests to save, and any of them can fail.
	const stored = useRef<{ id: number | null; draft: UserDraft }>({ id: user?.id ?? null, draft: start });

	const change = (patch: Partial<UserDraft>) => setDraft({ ...draft, ...patch });
	const tidied = tidyUser(draft);
	const { id: storedId, draft: storedDraft } = stored.current;
	const dirty =
		storedId === null
			? JSON.stringify(tidied) !== JSON.stringify(start)
			: Object.values(changesBetween(storedDraft, tidied)).some(Boolean);
	const visibility = useRef(start.permissions.visibility);
	useKeepFocus(busy);
	const { close, question } = useDiscard({ dirty, busy, onClose });

	const refresh = () =>
		Promise.all(["users", "user", "audit-logs"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));

	/** Runs something that takes the server a moment. Stays busy when it worked, because the panel goes away then. */
	const run = async (action: () => Promise<unknown>, unfinished = () => false) => {
		setBusy(true);
		setError(null);
		try {
			await action();
		} catch (failure) {
			setError({ message: (failure as Error).message, unfinished: unfinished() });
			setBusy(false);
		} finally {
			refresh();
		}
	};

	const save = () => {
		const problem =
			checkPerson(tidied) ??
			((!user || tidied.password) && !isGoodPassword(tidied.password) ? ("password" as const) : null);
		setWrong(problem);
		if (problem) {
			document.getElementById(`${id}-${problem}`)?.focus();
			return;
		}
		run(
			async () => {
				const at = stored.current;
				if (at.id === null) {
					// The server doesn't mind a second one, but only one of them can sign in. It can also be there already
					// because the answer got lost.
					const others = await getUsers();
					if (others.some(({ email }) => email.trim().toLowerCase() === tidied.email)) {
						setWrong("taken");
						setBusy(false);
						return;
					}
					// Not with the password: the server would give the permissions to someone else then
					const { name, nickname, email, admin, canSignIn } = tidied;
					const roles = admin ? ["admin"] : [];
					const made = await createUser({ name, nickname, email, roles, isDisabled: !canSignIn });
					at.id = made.id;
					at.draft = { ...tidied, password: "", permissions: readPermissions(made.permissions) };
				}
				const { profile, permissions, password } = changesBetween(at.draft, tidied);
				if (profile) {
					await updateUser({ ...profile, id: at.id } as User);
					at.draft = { ...tidied, password: "", permissions: at.draft.permissions };
				}
				if (permissions) {
					await setPermissions(at.id, permissions);
					at.draft = { ...at.draft, permissions: tidied.permissions };
				}
				if (password) {
					await updateAuth(at.id, password);
				}
				await refresh();
				onSaved(at.id);
			},
			() => !user && stored.current.id !== null,
		);
	};

	const problem = (field: PersonField): ReactNode =>
		wrong === field ? <T id={`ui.users.problem.${field}`} /> : null;
	const input = (field: "name" | "nickname" | "email") => ({
		id: `${id}-${field}`,
		value: draft[field],
		autoComplete: "off",
		...(wrong === field || (wrong === "taken" && field === "email")
			? { "aria-invalid": true, "aria-describedby": `${id}-${field}-problem` }
			: {}),
		onChange: (e: React.ChangeEvent<HTMLInputElement>) => change({ [field]: e.target.value }),
	});

	return (
		<Pane
			onClose={close}
			saved={justSaved}
			title={user ? <bdi>{user.name}</bdi> : <T id="ui.users.new" />}
			description={describeUser(tidied)}
			footer={
				<div className="flex w-full flex-wrap items-center justify-end gap-3">
					{error ? (
						<p role="alert" className="wrap-anywhere min-w-0 flex-1 basis-56 font-medium text-bad text-sm">
							{error.unfinished ? <T id="ui.users.unfinished" /> : null} {error.message}
						</p>
					) : null}
					{user ? (
						<Button
							disabled={busy}
							className={cn("text-bad", !error && "me-auto")}
							onClick={() => setAsking(true)}
						>
							<IconTrash size={16} aria-hidden="true" />
							<T id="action.delete" />
						</Button>
					) : null}
					<Button variant="solid" disabled={busy || (!!user && !dirty)} onClick={save}>
						<T id={busy ? "ui.save.busy" : user ? "save" : "ui.users.create"} />
					</Button>
				</div>
			}
		>
			<fieldset disabled={busy} className="grid grid-cols-1 gap-4">
				<Card title="ui.account.profile">
					<div className="grid grid-cols-1 gap-4">
						<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
							<Field id={`${id}-name`} label="ui.users.name" problem={problem("name")}>
								<Input className="bg-bg" maxLength={50} {...input("name")} />
							</Field>
							<Field
								id={`${id}-nickname`}
								label="ui.users.nickname"
								hint={<T id="ui.users.nickname.text" />}
							>
								<Input
									className="bg-bg"
									maxLength={30}
									placeholder={tidied.name.split(/\s+/)[0]}
									{...input("nickname")}
								/>
							</Field>
						</div>
						<Field
							id={`${id}-email`}
							label="email-address"
							hint={<T id="ui.users.email.text" />}
							problem={problem("email") ?? problem("taken")}
						>
							<Input className="bg-bg" type="email" {...input("email")} />
						</Field>
					</div>
				</Card>
				<Card title="password" text={user ? "ui.users.password.keep" : "ui.users.password.text"}>
					<Field
						id={`${id}-password`}
						label={user ? "ui.users.password.new" : "password"}
						problem={problem("password")}
					>
						<PasswordInput
							id={`${id}-password`}
							className="bg-bg"
							autoComplete="new-password"
							maxLength={64}
							value={draft.password}
							aria-invalid={wrong === "password" || undefined}
							aria-describedby={wrong === "password" ? `${id}-password-problem` : undefined}
							onChange={(e) => change({ password: e.target.value })}
							onGenerate={(password) => change({ password })}
						/>
					</Field>
				</Card>
				<Card title="ui.users.permissions">
					<Options inset>
						<Option
							title="ui.users.admin"
							text="ui.users.admin.text"
							checked={draft.admin}
							onChange={(admin) => {
								if (admin) {
									visibility.current = draft.permissions.visibility;
								}
								setDraft(setAdmin(draft, admin, visibility.current));
							}}
						/>
					</Options>
					<p className="mt-5 mb-2 text-mute">
						<T id="ui.users.visibility" />
					</p>
					<Permissions
						userId={user?.id ?? null}
						admin={draft.admin}
						value={draft.permissions}
						onChange={(permissions) => change({ permissions })}
					/>
				</Card>
				{user ? (
					<Card title="ui.users.access">
						<Options inset>
							<Option
								title="ui.users.can-sign-in"
								text="ui.users.can-sign-in.text"
								checked={draft.canSignIn}
								onChange={(canSignIn) => change({ canSignIn })}
							/>
							<OptionRow
								title="ui.users.sign-in-as"
								text={
									user.isDisabled
										? "ui.users.sign-in-as.off"
										: dirty
											? "ui.users.sign-in-as.save"
											: "ui.users.sign-in-as.text"
								}
								wide
								action={
									<Button
										disabled={busy || dirty || user.isDisabled}
										onClick={() => run(() => loginAs(user.id))}
									>
										<IconLogin2 size={16} aria-hidden="true" />
										<T id="sign-in" />
									</Button>
								}
							/>
						</Options>
					</Card>
				) : null}
			</fieldset>
			{question}
			{user ? (
				<Confirm
					open={asking}
					title={<T id="ui.host.delete" data={{ name: user.name }} />}
					confirm={<T id="action.delete" />}
					cancel={<T id="cancel" />}
					onConfirm={() => {
						setAsking(false);
						run(async () => {
							await deleteUser(user.id);
							onDeleted();
						});
					}}
					onCancel={() => setAsking(false)}
				>
					<T id="ui.users.delete.text" />
					<Note>
						<T id="ui.users.delete.off" />
					</Note>
				</Confirm>
			) : null}
		</Pane>
	);
}
