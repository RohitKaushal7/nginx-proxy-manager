import { describe, expect, it } from "vitest";
import type { HostDraft } from "./draft";
import { newDraft } from "./suggest";
import { readDomains, validate } from "./validate";

const draft = (data: Partial<HostDraft> = {}): HostDraft => ({
	...newDraft({ domain: "a.example.com", scheme: "http", host: "app", port: 80 }),
	accessListId: 0,
	certificateId: 0,
	...data,
});
const keys = (data: Partial<HostDraft>) => Object.keys(validate(draft(data)));
const path = { path: "/api", forwardScheme: "http", forwardHost: "api", forwardPort: 80, advancedConfig: "" };

describe("validate", () => {
	it("accepts a complete host", () => {
		expect(validate(draft())).toEqual({});
		expect(
			keys({
				forwardHost: "app/base",
				locations: [path, { ...path, path: "~* \\.php$" }, { ...path, path: "= /x" }],
			}),
		).toEqual([]);
	});

	it("names each problem", () => {
		expect(keys({ domainNames: [] })).toEqual(["domainNames"]);
		expect(keys({ domainNames: ["bad domain"] })).toEqual(["domainNames"]);
		expect(keys({ domainNames: ["*.com"] })).toEqual(["domainNames"]);
		expect(keys({ forwardHost: "" })).toEqual(["forwardHost"]);
		expect(keys({ forwardHost: "app; evil" })).toEqual(["forwardHost"]);
		expect(keys({ forwardPort: "" })).toEqual(["forwardPort"]);
		expect(keys({ forwardPort: 70000 })).toEqual(["forwardPort"]);
		expect(keys({ accessListId: null })).toEqual(["accessListId"]);
	});

	it("checks paths, except ones that were never filled in", () => {
		expect(keys({ locations: [{ ...path, path: "a b" }] })).toEqual(["locations.0.path"]);
		expect(keys({ locations: [path, { ...path, path: "/x", forwardHost: "", forwardPort: 0 }] })).toEqual([
			"locations.1.forwardHost",
			"locations.1.forwardPort",
		]);
		expect(keys({ locations: [{ ...path, path: "", forwardHost: "" }] })).toEqual([]);
		expect(keys({ locations: [{ ...path, path: "", forwardHost: "api" }] })).toEqual(["locations.0.path"]);
		expect(keys({ locations: [path, path] })).toEqual(["locations.1.path"]);
	});

	it("knows what a new certificate needs", () => {
		expect(keys({ certificateId: "new", domainNames: ["*.example.com"] })).toEqual(["certificateId"]);
		expect(keys({ certificateId: "new", meta: { dnsChallenge: true } })).toEqual(["meta.dnsProvider"]);
		expect(
			keys({ certificateId: "new", meta: { dnsChallenge: true, dnsProvider: "x", dnsProviderCredentials: "" } }),
		).toEqual(["meta.dnsProviderCredentials"]);
		expect(
			keys({
				certificateId: "new",
				domainNames: ["*.example.com"],
				meta: { dnsChallenge: true, dnsProvider: "x", dnsProviderCredentials: "k=v" },
			}),
		).toEqual([]);
	});
});

describe("readDomains", () => {
	it("reads what people paste", () => {
		expect(readDomains("https://A.example.com/path?x, b.example.com  c.example.com:8080\n")).toEqual([
			"a.example.com",
			"b.example.com",
			"c.example.com",
		]);
		expect(readDomains("  ")).toEqual([]);
	});
});
