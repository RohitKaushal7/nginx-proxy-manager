import {
	IconArrowsLeftRight,
	IconCertificate,
	IconCornerUpRight,
	IconFile,
	IconLockAccess,
	IconSettings,
	IconUser,
	IconWorld,
} from "@tabler/icons-react";
import type { ReactNode } from "react";
import type { AuditLog } from "src/api/backend";
import { intl } from "src/locale";
import { nameOf } from "./lib/activity";

const ICONS: Record<string, typeof IconWorld> = {
	"proxy-host": IconWorld,
	"redirection-host": IconCornerUpRight,
	"dead-host": IconFile,
	stream: IconArrowsLeftRight,
	"access-list": IconLockAccess,
	certificate: IconCertificate,
	user: IconUser,
};

export function ObjectIcon({ type, size }: { type: string; size: number }) {
	const Icon = ICONS[type] ?? IconSettings;
	return <Icon size={size} aria-hidden="true" />;
}

const known = (id: string, otherwise: string) => (intl.messages[id] ? intl.formatMessage({ id }) : otherwise);

export const typeName = ({ objectType }: AuditLog) => known(`ui.activity.type.${objectType}`, objectType);

/** Who did it. The account can be gone. */
const actorOf = ({ user }: AuditLog) => user?.name || intl.formatMessage({ id: "ui.activity.someone" });

/** "Anna changed photos.example.com" */
export function sentence(entry: AuditLog, name: string): string;
export function sentence(entry: AuditLog, name: ReactNode): ReactNode;
export function sentence(entry: AuditLog, name: ReactNode) {
	const { action, meta } = entry;
	const id = `ui.activity.${meta?.passwordChanged ? "password" : action}`;
	return intl.formatMessage(
		{ id: intl.messages[id] ? id : "ui.activity.other" },
		{ user: actorOf(entry), name: name as string, action },
	);
}

/** All there is to search in */
export const searchText = (entry: AuditLog, all: AuditLog[]) =>
	[sentence(entry, nameOf(entry, all)), typeName(entry), ...(entry.meta?.domainNames ?? [])].join(" ").toLowerCase();

// Fields that are named after what the page of the host calls them
const FIELDS: Record<string, string> = {
	sslForced: "ui.tls.force",
	http2Support: "ui.tls.http2",
	hstsEnabled: "ui.tls.hsts",
	hstsSubdomains: "ui.tls.subdomains",
	cachingEnabled: "ui.step.extras.cache",
	blockExploits: "ui.step.exploits.option",
	allowWebsocketUpgrade: "ui.step.extras.websockets",
	advancedConfig: "ui.step.extras.config",
	passAuth: "ui.list.pass",
};

export const fieldName = (field: string) =>
	known(FIELDS[field] ?? `ui.activity.field.${field}`, field.replace(/([A-Z\d]+)/g, " $1").toLowerCase());
