import { describe, expect, it } from "vitest";
import { readBlocks, readCertificate, sortFiles } from "./pem";
import { makeKey, makePem } from "./pem.testing";

describe("readCertificate", () => {
	it("reads every domain and address, and how long it is valid", () => {
		const info = readCertificate(
			makePem({
				names: ["shop.example.org", "*.shop.example.org", [10, 0, 0, 5]],
				commonName: "ignored.example.org",
				from: "261227112905Z",
				to: "270715112905Z",
			}),
		);
		expect(info).toEqual({
			names: ["shop.example.org", "*.shop.example.org", "10.0.0.5"],
			from: new Date("2026-12-27T11:29:05Z"),
			to: new Date("2027-07-15T11:29:05Z"),
			isAuthority: false,
		});
	});

	it("falls back to the common name, and understands dates after 2050", () => {
		const info = readCertificate(makePem({ commonName: "old.example.org", to: "20600101000000Z" }));
		expect(info?.names).toEqual(["old.example.org"]);
		expect(info?.to).toEqual(new Date("2060-01-01T00:00:00Z"));
	});

	it("reads the first certificate of a chain, whatever is written around it", () => {
		const text = `subject=CN\r\n${makePem({ names: ["a.example.org"] })}\n${makePem({ names: ["b.example.org"] })}`;
		expect(readCertificate(text)?.names).toEqual(["a.example.org"]);
	});

	it("gives up on anything else", () => {
		expect(readCertificate("")).toBeNull();
		expect(readCertificate(makeKey())).toBeNull();
		expect(readCertificate("-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----")).toBeNull();
		expect(readCertificate("-----BEGIN CERTIFICATE-----\n%%%\n-----END CERTIFICATE-----")).toBeNull();
	});
});

describe("sortFiles", () => {
	const own = makePem({ names: ["a.example.org"] });
	const issuer = makePem({ commonName: "Some CA", isAuthority: true });

	it("tells the certificate, its chain and the key apart, in any order", () => {
		const key = makeKey("EC PRIVATE KEY");
		for (const texts of [[own, issuer, key], [key, issuer, own], [`${issuer}\n${key}\n${own}`]]) {
			expect(sortFiles(texts)).toMatchObject({ certificate: own, chain: [issuer], keys: [key], locked: false });
		}
	});

	it("takes a self-signed certificate as it is", () => {
		expect(sortFiles([issuer])).toMatchObject({ certificate: issuer, chain: [] });
	});

	it("counts a file given twice once", () => {
		expect(sortFiles([own, own, issuer, issuer, makeKey(), makeKey()])).toMatchObject({
			chain: [issuer],
			keys: [makeKey()],
		});
	});

	it("notices keys with a passphrase", () => {
		const old = "-----BEGIN RSA PRIVATE KEY-----\nProc-Type: 4,ENCRYPTED\n\nAAAA\n-----END RSA PRIVATE KEY-----";
		expect(sortFiles([makeKey("ENCRYPTED PRIVATE KEY")])).toMatchObject({ locked: true, keys: [] });
		expect(sortFiles([old])).toMatchObject({ locked: true, keys: [] });
		expect(readBlocks("no blocks here")).toEqual([]);
	});
});
