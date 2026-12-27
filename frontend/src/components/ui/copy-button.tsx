import { IconCheck, IconCopy } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { T } from "src/locale";
import { Button } from "./button";

/** Browsers only have a clipboard on HTTPS, and NPM is often opened over plain HTTP */
const copy = async (text: string, near: HTMLElement): Promise<boolean> => {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		const field = document.createElement("textarea");
		field.value = text;
		field.readOnly = true;
		field.style.position = "fixed";
		field.style.opacity = "0";
		// Inside an open panel, which doesn't let the focus out
		near.after(field);
		field.select();
		const done = document.execCommand?.("copy") ?? false;
		field.remove();
		near.focus();
		return done;
	}
};

export function CopyButton({ text, label = "ui.copy" }: { text: string; label?: string }) {
	const button = useRef<HTMLButtonElement>(null);
	const [result, setResult] = useState<"done" | "failed" | null>(null);

	useEffect(() => {
		if (result) {
			const timer = setTimeout(() => setResult(null), 2500);
			return () => clearTimeout(timer);
		}
	}, [result]);

	const Icon = result === "done" ? IconCheck : IconCopy;
	return (
		<Button
			ref={button}
			type="button"
			onClick={async () => button.current && setResult((await copy(text, button.current)) ? "done" : "failed")}
		>
			<Icon size={16} aria-hidden="true" />
			<span aria-live="polite">
				<T id={result ? `ui.copy.${result}` : label} />
			</span>
		</Button>
	);
}
