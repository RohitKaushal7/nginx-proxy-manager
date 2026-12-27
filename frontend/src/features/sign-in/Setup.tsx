import { useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { createUser } from "src/api/backend";
import { Field } from "src/components/ui/field";
import { Input } from "src/components/ui/input";
import { PasswordInput } from "src/components/ui/password-input";
import { useAuthState } from "src/context";
import { PASSWORD_MAX, PASSWORD_MIN } from "src/features/settings/lib/users";
import { T } from "src/locale";
import { SignInForm, SignInPage } from "./SignIn";

/** The first thing anyone sees: makes the account of the admin */
export default function Setup() {
	const queryClient = useQueryClient();
	const { login } = useAuthState();
	// Signing in can fail after the account was made, and there can only be one first account
	const made = useRef("");

	const start = async (data: FormData) => {
		const name = String(data.get("name")).trim();
		// The server keeps it as it is typed here, but only looks for small letters when someone signs in
		const email = String(data.get("email")).trim().toLowerCase();
		const password = String(data.get("password"));
		if (made.current !== email) {
			await createUser(
				{ name, nickname: name.split(/\s+/)[0], email, auth: { type: "password", secret: password } },
				true,
			);
			made.current = email;
		}
		await login(email, password);
		// Now the server says it is set up, and the hosts take the place of this page
		await queryClient.refetchQueries({ queryKey: ["health"] });
	};

	return (
		<SignInPage>
			<SignInForm title={<T id="ui.setup.title" />} submit={<T id="ui.setup.submit" />} onSubmit={start}>
				<p className="-mt-2 mb-2 text-mute">
					<T id="ui.setup.text" />
				</p>
				<Field id="name" label="ui.setup.name">
					<Input
						id="name"
						name="name"
						autoComplete="name"
						required
						pattern=".*\S.*"
						maxLength={50}
						autoFocus
					/>
				</Field>
				<Field id="email" label="email-address" hint={<T id="ui.setup.email" />}>
					<Input id="email" name="email" type="email" autoComplete="username" required />
				</Field>
				<Field id="password" label="password" hint={<T id="ui.setup.password" />}>
					<PasswordInput
						id="password"
						name="password"
						autoComplete="new-password"
						required
						minLength={PASSWORD_MIN}
						maxLength={PASSWORD_MAX}
					/>
				</Field>
			</SignInForm>
		</SignInPage>
	);
}
