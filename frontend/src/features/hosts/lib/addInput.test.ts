import { describe, expect, it } from "vitest";
import { parseAdd } from "./addInput";

describe("parseAdd", () => {
	it.each([
		["a.example.com app:80", { domain: "a.example.com", scheme: "http", host: "app", port: 80 }],
		[
			"  A.Example.com to https://10.0.0.2:8443 ",
			{ domain: "a.example.com", scheme: "https", host: "10.0.0.2", port: 8443 },
		],
		["*.example.com http://my_app:3000/", { domain: "*.example.com", scheme: "http", host: "my_app", port: 3000 }],
	])("reads %s", (text, expected) => {
		expect(parseAdd(text)).toEqual(expected);
	});

	it.each([
		"",
		"jellyfin",
		"a.example.com",
		"a.example.com app",
		"a.example.com app:0",
		"a.example.com app:70000",
		"photos app:80",
	])("does not read %j as a new host", (text) => {
		expect(parseAdd(text)).toBeNull();
	});
});
