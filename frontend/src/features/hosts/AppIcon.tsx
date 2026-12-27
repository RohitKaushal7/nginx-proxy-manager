import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { cn } from "src/lib/utils";
import { type ChosenIcon, findIcon } from "./lib/appIcon";

export const useIconNames = () =>
	useQuery({
		queryKey: ["app-icons"],
		queryFn: async () => new Set<string>((await import("./app-icons.json")).default),
		staleTime: Number.POSITIVE_INFINITY,
		gcTime: Number.POSITIVE_INFINITY,
	});

interface Props {
	name: string;
	forwardHost?: string;
	domain?: string;
	/** Picked by hand, instead of the one that is found by name */
	icon?: ChosenIcon;
	className?: string;
}

/** The icon of the app if there is one, otherwise the first letter of its name */
export function AppIcon({ name, forwardHost = "", domain = "", icon: chosen, className }: Props) {
	const { data: names } = useIconNames();
	const icon = chosen === undefined ? names && findIcon(names, forwardHost, domain) : chosen;
	const [loaded, setLoaded] = useState<string | null>(null);
	const visible = !!icon && loaded === icon;

	return (
		<span
			aria-hidden="true"
			className={cn(
				"relative grid size-9 shrink-0 place-items-center rounded-[10px] bg-tile font-bold",
				visible && "bg-linear-to-b from-white to-[#dfe8f6]",
				className,
			)}
		>
			{visible ? null : (name.match(/[\p{L}\p{N}]/u)?.[0] ?? "?").toUpperCase()}
			{icon ? (
				<img
					src={`/images/apps/${encodeURIComponent(icon)}.webp`}
					alt=""
					loading="lazy"
					onLoad={() => setLoaded(icon)}
					className={cn("absolute inset-0 m-auto size-[68%] object-contain", !visible && "opacity-0")}
				/>
			) : null}
		</span>
	);
}
