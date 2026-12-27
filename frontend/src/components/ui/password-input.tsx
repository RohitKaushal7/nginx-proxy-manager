import { IconEye, IconEyeOff } from "@tabler/icons-react";
import { type ComponentProps, useState } from "react";
import { cn } from "src/lib/utils";
import { intl, T } from "src/locale";
import { Button } from "./button";
import { CopyButton } from "./copy-button";
import { Input } from "./input";

// Without letters and digits that look alike
const LETTERS = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const generatePassword = (length = 20): string => {
	let password = "";
	while (password.length < length) {
		const [byte] = crypto.getRandomValues(new Uint8Array(1));
		// The rest of the range would make the first letters more likely
		if (byte < 256 - (256 % LETTERS.length)) {
			password += LETTERS[byte % LETTERS.length];
		}
	}
	return password;
};

interface Props extends Omit<ComponentProps<"input">, "type"> {
	/** Offers to make one up. It is shown then, because someone has to write it down. */
	onGenerate?: (password: string) => void;
}

export function PasswordInput({ onGenerate, className, ...props }: Props) {
	const [shown, setShown] = useState(false);
	const Icon = shown ? IconEyeOff : IconEye;
	return (
		<div>
			<div className="relative">
				<Input type={shown ? "text" : "password"} className={cn("pe-12", className)} {...props} />
				<Button
					variant="ghost"
					size="icon"
					className="absolute inset-y-0 end-1.5 my-auto"
					aria-label={intl.formatMessage({ id: shown ? "ui.password.hide" : "ui.password.show" })}
					onClick={() => setShown(!shown)}
					type="button"
				>
					<Icon size={19} aria-hidden="true" />
				</Button>
			</div>
			{onGenerate ? (
				<div className="mt-2 flex gap-2">
					<Button
						type="button"
						onClick={() => {
							onGenerate(generatePassword());
							setShown(true);
						}}
					>
						<T id="ui.password.generate" />
					</Button>
					{shown && props.value ? <CopyButton text={String(props.value)} /> : null}
				</div>
			) : null}
		</div>
	);
}
