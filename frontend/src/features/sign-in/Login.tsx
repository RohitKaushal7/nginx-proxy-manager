import { Button } from "src/components/ui/button";
import { Field } from "src/components/ui/field";
import { Input } from "src/components/ui/input";
import { PasswordInput } from "src/components/ui/password-input";
import { useAuthState } from "src/context";
import { T } from "src/locale";
import { SignInForm, SignInPage } from "./SignIn";

export default function Login() {
	const { login, verifyTwoFactor, cancelTwoFactor, twoFactorChallenge } = useAuthState();

	return (
		<SignInPage>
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
					<Field id="code" label="login.2fa-code">
						<Input
							id="code"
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
					<Field id="email" label="email-address">
						<Input id="email" name="email" type="email" autoComplete="username" required autoFocus />
					</Field>
					<Field id="password" label="password">
						<PasswordInput
							id="password"
							name="password"
							autoComplete="current-password"
							required
							maxLength={255}
						/>
					</Field>
				</SignInForm>
			)}
		</SignInPage>
	);
}
