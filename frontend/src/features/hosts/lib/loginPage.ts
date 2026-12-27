import { getLocale, intl, isRTLLocale } from "src/locale";
import { LUA } from "./loginPage.lua";

/** NPM has no field for it, so it is kept in the host's nginx config, between these lines */
const START = "# Login page: start. Written again whenever this host is saved, so changes in here are lost.";
const END = "# Login page: end.";

const text = (id: string) =>
	intl
		.formatMessage({ id })
		.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`)
		// Would be filled in by nginx
		.replace(/\{\{/g, "{ {");

const encode = (html: string): string[] => {
	const binary = Array.from(new TextEncoder().encode(html), (byte) => String.fromCharCode(byte)).join("");
	// nginx has a limit for one text
	return btoa(binary).match(/.{1,1000}/g) ?? [];
};

/** nginx fills in what is between the double braces */
const page = () => `<!doctype html>
<html lang="${getLocale()}" dir="${isRTLLocale(getLocale()) ? "rtl" : "ltr"}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${text("sign-in")} · {{HOST}}</title>
<style nonce="{{NONCE}}">
:root{color-scheme:light dark;--bg:#eef3fb;--up:#fff;--line:#c5d2e7;--text:#0d1b33;--mute:#4f6286;--bad:#cf2447}
@media(prefers-color-scheme:dark){:root{--bg:#0b1526;--up:#13213a;--line:#2a3f64;--text:#f1f6ff;--mute:#9badcb;--bad:#ff6680}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;padding:2rem 1.5rem;background:var(--bg);color:var(--text);font:16px/1.45 system-ui,sans-serif}
form{width:100%;max-width:21rem;display:grid;gap:1.1rem}
h1{margin:0;font-size:2rem;letter-spacing:-.03em;line-height:1.1}
p{margin:0;color:var(--mute);overflow-wrap:anywhere}
p[role=alert]{color:var(--bad);font-weight:600}
[hidden]{display:none}
label{display:grid;gap:.4rem;color:var(--mute)}
input{width:100%;font:inherit;color:var(--text);background:var(--up);border:1px solid var(--line);border-radius:14px;padding:.8rem 1rem}
button{font:inherit;font-weight:600;border:0;border-radius:99px;padding:.8rem;background:var(--text);color:var(--bg);cursor:pointer}
:focus-visible{outline:2px solid var(--text);outline-offset:2px}
</style>
<form method="post" action="/.npm-login">
<div><h1>${text("sign-in")}</h1><p dir="ltr">{{HOST}}</p></div>
<p role="alert" {{HIDDEN}}>${text("ui.sign-in.wrong")}</p>
<input type="hidden" name="next" value="{{NEXT}}">
<label>${text("username")}<input name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required autofocus></label>
<label>${text("password")}<input name="password" type="password" autocomplete="current-password" required></label>
<button>${text("sign-in")}</button>
</form>
<script nonce="{{NONCE}}" data-near="{{NEAR}}">
(async(near,form)=>{for(const host of near.split(" ").filter(Boolean)){try{
const at=location.protocol+"//"+host+(location.port&&":"+location.port);
const asked=await fetch(at+"/.npm-login/ticket",{credentials:"include",signal:AbortSignal.timeout(2500)});
if(!asked.ok)continue;
const let_in=await fetch("/.npm-login/enter",{method:"POST",body:await asked.text()});
if(let_in.ok&&!form.username.value&&!form.password.value){location.replace(form.next.value);return}
}catch{}}})(document.currentScript.dataset.near,document.forms[0])
</script>
</html>
`;

/** Changes with the code, so a host saved with an older version keeps using its own */
const VERSION = `npm_login_${[...LUA].reduce((hash, char) => (hash * 33 + char.charCodeAt(0)) >>> 0, 5381).toString(36)}`;

// It isn't loaded yet when nginx answers before looking at logins, for example with a redirect to HTTPS
const call = (name: string, ...args: string[]) =>
	`local page = package.loaded.${VERSION} if page then page.${name}(${args.join(", ")}) end`;

const endpoint = (path: string, name: string, list: number, more: string[] = []) =>
	[
		`location = ${path} {`,
		...more,
		"  auth_basic off;",
		"  client_max_body_size 32k;",
		"  client_body_buffer_size 32k;",
		`  content_by_lua_block { ${call(name, `"${list}"`)} }`,
		"}",
	].join("\n");

const write = (list: number): string =>
	[
		START,
		"uninitialized_variable_warn off;",
		"error_page 401 @npm_login;",
		"rewrite_by_lua_block {",
		`  if not package.loaded.${VERSION} then`,
		`    package.loaded.${VERSION} = (function()`,
		LUA,
		"    end)()",
		"  end",
		`  ${call("check", `"${list}"`)}`,
		"}",
		`header_filter_by_lua_block { ${call("answer", `"${list}"`)} }`,
		"location @npm_login {",
		"  auth_basic off;",
		`  header_filter_by_lua_block { ${call("header")} }`,
		"  content_by_lua_block {",
		`    ${call(
			"refused",
			`"${list}"`,
			`table.concat({\n${encode(page())
				.map((line) => `      "${line}",`)
				.join("\n")}\n    })`,
		)}`,
		"  }",
		"}",
		endpoint("/.npm-login", "sign_in", list),
		endpoint("/.npm-login/enter", "enter", list),
		// Makes these known to nginx. Anywhere else it would empty them when it starts over inside of a request.
		endpoint("/.npm-login/out", "sign_out", list, ['  set $npm_login "";', '  set $npm_hints "";']),
		endpoint("/.npm-login/ticket", "vouch", list),
		END,
	].join("\n");

/** Takes the login page out of a host's nginx config. `loginList` is the list it was written for. */
export const readLoginPage = (stored: string): { config: string; loginPage: boolean; loginList: number } => {
	const start = stored.indexOf(START);
	const end = stored.indexOf(END, start);
	if (start < 0 || end < 0) {
		return { config: stored, loginPage: false, loginList: 0 };
	}
	const [, list] = stored.slice(start, end).match(/\.check\("(\d+)"\)/) ?? [];
	const parts = [stored.slice(0, start), stored.slice(end + END.length)];
	return {
		config: parts
			.map((part) => part.replace(/^\n|\n$/g, ""))
			.filter(Boolean)
			.join("\n"),
		loginPage: true,
		loginList: Number(list ?? 0),
	};
};

/** Adds the login page for an access list to a host's nginx config */
export const writeLoginPage = (config: string, list: number): string =>
	list ? [config, write(list)].filter(Boolean).join("\n") : config;

const withoutComments = (config = "") => config.replace(/^\s*#.*$/gm, "");

/**
 * Whether nginx config already does something the login page needs, which nginx refuses or which would break it.
 * In the config of a path, any page for errors replaces the ones of the whole host.
 */
export const conflictsWithLoginPage = (config: string, paths: (string | undefined)[] = []): boolean =>
	/(?:^|[;{}\s])(?:(?:rewrite|header_filter)_by_lua\w*|proxy_intercept_errors\s+on|expires\s+(?!off)|add_header\s+["']?Cache-Control|error_page\s+(?:\d+\s+)*401\b|location\s*(?:=\s*)?\/\.npm-login|location\s*@npm_login|uninitialized_variable_warn\s)/i.test(
		withoutComments(config),
	) ||
	paths.some((path) =>
		/(?:^|[;{}\s])(?:(?:rewrite|header_filter)_by_lua|proxy_intercept_errors\s+on|expires\s+(?!off)|add_header\s+["']?Cache-Control|error_page\s)/i.test(
			withoutComments(path),
		),
	);
