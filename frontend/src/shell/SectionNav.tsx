import { NavLink } from "react-router-dom";
import { cn } from "src/lib/utils";
import { intl, T } from "src/locale";

/** The parts of a page that has more than one */
export function SectionNav({ label, sections }: { label: string; sections: { to: string; label: string }[] }) {
	return (
		<nav aria-label={intl.formatMessage({ id: label })} className="flex w-fit rounded-full bg-up p-1 max-md:w-full">
			{sections.map((section) => (
				<NavLink
					key={section.to}
					to={section.to}
					className={({ isActive }) =>
						cn(
							"flex items-center justify-center rounded-full px-4 py-1.5 transition-colors max-md:min-h-10 max-md:flex-1",
							isActive ? "bg-solid font-semibold text-on-solid" : "text-mute hover:text-text",
						)
					}
				>
					<T id={section.label} />
				</NavLink>
			))}
		</nav>
	);
}
