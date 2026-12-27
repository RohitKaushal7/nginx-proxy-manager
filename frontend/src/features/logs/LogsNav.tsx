import { SectionNav } from "src/shell/SectionNav";

export const LogsNav = () => (
	<SectionNav
		label="logs"
		sections={[
			{ to: "/logs/traffic", label: "ui.logs.traffic" },
			{ to: "/logs/activity", label: "ui.logs.activity" },
		]}
	/>
);
