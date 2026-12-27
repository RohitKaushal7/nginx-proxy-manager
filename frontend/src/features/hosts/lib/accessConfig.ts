import { readLoginPage } from "./loginPage";

interface Block {
	/** Such as "location /api" */
	name: string;
	/** Directives right inside it */
	own: string[];
	/** Also those in blocks further in */
	all: string[];
}

interface Config {
	directives: string[];
	blocks: Block[];
	/** Blocks inside a block */
	nested: Block[];
}

const isStart = (before: string | undefined) => before === undefined || /[\s;{}]/.test(before);

/** Reads nginx config the way nginx splits it. Quoted text becomes "value", because it is never a directive. */
const read = (config: string): Config => {
	const directives: string[] = [];
	const blocks: Block[] = [];
	const nested: Block[] = [];
	const open: Block[] = [];
	let statement = "";

	for (let i = 0; i < config.length; i++) {
		const char = config[i];
		// Only at the start of a word do these mean something else
		const starts = isStart(config[i - 1]);
		if (char === "\\") {
			statement += config.slice(i, i + 2);
			i++;
		} else if (starts && (char === '"' || char === "'")) {
			let end = i + 1;
			while (end < config.length && config[end] !== char) {
				end += config[end] === "\\" ? 2 : 1;
			}
			// What a location is about can be in quotes
			statement += /^\s*location\b/.test(statement) ? config.slice(i + 1, end) : "value";
			i = end;
		} else if (starts && char === "#") {
			const end = config.indexOf("\n", i);
			i = end < 0 ? config.length : end;
		} else if (char === "$" && config[i + 1] === "{") {
			const end = config.indexOf("}", i);
			i = end < 0 ? config.length : end;
			statement += "$value";
		} else if (char === "{") {
			const block = { name: statement.trim().replace(/\s+/g, " "), own: [], all: [] };
			(open.length ? nested : blocks).push(block);
			open.push(block);
			statement = "";
		} else if (char === "}") {
			open.pop();
			statement = "";
		} else if (char === ";") {
			const directive = statement.trim().replace(/\s+/g, " ");
			(open[open.length - 1]?.own ?? directives).push(directive);
			for (const block of open) {
				block.all.push(directive);
			}
			statement = "";
		} else {
			statement += char;
		}
	}
	return { directives, blocks, nested };
};

// Directives that decide who gets in, or that may hide such directives in another file
const ACCESS =
	/^(?:auth_request|auth_basic|auth_jwt|allow|deny|satisfy|include|return|js_access|access_by_lua\S*)(?:\s|$)/;
// Also those that run before nginx looks at who may come in. Its code can't be read as config.
const LUA = /^(?:access|rewrite|server_rewrite)_by_lua_block$/;
const isLocation = ({ name }: Block) => /^location\b/.test(name);

/** Whether a location is about every address of the site */
const isWholeSite = ({ name }: Block): boolean => {
	const [, modifier = "", path = ""] = /^location\s*(=|~\*|~|\^~)?\s*(.*)$/.exec(name) ?? [];
	if (!modifier.startsWith("~")) {
		return modifier !== "=" && path === "/";
	}
	try {
		const pattern = new RegExp(path, modifier === "~*" ? "i" : "");
		return ["/", "/some/page", "/file.js"].every((address) => pattern.test(address));
	} catch {
		return false;
	}
};

/** Whether nobody gets anything there, such as the usual rule that hides .htaccess */
const refusesAll = ({ own }: Block): boolean =>
	own.some((directive) => /^(?:return 4\d\d\b|internal$)/.test(directive)) ||
	(own.includes("deny all") && !own.some((directive) => /^(?:allow|satisfy)\s/.test(directive)));

/**
 * Whether a host's own nginx config has a say in who gets in, next to or instead of its access list. Rules for one
 * location don't count, see `opensPaths`.
 */
export const decidesAccess = (stored: string): boolean => {
	// The login page only passes logins on to the access list
	const { directives, blocks } = read(readLoginPage(stored).config);
	return (
		directives.some((directive) => ACCESS.test(directive)) ||
		blocks.some(
			(block) =>
				LUA.test(block.name) ||
				(isLocation(block) && isWholeSite(block)) ||
				(/^if\b/.test(block.name) &&
					block.own.some((directive) => /^(?:return\s+4\d\d|deny)\b/.test(directive))),
		)
	);
};

/**
 * Whether the config of a host has a location of its own. NPM only puts the access list in the locations it writes, so
 * whatever is there is open, unless the location refuses everyone.
 */
export const opensPaths = (stored: string): boolean =>
	read(readLoginPage(stored).config).blocks.some((block) => isLocation(block) && !refusesAll(block));

/** The same for the config of a custom path. A location in there keeps the access list, unless it has its own rules. */
export const changesWithin = (config: string): boolean => {
	const { blocks, nested } = read(config);
	return [...blocks, ...nested].some(
		(block) =>
			isLocation(block) &&
			!refusesAll(block) &&
			block.own.some((directive) => ACCESS.test(directive) && !directive.startsWith("return")),
	);
};
