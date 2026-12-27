import { readLoginPage } from "./loginPage";

// Directives that decide who gets in, or that may hide such directives in another file
const ACCESS =
	/^(?:auth_request|auth_basic|auth_jwt|allow|deny|satisfy|include|return|js_access|access_by_lua\S*)(?:\s|$)/;
const REFUSES = /\b(?:return\s+4\d\d|deny)\b/;
const OWN_ROOT = /^location\s+(?:\^~\s*)?\/$/;

/**
 * Whether a host's own nginx config has a say in who gets in, next to or instead of its access list.
 * Only looks at the top level: rules for one location, such as hiding .htaccess, don't change the host.
 */
export const decidesAccess = (stored: string): boolean => {
	// The login page only passes logins on to the access list
	const { config } = readLoginPage(stored);
	let depth = 0;
	let statement = "";
	let block = "";
	let body = "";

	for (let i = 0; i < config.length; i++) {
		const char = config[i];
		if (char === '"' || char === "'") {
			// Quoted text is a value, never a directive
			const end = config.indexOf(char, i + 1);
			statement += " value";
			i = end < 0 ? config.length : end;
		} else if (char === "#" && (i === 0 || /[\s;{}]/.test(config[i - 1]))) {
			const end = config.indexOf("\n", i);
			i = end < 0 ? config.length : end;
		} else if (char === "{") {
			if (depth === 0) {
				block = statement.trim();
				body = "";
				if (OWN_ROOT.test(block.replace(/\s+/g, " "))) {
					return true;
				}
			}
			depth++;
			statement = "";
		} else if (char === "}") {
			depth--;
			if (depth === 0 && /^if\b/.test(block) && REFUSES.test(body)) {
				return true;
			}
			statement = "";
		} else if (char === ";") {
			if (depth === 0 && ACCESS.test(statement.trim())) {
				return true;
			}
			body += `${statement};`;
			statement = "";
		} else {
			statement += char;
		}
	}
	return false;
};
