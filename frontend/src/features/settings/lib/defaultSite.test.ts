import { describe, expect, it } from "vitest";
import { checkSite, tidySite, toSetting, toSiteDraft } from "./defaultSite";

const setting = (value: string, meta = {}) => ({ id: "default-site", value, meta });
const redirect = (address: string, keepPath = false) => tidySite({ kind: "redirect", address, keepPath, html: "" });

describe("default site", () => {
	it.each([
		setting("404", { redirect: "", html: "" }),
		setting("redirect", { redirect: "https://example.com/a/$request_uri", html: "" }),
		setting("redirect", { redirect: "https://example.com", html: "<p>x</p>" }),
	])("gives back what it got", (saved) => {
		expect(toSetting(toSiteDraft(saved))).toEqual(saved);
	});

	it("starts with NPM's own page", () => {
		expect(toSiteDraft(setting("congratulations"))).toEqual({
			kind: "congratulations",
			address: "",
			keepPath: true,
			html: "",
		});
		expect(toSiteDraft({ id: "default-site", value: "x" }).kind).toBe("congratulations");
	});

	it("keeps the rest of the address without a double slash", () => {
		expect(toSetting(redirect("example.com/", true)).meta?.redirect).toBe("https://example.com$request_uri");
	});

	it.each([
		["nas.local:5000/x", "https://nas.local:5000/x"],
		["example.com:8080", "https://example.com:8080"],
		["mailto:me@example.com", "mailto:me@example.com"],
	])("reads %s as %s", (typed, address) => {
		expect(redirect(typed).address).toBe(address);
	});

	it("counts the way nginx does", () => {
		expect(checkSite(redirect(`https://example.com/${"a".repeat(1900)}`))).toBeNull();
		expect(checkSite(redirect(`https://example.com/${"漢".repeat(1900)}`))).toBe("address.long");
	});

	it.each(["https://example.com", "http://192.168.1.2:8080/x?a=b#c", "https://$host/new", "https://bücher.example/"])(
		"accepts %s",
		(address) => {
			expect(checkSite(redirect(address))).toBeNull();
		},
	);

	it.each([
		["", "address.missing"],
		["ftp://example.com", "address"],
		["javascript:alert(1)", "address"],
		["https://", "address"],
		["https://example.com; return 200", "address"],
		["https://example.com;}", "address"],
		["https://example.com/{a}", "address"],
		['https://example.com/"', "address"],
		["https://example.com/a b", "address"],
		["https://example.com/\u0085", "address"],
		["https://example.com/$what", "address.variable"],
		["https://example.com/$", "address.variable"],
		["https://example.com/$" + "{host}", "address.variable"],
	])("refuses %s", (address, problem) => {
		expect(checkSite(redirect(address))).toBe(problem);
	});

	it("only looks at what is picked", () => {
		expect(checkSite({ kind: "404", address: "nonsense", keepPath: true, html: "" })).toBeNull();
		expect(checkSite({ kind: "html", address: "", keepPath: true, html: " " })).toBe("html");
	});
});
