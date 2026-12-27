import { DropdownMenuRadioGroup, DropdownMenuRadioItem } from "src/components/ui/dropdown-menu";
import { changeLocale, getLocale, localeOptions, T } from "src/locale";

/** The languages, for use inside a menu */
export function Languages() {
	const locale = getLocale().toLowerCase();
	const current = localeOptions.find((option) => option.some((l) => l.toLowerCase() === locale))?.[0] ?? "en";

	return (
		<DropdownMenuRadioGroup
			value={current}
			onValueChange={(code) => {
				changeLocale(code);
				window.location.reload();
			}}
		>
			{localeOptions.map(([code, full]) => (
				<DropdownMenuRadioItem key={code} value={code}>
					<T id={`locale-${full}`} />
				</DropdownMenuRadioItem>
			))}
		</DropdownMenuRadioGroup>
	);
}
