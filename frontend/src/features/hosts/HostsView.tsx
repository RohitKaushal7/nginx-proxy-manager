import { IconLayoutGrid, IconList } from "@tabler/icons-react";
import { createContext, useContext, useState } from "react";
import { cn } from "src/lib/utils";
import { intl, T } from "src/locale";

export type View = "tiles" | "rows";

const Context = createContext<{ view: View; showDomain: boolean }>({ view: "tiles", showDomain: false });

/** How the hosts are shown, for every group on the page */
export const HostsView = Context.Provider;
export const useHostsView = () => useContext(Context);

const STORAGE_KEY = "hosts-view";

export const useStoredView = (): [View, (view: View) => void] => {
	const [view, setView] = useState<View>(() => (localStorage.getItem(STORAGE_KEY) === "rows" ? "rows" : "tiles"));
	return [
		view,
		(next) => {
			localStorage.setItem(STORAGE_KEY, next);
			setView(next);
		},
	];
};

const VIEWS = [
	{ id: "tiles", icon: IconLayoutGrid },
	{ id: "rows", icon: IconList },
] as const;

export function ViewSwitch({ value, onChange }: { value: View; onChange: (view: View) => void }) {
	return (
		<div role="group" aria-label={intl.formatMessage({ id: "ui.view.label" })} className="flex gap-1">
			{VIEWS.map(({ id, icon: Icon }) => (
				<button
					key={id}
					type="button"
					aria-pressed={id === value}
					onClick={() => onChange(id)}
					className={cn(
						"flex h-9 items-center gap-1.5 rounded-[10px] px-2.5 text-mute transition-colors hover:text-text",
						id === value && "bg-up2 text-text",
					)}
				>
					<Icon size={17} aria-hidden="true" />
					<T id={`ui.view.${id}`} />
				</button>
			))}
		</div>
	);
}
