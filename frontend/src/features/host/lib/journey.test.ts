import type { AccessList, ProxyHost } from "src/api/backend";
import { describe, expect, it } from "vitest";
import { toDraft } from "./draft";
import { journey } from "./journey";

const lists = new Map([
	[1, { id: 1, satisfyAny: false, clients: [], items: [{ username: "u" }] } as unknown as AccessList],
]);
const base = {
	id: 1,
	accessListId: 0,
	advancedConfig: "",
	locations: [],
	enabled: true,
	meta: { nginxOnline: true },
} as unknown as ProxyHost;
const place = { id: "internet", kind: "internet" } as const;
const go = (data: object, host: ProxyHost | null = base) =>
	journey({ draft: { ...toDraft(base), ...data }, host, lists, place });

describe("journey", () => {
	it("follows the access list of the draft", () => {
		expect(go({})).toEqual({ verdict: "open", stop: null });
		expect(go({ accessListId: 1 })).toEqual({ verdict: "login", stop: null });
		expect(go({ accessListId: 9 })).toEqual({ verdict: "unknown", stop: "access" });
		expect(go({ accessListId: null })).toEqual({ verdict: "choose", stop: "access" });
		expect(go({ advancedConfig: "location / { }" })).toEqual({ verdict: "custom", stop: null });
	});

	it("stops at the start when the host is off or nginx refused it", () => {
		expect(go({}, { ...base, enabled: false })).toEqual({ verdict: "off", stop: "address" });
		expect(go({}, { ...base, meta: { nginxOnline: false } })).toEqual({ verdict: "broken", stop: "address" });
		expect(go({}, { ...base, meta: {} })).toEqual({ verdict: "broken", stop: "address" });
	});

	it("doesn't care about the saved host while a new one is made", () => {
		expect(go({}, null).verdict).toBe("open");
	});
});
