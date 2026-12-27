import type { Certificate, ProxyHost } from "src/api/backend";
import { describe, expect, it } from "vitest";
import { covers, findAccessList, findCertificate, newDraft } from "./suggest";

const cert = (id: number, domainNames: string[], expiresOn = "2099-01-01 00:00:00") =>
	({ id, domainNames, expiresOn }) as Certificate;
const host = (domain: string, accessListId: number) => ({ domainNames: [domain], accessListId }) as ProxyHost;

describe("covers", () => {
	it.each([
		["a.example.com", ["a.example.com"], true],
		["A.example.com", ["a.example.com"], true],
		["a.example.com", ["*.example.com"], true],
		["example.com", ["*.example.com"], false],
		["a.b.example.com", ["*.example.com"], false],
		["*.example.com", ["*.example.com"], true],
		["a.example.org", ["*.example.com", "example.org"], false],
	])("%s with %j: %s", (domain, names, expected) => {
		expect(covers(cert(1, names), domain)).toBe(expected);
	});
});

describe("findCertificate", () => {
	it("needs one certificate for every domain, still valid, and prefers the one that lasts longest", () => {
		const certificates = [
			cert(1, ["*.example.com"], "2098-01-01 00:00:00"),
			cert(2, ["*.example.com", "example.com"]),
			cert(3, ["*.example.com", "example.com"], "2001-01-01 00:00:00"),
		];
		expect(findCertificate(certificates, ["a.example.com"])?.id).toBe(2);
		expect(findCertificate(certificates.slice(0, 1), ["a.example.com", "example.com"])).toBeNull();
		expect(findCertificate([certificates[2]], ["a.example.com"])).toBeNull();
		expect(findCertificate(certificates, [])).toBeNull();
	});
});

describe("findAccessList", () => {
	it("follows most hosts under the same parent domain", () => {
		const hosts = [
			host("a.ts.example.com", 2),
			host("b.ts.example.com", 2),
			host("c.ts.example.com", 0),
			host("d.example.com", 0),
		];
		expect(findAccessList(hosts, ["new.ts.example.com"])).toBe(2);
		expect(findAccessList(hosts, ["new.example.com"])).toBe(0);
	});

	it("doesn't pick public when it is a tie", () => {
		expect(findAccessList([host("a.example.com", 0), host("b.example.com", 5)], ["c.example.com"])).toBe(5);
	});

	it("doesn't take hosts for public that are closed in another way", () => {
		const own = { ...host("a.example.com", 0), advancedConfig: "auth_request /auth;" } as ProxyHost;
		const root = { ...host("b.example.com", 0), locations: [{ path: "/", accessListId: 4 }] } as ProxyHost;
		expect(findAccessList([own], ["c.example.com"])).toBeNull();
		expect(findAccessList([own, own, root], ["c.example.com"])).toBe(4);
	});

	it("suggests nothing without similar hosts", () => {
		expect(findAccessList([host("a.example.org", 0)], ["a.example.com"])).toBeNull();
		expect(findAccessList([host("a.com", 0)], ["b.com"])).toBeNull();
		expect(findAccessList([], [])).toBeNull();
	});
});

describe("newDraft", () => {
	it("starts safe, with access left to choose", () => {
		expect(newDraft({ domain: "a.example.com", scheme: "https", host: "app", port: 8443 })).toMatchObject({
			domainNames: ["a.example.com"],
			forwardScheme: "https",
			forwardHost: "app",
			forwardPort: 8443,
			accessListId: null,
			certificateId: "new",
			sslForced: true,
			http2Support: true,
			blockExploits: true,
			allowWebsocketUpgrade: true,
			cachingEnabled: false,
			hstsEnabled: false,
		});
		expect(newDraft(null)).toMatchObject({ domainNames: [], forwardHost: "", forwardPort: "" });
	});
});
