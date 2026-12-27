import { IconCertificate, IconKey, IconListDetails, IconSettings, IconWorld } from "@tabler/icons-react";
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

export interface NavItem {
	to: string;
	label: string;
	icon: typeof IconWorld;
	/** Any one of these is enough */
	sections: Section[];
}

const items: NavItem[] = [
	{ to: "/", label: "hosts", icon: IconWorld, sections: [PROXY_HOSTS, REDIRECTION_HOSTS, STREAMS, DEAD_HOSTS] },
	{ to: "/certificates", label: "certificates", icon: IconCertificate, sections: [CERTIFICATES] },
	{ to: "/access", label: "ui.nav.access", icon: IconKey, sections: [ACCESS_LISTS] },
	{ to: "/logs", label: "logs", icon: IconListDetails, sections: [ADMIN] },
	{ to: "/settings", label: "settings", icon: IconSettings, sections: [ADMIN] },
];

export const getNavigation = (user?: User): NavItem[] =>
	items.filter(({ sections }) =>
		sections.some((section) =>
			section === ADMIN ? isAdmin(user?.roles) : hasPermission(section, VIEW, user?.permissions, user?.roles),
		),
	);

/** Also for what is opened from there */
export const isCurrent = ({ to }: NavItem, pathname: string) =>
	to === "/" ? pathname === "/" || pathname.startsWith("/hosts/") : pathname === to || pathname.startsWith(`${to}/`);
