import { IconLock, IconLockOpen } from "@tabler/icons-react";
import { cn } from "src/lib/utils";
import { intl } from "src/locale";
import type { Security } from "./lib/url";

/** Green for HTTPS, and only closed when plain HTTP is sent on to it. Black for plain HTTP. */
export function SecurityIcon({ security, size = 14 }: { security: Security; size?: number }) {
	const label = intl.formatMessage({ id: `ui.security.${security}` });
	const Icon = security === "https" ? IconLock : IconLockOpen;
	return (
		<span
			role="img"
			aria-label={label}
			className={cn("inline-flex shrink-0", security === "http" ? "text-text" : "text-ok")}
		>
			<Icon size={size} stroke={2.2} />
		</span>
	);
}
