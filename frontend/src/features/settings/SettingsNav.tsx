import { SectionNav } from "src/shell/SectionNav";

export const SettingsNav = () => (
	<SectionNav
		label="settings"
		sections={[
			{ to: "/settings/users", label: "users" },
			{ to: "/settings/default-site", label: "ui.default-site" },
		]}
	/>
);
