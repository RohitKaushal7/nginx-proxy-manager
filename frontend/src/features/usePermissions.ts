import { useUser } from "src/hooks";
import { hasPermission, type Permission, type Section } from "src/modules/Permissions";

/** Who is signed in, and what they may do */
export const usePermissions = () => {
	const me = useUser("me", { retry: 1 });
	const permissions = me.data?.permissions;
	const roles = me.data?.roles;
	return {
		me,
		roles,
		may: (section: Section, level: Permission) => hasPermission(section, level, permissions, roles),
	};
};
