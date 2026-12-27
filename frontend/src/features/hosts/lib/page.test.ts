import { describe, expect, it } from "vitest";
import { answersEverything, hasLocation, missing, type PageContent, type Pages, readPages, writePages } from "./page";

const html = (text: string, status = 200): PageContent => ({ ...missing, kind: "html", html: text, status });
const folder = (name: string): PageContent => ({ ...missing, kind: "folder", folder: name });
const none: Pages = { page: missing, pages: [] };

const nasty = [
	`<h1>It's "$5" & ünï ☕</h1>`,
	// biome-ignore lint/suspicious/noTemplateCurlyInString: page text that looks like code
	"<script>const a = `${1 + 1}`; /* } ; { */ // ]] ]=] -- # \\n \\\\ </script>",
	"location / { x }",
	"# Pages: end.",
	"\ufeff\ttab",
	"",
].join("\n");

describe("pages in nginx config", () => {
	it.each<[string, string, Pages]>([
		["nothing", "", none],
		["only config", "client_max_body_size 1g;\n\n", none],
		["a page", "", { page: html(nasty, 503), pages: [] }],
		["an empty page", "", { page: html(""), pages: [] }],
		["a long page", "# mine\n", { page: html(nasty.repeat(300)), pages: [] }],
		["a folder", "x on;", { page: folder("my-page"), pages: [] }],
		[
			"pages at addresses",
			"x on;\n",
			{
				page: missing,
				pages: [
					{ path: "/über", ...html(nasty) },
					{ path: "/docs/new", ...folder("docs/v2") },
				],
			},
		],
		["all of it", "x on;", { page: html("a", 404), pages: [{ path: "/b", ...folder("b") }] }],
	])("come back as they were: %s", (_, config, pages) => {
		const stored = writePages(config, pages);
		expect(readPages(stored)).toEqual({ config, ...pages });
	});

	it("keeps lines short enough for nginx", () => {
		const stored = writePages("", { page: html(nasty.repeat(100)), pages: [] });
		expect(Math.max(...stored.split("\n").map((line) => line.length))).toBeLessThan(1100);
	});

	it("never hides page text from the way NPM looks for location /", () => {
		expect(answersEverything(writePages("", { page: missing, pages: [{ path: "/a", ...html(nasty) }] }))).toBe(
			false,
		);
		expect(answersEverything(writePages("", { page: html(nasty), pages: [] }))).toBe(true);
		expect(answersEverything("a on; location / {")).toBe(true);
		expect(answersEverything("location /api {")).toBe(false);
	});

	it("read back in the order they are compared in", () => {
		const pages = [{ path: "/b", ...html("b") }];
		const stored = writePages("", { page: folder("a"), pages });
		expect(JSON.stringify(readPages(stored).pages)).toBe(JSON.stringify(pages));
	});

	it("finds locations that nginx would refuse to have twice", () => {
		const page = { path: "/a.b", ...html("x") };
		const files = { path: "/a.b", ...folder("x") };
		for (const config of ["location = /a.b {", "x on;location =/a.b/ {"]) {
			expect(hasLocation(config, page), config).toBe(true);
			expect(hasLocation(config, files), config).toBe(true);
		}
		for (const config of ["location /a.b/ {", "location ^~ /a.b/ {"]) {
			expect(hasLocation(config, page), config).toBe(false);
			expect(hasLocation(config, files), config).toBe(true);
		}
		expect(hasLocation("location = /axb { }\nlocation /a.b { }", files)).toBe(false);
	});

	it("leaves everything in the config once it was changed by hand", () => {
		const stored = writePages("x on;", { page: html("a"), pages: [{ path: "/b", ...folder("b") }] });
		for (const changed of [
			stored.replace("ngx.status = 200", "ngx.status = 200 "),
			stored.replace("index index.html;", "index index.htm;"),
			stored.replace("return 301 /b/;", "return 301 /c/;"),
			stored.replace('"YQ=="', '"Y"'),
			`${stored}\n# more`,
		]) {
			expect(changed).not.toBe(stored);
			expect(readPages(changed)).toEqual({ config: changed, ...none });
		}
	});
});
