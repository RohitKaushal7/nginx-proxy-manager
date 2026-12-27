import { getLocale, intl } from "src/locale";
import { MANAGE, VIEW } from "src/modules/Permissions";
import { AREAS, canHaveExtras, type Level, type UserDraft } from "./lib/users";

const say = (id: string, data?: Record<string, string | number>) => intl.formatMessage({ id: `ui.users.${id}` }, data);

/** What someone can do, in a sentence or two */
export const describeUser = ({ admin, permissions }: Pick<UserDraft, "admin" | "permissions">): string => {
	const own = permissions.visibility === "user";
	if (admin) {
		return say(own ? "can.admin.own" : "can.admin");
	}
	const list = (level: Level) =>
		new Intl.ListFormat(getLocale(), { type: "conjunction" }).format(
			AREAS.filter((area) => permissions[area] === level).map((area) => say(`area.${area}`)),
		);
	const manages = list(MANAGE);
	const sees = list(VIEW);
	if (!manages && !sees) {
		return say("can.nothing");
	}
	const what = say(manages && sees ? "can.both" : manages ? "can.manage" : "can.see", { manages, sees });
	const extra = canHaveExtras(permissions) ? permissions.extraHosts.length : 0;
	return `${what} ${say(own ? "whose.own" : "whose.all", { extra })}`;
};
