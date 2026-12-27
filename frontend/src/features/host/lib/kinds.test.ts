import type { DeadHost, RedirectionHost, Stream } from "src/api/backend";
import { describe, expect, it } from "vitest";
import { dead, redirection, stream } from "./kinds";
import { goesInCircles, newRedirect, readTarget } from "./redirection";
import { findSamePort, newStream } from "./stream";

const site = {
	id: 3,
	createdOn: "x",
	modifiedOn: "x",
	ownerUserId: 1,
	domainNames: ["old.example.com"],
	certificateId: 0,
	sslForced: false,
	http2Support: false,
	hstsEnabled: false,
	hstsSubdomains: false,
	advancedConfig: "# x",
	meta: { nginxOnline: true },
	enabled: true,
};

describe("redirects", () => {
	const saved = {
		...site,
		forwardScheme: "auto",
		forwardDomainName: "new.example.com",
		forwardHttpCode: 302,
		preservePath: true,
		blockExploits: false,
	} as RedirectionHost;

	it("sends exactly the fields the server knows", () => {
		const draft = redirection.toDraft(saved);
		const { id: _, createdOn: __, modifiedOn: ___, ownerUserId: ____, enabled: _____, ...fields } = saved;
		expect(redirection.toPayload(redirection.normalize(draft, draft), true)).toEqual(fields);
		expect(redirection.toPayload(draft, false)).not.toHaveProperty("advancedConfig");
	});

	it("takes a pasted link apart", () => {
		expect(readTarget("https://New.example.com/shop/")).toEqual({
			forwardScheme: "https",
			forwardDomainName: "New.example.com/shop",
		});
		expect(readTarget("new.example.com")).toEqual({ forwardDomainName: "new.example.com" });
	});

	it("needs a target the server accepts", () => {
		const check = (forwardDomainName: string) =>
			redirection.validate({ ...redirection.toDraft(saved), forwardDomainName }).forwardDomainName?.id;
		expect(check("new.example.com/a")).toBeUndefined();
		expect(check("")).toBe("error.required");
		expect(check("new example.com")).toBe("ui.problem.target");
		expect(check("*.example.com")).toBe("ui.problem.target");
	});

	it("notices a redirect to itself", () => {
		const draft = { ...newRedirect(), domainNames: ["a.example.com"], forwardDomainName: "a.example.com/x" };
		expect(goesInCircles(draft)).toBe(true);
		expect(goesInCircles({ ...draft, forwardDomainName: "b.example.com" })).toBe(false);
		expect(goesInCircles({ ...draft, forwardDomainName: "" })).toBe(false);
		// Something else answers HTTPS for this domain
		expect(goesInCircles({ ...draft, forwardScheme: "https", certificateId: 0, sslForced: false })).toBe(false);
	});
});

describe("404 pages", () => {
	it("sends exactly the fields the server knows", () => {
		const { id: _, createdOn: __, modifiedOn: ___, ownerUserId: ____, enabled: _____, ...fields } = site;
		expect(dead.toPayload(dead.toDraft(site as DeadHost), true)).toEqual(fields);
	});
});

describe("streams", () => {
	const saved = {
		id: 4,
		incomingPort: 5432,
		forwardingHost: "db",
		forwardingPort: 5432,
		tcpForwarding: true,
		udpForwarding: false,
		certificateId: 0,
		meta: {},
	} as Stream;

	it("sends domains only along with a request for a certificate", () => {
		const { id: _, ...fields } = saved;
		const draft = stream.toDraft(saved);
		expect(stream.toPayload(draft, true)).toEqual(fields);
		expect(
			stream.toPayload({ ...draft, certificateId: "new", domainNames: ["db.example.com"] }, true),
		).toMatchObject({ certificateId: "new", domainNames: ["db.example.com"] });
	});

	it("checks ports and the destination", () => {
		expect(Object.keys(stream.validate(newStream()))).toEqual(["incomingPort", "forwardingHost", "forwardingPort"]);
		const check = (forwardingHost: string) => stream.validate({ ...stream.toDraft(saved), forwardingHost });
		for (const host of ["db", "10.0.0.5", "fd00::5", "db.internal"]) {
			expect(check(host), host).toEqual({});
		}
		for (const host of ["db/x", "10.0.0.0/8", "a b", "tcp://db"]) {
			expect(check(host).forwardingHost, host).toBeDefined();
		}
	});

	it("needs a domain and DNS details for a new certificate", () => {
		const draft = { ...stream.toDraft(saved), certificateId: "new" as const };
		expect(Object.keys(stream.validate(draft))).toEqual(["domainNames", "meta.dnsProvider"]);
	});

	it("finds another stream on the same port and protocol", () => {
		const draft = { ...newStream(), incomingPort: 5432 as const };
		expect(findSamePort([saved], draft, "new")).toBe(saved);
		expect(findSamePort([saved], draft, 4)).toBeUndefined();
		expect(findSamePort([saved], { ...draft, tcpForwarding: false, udpForwarding: true }, "new")).toBeUndefined();
	});
});
