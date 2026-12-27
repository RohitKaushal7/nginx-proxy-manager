import type { Certificate } from "src/api/backend";
import { covers } from "src/features/host/lib/suggest";
import { describe, expect, it } from "vitest";
import { needsFix, toItem, toItems } from "./certificates";
import { makePem } from "./pem.testing";

const NOW = new Date(2026, 11, 27, 12).getTime();
const inDays = (days: number) => {
	const date = new Date(NOW + days * 86_400_000);
	const pad = (value: number) => String(value).padStart(2, "0");
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:00:00`;
};

const certificate = (data: object) =>
	({
		id: 1,
		provider: "letsencrypt",
		niceName: "",
		domainNames: ["a.example.com"],
		meta: {},
		...data,
	}) as Certificate;
const own = (data: object) => certificate({ provider: "other", niceName: "Office", ...data });

describe("toItem", () => {
	it("knows when NPM renews a certificate, and how", () => {
		const item = toItem(
			certificate({ expiresOn: inDays(80), meta: { dnsChallenge: true, dnsProvider: "cf" } }),
			NOW,
		);
		expect(item).toMatchObject({ kind: "dns", dnsProvider: "cf", state: "fine", name: "a.example.com" });
		expect(item.renews).toEqual(new Date(NOW + 50 * 86_400_000));
	});

	it("tells that renewing fails once NPM had a day to do it", () => {
		const state = (days: number) => toItem(certificate({ expiresOn: inDays(days) }), NOW).state;
		expect([state(31), state(29.5), state(28), state(-1)]).toEqual(["fine", "fine", "overdue", "expired"]);
	});

	it("tells a request that is still running from one that was cut off", () => {
		const state = (days: number) =>
			toItem(certificate({ createdOn: inDays(days), expiresOn: inDays(days) }), NOW).state;
		expect([state(0), state(-0.5), state(-3)]).toEqual(["pending", "pending", "empty"]);
	});

	it("never says an own certificate renews", () => {
		const pem = (to: string) => ({ certificate: makePem({ names: ["b.example.org", "c.example.org"], to }) });
		const item = toItem(
			own({ domainNames: ["b.example.org"], expiresOn: inDays(0), meta: pem("270110120000Z") }),
			NOW,
		);
		expect(item).toMatchObject({ kind: "own", name: "Office", state: "soon", renews: null });
		expect(item.names).toEqual(["b.example.org", "c.example.org"]);
		expect(toItem(own({ meta: pem("280110120000Z") }), NOW).state).toBe("fine");
		expect(toItem(own({ expiresOn: inDays(200) }), NOW).state).toBe("empty");
	});

	it("lists every host that uses it", () => {
		const item = toItem(
			certificate({
				expiresOn: inDays(80),
				proxyHosts: [{ id: 5, domainNames: ["a.example.com", "b.example.com"], forwardHost: "app" }],
				streams: [{ id: 5, incomingPort: 8443, forwardingHost: "db" }],
			}),
			NOW,
		);
		expect(item.hosts).toEqual([
			{ type: "proxy", id: 5, name: "a.example.com", forwardHost: "app" },
			{ type: "stream", id: 5, name: "8443", forwardHost: "db" },
		]);
	});
});

describe("toItems", () => {
	it("starts with what needs a fix, then goes by date", () => {
		const items = toItems(
			[
				certificate({ id: 1, expiresOn: inDays(80) }),
				certificate({ id: 2, expiresOn: inDays(40) }),
				own({ id: 3, expiresOn: inDays(0) }),
				certificate({ id: 4, expiresOn: inDays(-3) }),
				own({
					id: 5,
					expiresOn: inDays(0),
					meta: { certificate: makePem({ names: ["x.org"], to: "270101120000Z" }) },
				}),
			],
			NOW,
		);
		expect(items.map(({ id }) => id)).toEqual([4, 3, 5, 2, 1]);
		expect(items.filter(needsFix).map(({ id }) => id)).toEqual([4, 3]);
	});
});

describe("covers", () => {
	it("knows every domain of an own certificate, not only the one NPM keeps", () => {
		const meta = { certificate: makePem({ names: ["b.example.org", "*.c.example.org"] }) };
		const several = own({ domainNames: ["b.example.org"], meta });
		expect(covers(several, "x.c.example.org")).toBe(true);
		expect(covers(several, "d.example.org")).toBe(false);
	});
});
