import type { ProxyHost } from "src/api/backend";
import { describe, expect, it } from "vitest";
import { isSame, normalize, toDraft, toPayload, withCertificate } from "./draft";

const host = {
	id: 7,
	createdOn: "x",
	modifiedOn: "x",
	ownerUserId: 1,
	owner: { id: 1 },
	domainNames: ["a.example.com"],
	forwardScheme: "http",
	forwardHost: "app",
	forwardPort: 80,
	accessListId: 3,
	certificateId: 4,
	sslForced: true,
	cachingEnabled: false,
	blockExploits: true,
	advancedConfig: "x on;",
	meta: { nginxOnline: true, nginxErr: null },
	allowWebsocketUpgrade: true,
	http2Support: true,
	enabled: true,
	hstsEnabled: true,
	hstsSubdomains: true,
	trustForwardedProto: false,
	locations: [
		{
			path: "/api",
			forwardScheme: "http",
			forwardHost: "api",
			forwardPort: 81,
			advancedConfig: "y on;",
			forwardPath: "/v1",
		},
	],
} as unknown as ProxyHost;

describe("toPayload", () => {
	it("sends the fields the original form sends, and nothing else", () => {
		expect(toPayload(toDraft(host), true)).toEqual({
			domainNames: ["a.example.com"],
			forwardScheme: "http",
			forwardHost: "app",
			forwardPort: 80,
			accessListId: 3,
			certificateId: 4,
			sslForced: true,
			cachingEnabled: false,
			blockExploits: true,
			advancedConfig: "x on;",
			meta: { nginxOnline: true, nginxErr: null },
			allowWebsocketUpgrade: true,
			http2Support: true,
			hstsEnabled: true,
			hstsSubdomains: true,
			trustForwardedProto: false,
			locations: host.locations,
		});
	});

	it("leaves out the host's config for non-admins, but keeps what a path already carries", () => {
		const payload = toPayload(toDraft(host), false);
		expect(payload).not.toHaveProperty("advancedConfig");
		expect(payload.locations).toEqual(host.locations);
	});

	it("drops paths that were never filled in", () => {
		const draft = toDraft(host);
		draft.locations = [...draft.locations, { ...draft.locations[0], path: "  " }];
		expect(toPayload(draft, true).locations).toHaveLength(1);
	});

	it("copes with fields the server leaves empty", () => {
		const draft = toDraft({
			...host,
			locations: undefined,
			accessListId: 0,
			certificateId: 0,
			advancedConfig: null,
			meta: null,
		} as any);
		expect(toPayload(draft, true)).toMatchObject({
			locations: [],
			accessListId: 0,
			certificateId: 0,
			advancedConfig: "",
			meta: {},
		});
	});
});

describe("isSame", () => {
	it("compares what would be sent", () => {
		expect(isSame(toDraft(host), toDraft(structuredClone(host)))).toBe(true);
		expect(isSame(toDraft(host), { ...toDraft(host), forwardPort: 81 })).toBe(false);
	});
});

describe("withCertificate", () => {
	it("turns off what needs HTTPS when there is no certificate", () => {
		expect(withCertificate(toDraft(host), 0)).toMatchObject({
			certificateId: 0,
			sslForced: false,
			http2Support: false,
			hstsEnabled: false,
			hstsSubdomains: false,
			trustForwardedProto: false,
		});
	});

	it("turns on the sensible defaults when HTTPS is switched on", () => {
		const plain = withCertificate(toDraft(host), 0);
		expect(withCertificate(plain, 9)).toMatchObject({
			certificateId: 9,
			sslForced: true,
			http2Support: true,
			hstsEnabled: false,
		});
	});

	it("only changes the certificate when HTTPS was already on", () => {
		const draft = { ...toDraft(host), sslForced: false };
		expect(withCertificate(draft, 9)).toEqual({ ...draft, certificateId: 9 });
	});

	it("forgets the DNS settings of a request that is no longer wanted", () => {
		const draft = {
			...toDraft(host),
			certificateId: "new" as const,
			meta: {
				nginxOnline: true,
				dnsChallenge: true,
				dnsProvider: "x",
				dnsProviderCredentials: "y",
				propagationSeconds: 5,
				keyType: "rsa",
			},
		};
		expect(withCertificate(draft, 9).meta).toEqual({ nginxOnline: true });
	});
});

describe("normalize", () => {
	const draft = toDraft(host);

	it("reads what people paste and drops lines that were never filled in", () => {
		const blank = {
			path: " ",
			advancedConfig: "",
			forwardScheme: "http",
			forwardHost: "",
			forwardPort: 80,
			accessListId: 0,
		};
		const cleaned = normalize({
			...draft,
			domainNames: ["https://A.example.com/x", "", "a.example.com", "b.example.com, c.example.com"],
			forwardHost: " app ",
			locations: [blank, { ...blank, path: " /api ", forwardHost: "api " }],
		});
		expect(cleaned.domainNames).toEqual(["a.example.com", "b.example.com", "c.example.com"]);
		expect(cleaned.forwardHost).toBe("app");
		expect(cleaned.locations).toEqual([{ ...blank, path: "/api", forwardHost: "api" }]);
	});

	it("leaves what is already saved alone", () => {
		const saved = { ...draft, domainNames: ["Photos.Example.com"], locations: [{ path: "/a " }] as any };
		expect(normalize(saved, saved)).toEqual(saved);
	});
});
