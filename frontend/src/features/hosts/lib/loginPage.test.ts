import { describe, expect, it } from "vitest";
import { decidesAccess } from "./accessConfig";
import { conflictsWithLoginPage, readLoginPage, writeLoginPage } from "./loginPage";
import { LUA } from "./loginPage.lua";

describe("the login page in nginx config", () => {
	it.each(["", "proxy_read_timeout 1h;", "client_max_body_size 0;\n\n", "# only a comment"])(
		"goes in and out without touching %j",
		(config) => {
			const written = writeLoginPage(config, 5);
			expect(readLoginPage(written)).toEqual({ config, loginPage: true, loginList: 5 });
			expect(writeLoginPage(readLoginPage(written).config, 5)).toBe(written);
		},
	);

	it("keeps config that someone added below it", () => {
		expect(readLoginPage(`a on;\n${writeLoginPage("", 5)}\nb on;`)).toEqual({
			config: "a on;\nb on;",
			loginPage: true,
			loginList: 5,
		});
		expect(readLoginPage("a on;")).toEqual({ config: "a on;", loginPage: false, loginList: 0 });
	});

	it("asks for the logins of the right list, and is left out without one", () => {
		const written = writeLoginPage("", 5);
		expect(written.match(/\("\d+"/g)).toEqual(Array(6).fill('("5"'));
		expect(writeLoginPage("a on;", 0)).toBe("a on;");
	});

	it("survives answers nginx gives before it was loaded", () => {
		const written = writeLoginPage("", 5);
		const calls = written.match(/local page = package\.loaded\.\w+ if page then page\.\w+\(/g);
		expect(calls).toHaveLength(8);
		expect(written).not.toMatch(/package\.loaded\.\w+\./);
	});

	it("has no line breaks inside of its texts, which Lua can't read", () => {
		for (const line of LUA.split("\n")) {
			const quotes =
				line
					.replace(/^\s*--.*$/, "")
					.replace(/\\./g, "")
					.replace(/'[^']*'/g, "")
					.split('"').length - 1;
			expect([line, quotes % 2]).toEqual([line, 0]);
		}
		expect(LUA).not.toMatch(/[^\n\x20-\x7e]/);
	});

	it("fits the limits nginx has for one text", () => {
		for (const [quoted] of writeLoginPage("", 5).matchAll(/"[^"\n]*"/g)) {
			expect(quoted.length).toBeLessThan(4000);
		}
	});

	it("isn't mistaken for config that decides who gets in", () => {
		expect(decidesAccess(writeLoginPage("", 5))).toBe(false);
		expect(decidesAccess(writeLoginPage("allow all;", 5))).toBe(true);
	});

	it("notices config that does the same thing", () => {
		expect(conflictsWithLoginPage("error_page 404 401 /login;")).toBe(true);
		expect(conflictsWithLoginPage("rewrite_by_lua_block { return }")).toBe(true);
		expect(conflictsWithLoginPage("proxy_intercept_errors on;")).toBe(true);
		// These would let shared caches keep what is behind the login
		expect(conflictsWithLoginPage("location /static { expires 30d; }")).toBe(true);
		expect(conflictsWithLoginPage("", ["add_header Cache-Control public;"])).toBe(true);
		expect(conflictsWithLoginPage("expires off;")).toBe(false);
		expect(conflictsWithLoginPage("error_page 502 /down;\nerror_page 404 /401.html;\n# error_page 401 /x;")).toBe(
			false,
		);
		// In a path, any page for errors replaces those of the whole host
		expect(conflictsWithLoginPage("", ["error_page 502 /down;"])).toBe(true);
		expect(conflictsWithLoginPage("", [undefined, "proxy_read_timeout 1h;"])).toBe(false);
	});
});
