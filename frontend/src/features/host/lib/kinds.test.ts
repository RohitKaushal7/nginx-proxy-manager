import type { DeadHost, RedirectionHost, Stream } from "src/api/backend";
import { missing } from "src/features/hosts/lib/page";
import { describe, expect, it } from "vitest";
import { dead, redirection, stream } from "./kinds";
import { findLoop, newRedirect, readTarget } from "./redirection";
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
		expect(readTarget("https://New.example.com/shop/", true)).toEqual({
			forwardScheme: "https",
			forwardDomainName: "New.example.com/shop",
		});
		expect(readTarget("new.example.com/shop/", false)).toEqual({ forwardDomainName: "new.example.com/shop/" });
	});

	it("leaves a saved target alone", () => {
		const draft = redirection.toDraft({ ...saved, forwardDomainName: "new.example.com/shop/" });
		expect(redirection.normalize(draft, draft).forwardDomainName).toBe("new.example.com/shop/");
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
		const loop = (data: object) =>
			findLoop({ ...newRedirect(), domainNames: ["a.example.com", "*.wild.example.com"], ...data });
		expect(loop({ forwardDomainName: "a.example.com/x" })).toEqual({ domain: "a.example.com", sure: true });
		expect(loop({ forwardDomainName: "a.example.com:443" })?.sure).toBe(true);
		expect(loop({ forwardDomainName: "www.wild.example.com" })).toEqual({
			domain: "www.wild.example.com",
			sure: false,
		});
		expect(loop({ forwardDomainName: "wild.example.com" })).toBeNull();
		expect(loop({ forwardDomainName: "b.example.com" })).toBeNull();
		expect(loop({ forwardDomainName: "" })).toBeNull();
		// Not answered by this redirect
		expect(loop({ forwardDomainName: "a.example.com:8443" })).toBeNull();
		expect(loop({ forwardDomainName: "a.example.com", forwardScheme: "https", certificateId: 0 })).toBeNull();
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
		enabled: true,
	} as Stream;

	it("sends domains only along with a request for a certificate", () => {
		const { id: _, enabled: __, ...fields } = saved;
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
		for (const host of ["db/x", "10.0.0.0/8", "a b", "tcp://db", "db:5432"]) {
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

	it("ignores streams that are off", () => {
		const draft = { ...newStream(), incomingPort: 5432 as const };
		expect(findSamePort([{ ...saved, enabled: false }], draft, "new")).toBeUndefined();
	});

	it("refuses the ports NPM uses itself, for TCP only", () => {
		const check = (incomingPort: number, data = {}) =>
			stream.validate({ ...stream.toDraft(saved), incomingPort, ...data }).incomingPort?.id;
		for (const port of [80, 81, 443, 3000]) {
			expect(check(port), String(port)).toBe("ui.problem.port-nginx");
			expect(check(port, { tcpForwarding: false, udpForwarding: true })).toBeUndefined();
		}
	});

	it("keeps the certificate and its credentials out of a stream for UDP only", () => {
		const draft = {
			...stream.toDraft(saved),
			tcpForwarding: false,
			udpForwarding: true,
			certificateId: "new" as const,
			meta: { nginxOnline: true, dnsChallenge: true, dnsProviderCredentials: "secret" },
			domainNames: ["a.example.com"],
		};
		expect(stream.toPayload(stream.normalize(draft), true)).toMatchObject({
			certificateId: 0,
			meta: { nginxOnline: true },
		});
		expect(JSON.stringify(stream.toPayload(stream.normalize(draft), true))).not.toContain("secret");
	});

	it("leaves a certificate alone that was stored with UDP only", () => {
		const start = stream.toDraft({ ...saved, tcpForwarding: false, udpForwarding: true, certificateId: 7 });
		expect(stream.normalize({ ...start, incomingPort: 99 }, start).certificateId).toBe(7);
		// Turning TCP off lets go of it
		const tcp = stream.toDraft({ ...saved, udpForwarding: true, certificateId: 7 });
		expect(stream.normalize({ ...tcp, tcpForwarding: false }, tcp).certificateId).toBe(0);
	});

	it("only recognises a new stream when everything matches", () => {
		const draft = stream.toDraft(saved);
		expect(stream.isFrom(saved, draft)).toBe(true);
		expect(stream.isFrom({ ...saved, tcpForwarding: false, udpForwarding: true }, draft)).toBe(false);
		expect(stream.isFrom({ ...saved, forwardingHost: "other" }, draft)).toBe(false);
	});
});

describe("folders and addresses of pages", () => {
	const check = (data: object) =>
		dead.validate(dead.tidy({ ...dead.toDraft(site as DeadHost), ...data } as ReturnType<typeof dead.toDraft>));

	it("never leaves the folder for pages", () => {
		const folder = (name: string) =>
			check({ page: { kind: "folder", folder: name, html: "", status: 200 } })["page.folder"]?.id;
		for (const name of ["site", "my-site/v2", "/data/pages/site/", "a.b"]) {
			expect(folder(name), name).toBeUndefined();
		}
		for (const name of ["..", "../keys", "a/../../x", ".git", "a//b", "a b", "a;b", "$x", "/"]) {
			expect(folder(name), name).toBeDefined();
		}
	});

	it("only takes addresses nginx reads as plain text", () => {
		const path = (text: string) =>
			check({ pages: [{ kind: "html", html: "x", status: 200, folder: "", path: text }] })["pages.0.path"]?.id;
		for (const text of ["/hello", "hello", "/a/b.html", "/über/", "/%C3%BCber", "/.well-known/x"]) {
			expect(path(text), text).toBeUndefined();
		}
		for (const text of [
			"",
			"/",
			"/a b",
			"/a{",
			"/a;",
			"/$x",
			'/"',
			"//x",
			"/a?b=1",
			"/a%20b",
			"/.",
			"/a/../b",
			"/.well-known/acme-challenge",
		]) {
			expect(path(text), text).toBeDefined();
		}
	});

	it("keeps an address decoded, the way nginx compares it", () => {
		const draft = { ...dead.newDraft(""), pages: [{ ...missing, kind: "html" as const, path: "/%C3%BCber/" }] };
		expect(dead.tidy(draft).pages[0].path).toBe("/über");
	});

	it("refuses pages that are too big to store, at the one that is big", () => {
		const big = { kind: "html", html: "x".repeat(50_000), status: 200, folder: "" };
		expect(check({ page: big })["page.kind"]?.id).toBe("ui.problem.page-size");
		expect(check({ pages: [{ ...big, path: "/big" }] })["pages.0.kind"]?.id).toBe("ui.problem.page-size");
	});

	it("never stands in the way of config that is stored already", () => {
		const saved = dead.toDraft({ ...site, advancedConfig: "allow 10.0.0.1;\n".repeat(5_000) } as DeadHost);
		expect(dead.validate({ ...saved, domainNames: ["new.example.com"] }, saved)).toEqual({});
		const lost = dead.toDraft({
			...site,
			advancedConfig: "# Pages: start. Made on the page of this host, so change them there.\nx",
		} as DeadHost);
		expect(dead.validate(lost, lost)).toEqual({});
		const page = { ...missing, kind: "html" as const, html: "x" };
		expect(dead.validate({ ...lost, page }, lost)["page.kind"]?.id).toBe("ui.problem.page-changed");
	});

	it("refuses an address the host's own config already has", () => {
		const pages = [{ ...missing, kind: "html", html: "x", path: "/hello" }];
		expect(check({ pages, advancedConfig: "location = /hello { }" })["pages.0.path"]?.id).toBe(
			"ui.problem.page-location",
		);
	});
});
