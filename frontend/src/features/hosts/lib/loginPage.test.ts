import { describe, expect, it } from "vitest";
import { decidesAccess } from "./accessConfig";
import { conflictsWithLoginPage, readLoginPage, writeLoginPage } from "./loginPage";

describe("the login page in nginx config", () => {
	it.each(["", "proxy_read_timeout 1h;", "client_max_body_size 0;\n\n", "# only a comment"])(
		"goes in and out without touching %j",
		(config) => {
			const written = writeLoginPage(config, 5);
			expect(readLoginPage(written)).toEqual({ config, loginPage: true });
			expect(writeLoginPage(readLoginPage(written).config, 5)).toBe(written);
		},
	);

	it("keeps config that someone added below it", () => {
		expect(readLoginPage(`a on;\n${writeLoginPage("", 5)}\nb on;`)).toEqual({
			config: "a on;\nb on;",
			loginPage: true,
		});
		expect(readLoginPage("a on;")).toEqual({ config: "a on;", loginPage: false });
	});

	it("asks for the logins of the right list, and is left out without one", () => {
		const written = writeLoginPage("", 5);
		expect(written).toContain("auth_basic_user_file /data/access/5;");
		expect(written).not.toMatch(/\/data\/access\/(?!5;|" \.\. list)/);
		expect(writeLoginPage("a on;", 0)).toBe("a on;");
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
		expect(conflictsWithLoginPage("error_page 502 /down;\n# error_page 401 /x;")).toBe(false);
	});
});
