import type { User } from "src/api/backend";
import { describe, expect, it } from "vitest";
import { changesBetween, checkPerson, leastOf, newUser, setAdmin, setLevel, tidyUser, toUserDraft } from "./users";

const anna = {
	id: 3,
	name: "Anna Berg",
	nickname: "Anna",
	email: "anna@example.com",
	isDisabled: false,
	roles: [],
	permissions: {
		visibility: "user",
		proxyHosts: "view",
		redirectionHosts: "hidden",
		deadHosts: "hidden",
		streams: "hidden",
		accessLists: "view",
		certificates: "view",
		meta: { proxyHostIds: [9, 4] },
	},
} as unknown as User;
const draft = tidyUser(toUserDraft(anna));
const nothing = { profile: null, permissions: null, password: null };

describe("users", () => {
	it("sends nothing when nothing changed", () => {
		expect(changesBetween(draft, tidyUser(toUserDraft(anna)))).toEqual(nothing);
	});

	it("only sends what changed", () => {
		expect(changesBetween(draft, { ...draft, email: "a@example.com" })).toEqual({
			...nothing,
			profile: { email: "a@example.com" },
		});
		expect(changesBetween(draft, { ...draft, canSignIn: false, password: "long enough" })).toEqual({
			...nothing,
			profile: { isDisabled: true },
			password: "long enough",
		});
	});

	it("lets an admin see everything, and remembers the rest", () => {
		const { profile, permissions } = changesBetween(draft, setAdmin(draft, true, "user"));
		expect(profile).toEqual({ roles: ["admin"] });
		expect(permissions).toMatchObject({ visibility: "all", proxyHosts: "view", meta: { proxyHostIds: [] } });
		expect(changesBetween(draft, setAdmin(setAdmin(draft, true, "user"), false, "user"))).toEqual(nothing);
	});

	it("keeps certificates and access lists in view while hosts need them", () => {
		const hidden = setLevel(setLevel(draft.permissions, "proxyHosts", "hidden"), "accessLists", "hidden");
		expect(leastOf("certificates", hidden)).toBe("hidden");
		const none = setLevel(hidden, "certificates", "hidden");
		expect(setLevel(none, "streams", "view")).toMatchObject({ accessLists: "hidden", certificates: "view" });
		expect(setLevel(none, "proxyHosts", "manage")).toMatchObject({ accessLists: "view", certificates: "view" });
		expect(setLevel(draft.permissions, "certificates", "hidden").certificates).toBe("view");
	});

	it("drops hosts of others once they don't count", () => {
		const permissions = { ...draft.permissions, visibility: "all" as const };
		expect(changesBetween(draft, { ...draft, permissions }).permissions?.meta).toEqual({ proxyHostIds: [] });
	});

	it("fills in a nickname and checks the rest", () => {
		expect(tidyUser({ ...newUser, name: " Ben Okri ", email: " Ben@Example.com" })).toMatchObject({
			name: "Ben Okri",
			nickname: "Ben",
			email: "ben@example.com",
		});
		expect(checkPerson({ name: " ", email: "a@b" })).toBe("name");
		expect(checkPerson({ name: "Ben", email: "ben" })).toBe("email");
		expect(checkPerson({ name: "Ben", email: "ben@localhost" })).toBeNull();
	});
});
