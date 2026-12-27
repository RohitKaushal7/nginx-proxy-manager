import { cn } from "src/lib/utils";

/** The first letters of someone's name */
export function Avatar({ name, className }: { name: string; className?: string }) {
	const words = name.trim().split(/\s+/);
	const letters = [words[0], ...(words.length > 1 ? [words[words.length - 1]] : [])].map(
		(word) => [...word][0] ?? "",
	);
	return (
		<span
			aria-hidden="true"
			className={cn(
				"grid size-11 shrink-0 place-items-center rounded-full bg-up2 font-semibold text-[15px]",
				className,
			)}
		>
			{letters.join("").toUpperCase() || "?"}
		</span>
	);
}
