import { intl } from "src/locale";

/** What nginx answers with when no app is involved */
export interface PageContent {
	kind: "missing" | "html" | "folder";
	html: string;
	/** Tells browsers and search engines what kind of answer it is */
	status: number;
	/** Inside /data/pages */
	folder: string;
}

export interface PageAt extends PageContent {
	path: string;
}

export interface Pages {
	/** For the whole domain */
	page: PageContent;
	/** For single addresses */
	pages: PageAt[];
}

/** The only place files are served from. The rest of /data has NPM's database and private keys. */
export const PAGES_FOLDER = "/data/pages/";

export const missing: PageContent = { kind: "missing", html: "", status: 200, folder: "" };

/**
 * NPM has no field for pages, so they are kept in the host's nginx config, between these lines.
 * The HTML is encoded, because nginx has no way to write every text, and limits how long a line can be.
 */
const START = "# Pages: start. Made on the page of this host, so change them there.";
const END = "# Pages: end.";
const LINE = 1000;

const encode = (text: string): string => {
	let binary = "";
	for (const byte of new TextEncoder().encode(text)) {
		binary += String.fromCharCode(byte);
	}
	return btoa(binary);
};

const decode = (text: string): string =>
	new TextDecoder("utf-8", { ignoreBOM: true }).decode(Uint8Array.from(atob(text), (char) => char.charCodeAt(0)));

const writeHtml = (location: string, { html, status }: PageContent): string => {
	const lines = encode(html).match(new RegExp(`.{1,${LINE}}`, "g")) ?? [];
	return [
		`location ${location} {`,
		"  content_by_lua_block {",
		`    ngx.status = ${status}`,
		'    ngx.header.content_type = "text/html; charset=utf-8"',
		"    ngx.print(ngx.decode_base64(table.concat({",
		...lines.map((line) => `      "${line}",`),
		"    })))",
		"  }",
		"}",
	].join("\n");
};

// Without the domain, so visitors keep the port and protocol they came with
const RELATIVE = "  absolute_redirect off;\n";

const writeRedirect = (from: string, to: string): string =>
	`location = ${from} {\n${RELATIVE}  return 301 ${encodeURI(to)};\n}`;

const writeFolder = (path: string, folder: string): string =>
	path === "/"
		? `location / {\n${RELATIVE}  root ${PAGES_FOLDER}${folder};\n  index index.html;\n}`
		: [
				writeRedirect(path, `${path}/`),
				`location ^~ ${path}/ {\n${RELATIVE}  alias ${PAGES_FOLDER}${folder}/;\n  index index.html;\n}`,
			].join("\n");

const writeOne = ({ path, ...content }: PageAt): string[] => {
	if (content.kind === "missing") {
		return [];
	}
	if (content.kind === "folder") {
		return [writeFolder(path, content.folder)];
	}
	return path === "/"
		? [writeHtml("/", content)]
		: [writeHtml(`= ${path}`, content), writeRedirect(`${path}/`, path)];
};

/** Adds the pages to the host's own nginx config */
export const writePages = (config: string, { page, pages }: Pages): string => {
	const blocks = [...pages, { path: "/", ...page }].flatMap(writeOne);
	return blocks.length ? [config, START, ...blocks, END].filter(Boolean).join("\n") : config;
};

const HTML =
	/^location (?:= )?(\/\S*) \{\n {2}content_by_lua_block \{\n {4}ngx\.status = (\d{3})\n {4}ngx\.header[^\n]*\n {4}ngx\.print[^\n]*\n((?: {6}"[^"\n]*",\n)*) {4}\}\)\)\)\n {2}\}\n\}\n(?:location = [^\n]*\n {2}absolute_redirect off;\n {2}return 301 [^\n]*\n\}\n)?/;
const ROOT =
	/^location \/ \{\n {2}absolute_redirect off;\n {2}root \/data\/pages\/([^\s;]+);\n {2}index index\.html;\n\}\n/;
const FOLDER =
	/^location = (\/\S+) \{\n {2}absolute_redirect off;\n {2}return 301 [^\n]*\n\}\nlocation \^~ [^\n]*\n {2}absolute_redirect off;\n {2}alias \/data\/pages\/([^\s;]+)\/;\n {2}index index\.html;\n\}\n/;

const readOne = (text: string): { length: number; at: PageAt } | null => {
	const html = text.match(HTML);
	if (html) {
		const encoded = html[3].replace(/[^A-Za-z0-9+/=]/g, "");
		return {
			length: html[0].length,
			at: { path: html[1], ...missing, kind: "html", status: Number(html[2]), html: decode(encoded) },
		};
	}
	const root = text.match(ROOT);
	if (root) {
		return { length: root[0].length, at: { path: "/", ...missing, kind: "folder", folder: root[1] } };
	}
	const folder = text.match(FOLDER);
	return folder
		? { length: folder[0].length, at: { path: folder[1], ...missing, kind: "folder", folder: folder[2] } }
		: null;
};

/**
 * Takes the pages out of a host's nginx config. When the part between the lines isn't exactly what this
 * page writes, someone changed it by hand. Then all of it stays config, so nothing is ever lost.
 */
export const readPages = (stored: string): Pages & { config: string } => {
	const asConfig = { config: stored, page: missing, pages: [] };
	const start = stored.indexOf(START);
	if (start < 0 || !stored.endsWith(END) || (start > 0 && stored[start - 1] !== "\n")) {
		return asConfig;
	}
	const found: PageAt[] = [];
	let rest = stored.slice(start + START.length + 1, -END.length);
	try {
		while (rest) {
			const one = readOne(rest);
			if (!one) {
				return asConfig;
			}
			found.push(one.at);
			rest = rest.slice(one.length);
		}
	} catch {
		return asConfig;
	}
	const { path: _, ...page } = found.find(({ path }) => path === "/") ?? { ...missing, path: "/" };
	const read = {
		config: stored.slice(0, Math.max(start - 1, 0)),
		page,
		pages: found.filter(({ path }) => path !== "/"),
	};
	return writePages(read.config, read) === stored ? read : asConfig;
};

/** Whether there are pages in here that were changed by hand, which this page can't read any more */
export const hasLostPages = (config: string): boolean => config.includes(START);

/** Whether nginx config already has one of the locations a page would add, which nginx refuses */
export const hasLocation = (config: string, { path, kind }: PageAt): boolean => {
	const name = path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const exact = `=\\s*${name}/?`;
	const prefix = kind === "folder" ? `|(?:\\^~\\s*)?${name}/` : "";
	return new RegExp(`(?:^|[;{}\\s])location\\s*(?:${exact}${prefix})\\s*\\{`).test(config);
};

/** Whether nginx config answers for the whole domain itself, the way NPM looks for it */
export const answersEverything = (config: string): boolean =>
	/^(?:.*;)?\s*location\s*(?:\^~\s*)?\/\s*\{/im.test(config);

/** What a visitor gets, in a few words */
export const describePage = ({ kind, folder }: PageContent): string =>
	kind === "folder" ? `${PAGES_FOLDER}${folder}` : intl.formatMessage({ id: `ui.page.${kind}` });
