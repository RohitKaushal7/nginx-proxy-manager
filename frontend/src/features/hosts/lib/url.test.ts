import type { ProxyLocation } from "src/api/backend";
import { describe, expect, it } from "vitest";
import { joinPort, mainDestination, securityOf, toUrl } from "./url";

const app = { forwardScheme: "http", forwardHost: "app", forwardPort: 80 };

describe("joinPort", () => {
	it("keeps an IPv6 address apart from its port", () => {
		expect(joinPort("db", 5432)).toBe("db:5432");
		expect(joinPort("fd00::5", 5432)).toBe("[fd00::5]:5432");
		expect(joinPort("[fd00::5]", 5432)).toBe("[fd00::5]:5432");
	});
});

describe("toUrl", () => {
	it("writes a destination the way an address is written", () => {
		expect(toUrl(app)).toBe("http://app:80");
		expect(toUrl({ ...app, forwardScheme: "https", forwardHost: "10.0.0.2/ui" })).toBe("https://10.0.0.2:80/ui");
		expect(toUrl({ ...app, forwardPort: "" })).toBe("http://app");
	});
});

describe("mainDestination", () => {
	it("follows a custom path / because it replaces the host's own", () => {
		const other = { ...app, path: "/", forwardHost: "other" } as ProxyLocation;
		expect(mainDestination({ ...app, locations: [] })).toMatchObject(app);
		expect(mainDestination({ ...app, locations: [{ ...other, path: "/api" }] })).toMatchObject(app);
		expect(mainDestination({ ...app, locations: [other] })).toMatchObject({ forwardHost: "other" });
	});
});

describe("securityOf", () => {
	it("tells HTTPS apart from HTTPS next to plain HTTP", () => {
		expect(securityOf({ certificateId: 0, sslForced: true })).toBe("http");
		expect(securityOf({ certificateId: 1, sslForced: false })).toBe("both");
		expect(securityOf({ certificateId: "new", sslForced: true })).toBe("https");
	});
});
