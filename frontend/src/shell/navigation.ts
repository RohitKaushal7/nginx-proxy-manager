import type { User } from "src/api/backend";
import {
	ACCESS_LISTS,
	ADMIN,
	CERTIFICATES,
	DEAD_HOSTS,
	hasPermission,
	isAdmin,
	PROXY_HOSTS,
	REDIRECTION_HOSTS,
	type Section,
	STREAMS,
	VIEW,
} from "src/modules/Permissions";

interface NavItem {
	to: string;
	label: string;
	/** Any one of these is enough */
	sections: Section[];
}

const items: NavItem[] = [
	{ to: "/", label: "hosts", sections: [PROXY_HOSTS, REDIRECTION_HOSTS, STREAMS, DEAD_HOSTS] },
	{ to: "/certificates", label: "certificates", sections: [CERTIFICATES] },
	{ to: "/access", label: "ui.nav.access", sections: [ACCESS_LISTS] },
	{ to: "/logs", label: "logs", sections: [ADMIN] },
	{ to: "/settings", label: "settings", sections: [ADMIN] },
];

export const getNavigation = (user?: User): NavItem[] =>
	items.filter(({ sections }) =>
		sections.some((section) =>
			section === ADMIN ? isAdmin(user?.roles) : hasPermission(section, VIEW, user?.permissions, user?.roles),
		),
	);
