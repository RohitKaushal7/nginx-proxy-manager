import type { AuditLog } from "src/api/backend";
import { describe, expect, it } from "vitest";
import { changesOf, linkOf, nameOf, toJson } from "./activity";
import { byDay, formatDayName } from "./days";

const entry = (id: number, data: Partial<AuditLog>): AuditLog => ({
	id,
	createdOn: "2026-12-27 13:00:00",
	modifiedOn: "2026-12-27 13:00:00",
	userId: 1,
	objectType: "proxy-host",
	objectId: 5,
	action: "updated",
	meta: {},
	...data,
});

describe("activity", () => {
	it("finds what changed in the entries before it", () => {
		const all = [
			entry(4, { objectId: 6, meta: { forwardPort: 1 } }),
			entry(3, {
				meta: {
					domainNames: ["photos.example.com"],
					forwardPort: 2284,
					certificateId: "0",
					sslForced: 0,
					accessListId: 2,
					modifiedOn: "x",
				},
			}),
			entry(2, { meta: { accessListId: 0 } }),
			entry(1, {
				action: "created",
				meta: { domainNames: ["photos.example.com"], forwardPort: 2283, certificateId: 0, sslForced: false },
			}),
		];
		expect(changesOf(all[1], all)).toEqual([
			{ field: "forwardPort", from: { kind: "text", text: "2283" }, to: { kind: "text", text: "2284" } },
			{
				field: "accessListId",
				from: { kind: "ref", to: "access-list", id: 0 },
				to: { kind: "ref", to: "access-list", id: 2 },
			},
		]);
		// NPM changes a host without an entry when its access list is deleted. Turning it off didn't do that.
		const off = entry(5, { action: "disabled", meta: { accessListId: 0, enabled: false } });
		expect(changesOf(off, [off, ...all]).every(({ from }) => from === null)).toBe(true);
		// Nothing came before, so all it can tell is what it was set to
		expect(changesOf(all[3], all).every(({ from }) => from === null)).toBe(true);
	});

	it("compares lists by what matters", () => {
		const items = [{ id: 7, username: "anna", createdOn: "a", hint: "s***" }, { username: "ben" }];
		const all = [
			entry(2, {
				objectType: "access-list",
				meta: { items: [{ username: "anna", password: "", hint: "*********" }, { username: "ben" }] },
			}),
			entry(1, { objectType: "access-list", meta: { items, clients: [] } }),
		];
		expect(changesOf(all[0], all)).toEqual([]);
		all[0].meta.items[0].hint = "n********";
		expect(changesOf(all[0], all)).toEqual([
			{ field: "passwords", from: null, to: { kind: "text", text: "anna" }, news: true },
		]);
	});

	it("sees the extra hosts someone got", () => {
		const permissions = (proxyHostIds: number[]) => ({
			permissions: { proxyHosts: "view", meta: { proxyHostIds } },
		});
		const all = [entry(2, { meta: permissions([5, 6]) }), entry(1, { meta: permissions([5]) })];
		expect(changesOf(all[0], all)).toHaveLength(1);
	});

	it("says that a password was changed, every time", () => {
		const meta = { name: "Anna", passwordChanged: true, authType: "password" };
		const all = [entry(2, { objectType: "user", meta }), entry(1, { objectType: "user", meta })];
		expect(changesOf(all[0], all)).toEqual([
			{ field: "passwordChanged", from: null, to: { kind: "flag", on: true }, news: true },
		]);
	});

	it("names and links what it is about", () => {
		const all = [
			entry(3, { action: "deleted", objectId: 9 }),
			entry(2, { objectId: 9, meta: { domainNames: ["old.example.com"] } }),
			entry(1, { objectType: "stream", objectId: 9, meta: { incomingPort: 25565 } }),
		];
		expect(all.map((one) => nameOf(one, all))).toEqual(["old.example.com", "old.example.com", "25565"]);
		expect(all.map((one) => linkOf(one, all))).toEqual([null, null, "/hosts/stream/9"]);
		expect(nameOf(entry(8, { objectId: 77 }), all)).toBe("#77");
	});

	it("hides passwords and keys", () => {
		const json = toJson(
			{
				meta: { dnsProviderCredentials: "token=1", certificateKey: "k" },
				items: [{ password: "p", hint: "p***" }],
				passwordChanged: true,
			},
			"(hidden)",
		);
		expect(json).not.toMatch(/token|"k"|"p"|p\*/);
		expect(json).toMatch(/"passwordChanged": true/);
	});
});

describe("days", () => {
	it("puts entries under their day", () => {
		const times = ["2026-12-27T09:00", null, "2026-12-26T23:59", "2025-12-26T10:00"];
		const days = byDay(times, (time) => (time ? new Date(time) : null));
		expect(days.map(({ items }) => items.length)).toEqual([2, 1, 1]);
		const now = new Date("2026-12-27T00:30");
		expect(days.map(({ day }) => formatDayName(day as Date, now))).toEqual([
			"Today",
			"Yesterday",
			"Friday, December 26, 2025",
		]);
	});
});
