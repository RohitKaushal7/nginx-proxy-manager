import type { DeadHost } from "src/api/backend";
import {
	answersEverything,
	hasLocation,
	hasLostPages,
	missing,
	type PageAt,
	type PageContent,
	type Pages,
	readPages,
	writePages,
} from "src/features/hosts/lib/page";
import { type SiteDraft, tidyDomains } from "./draft";
import { toSite, toSitePayload } from "./redirection";
import { newSite } from "./suggest";
import { type Problem, type Problems, required, validateSite } from "./validate";

export interface DeadDraft extends SiteDraft, Pages {}

// Encoded it grows by a third, and with some databases NPM only has room for 64 KB
const MAX_CONFIG = 60_000;
const FOLDER = /^[\w-][\w.-]*(?:\/[\w-][\w.-]*)*$/;
const PATH = /^\/[^\s;{}"'\\$#?/]+(?:\/[^\s;{}"'\\$#?/]+)*$/;

export const toDeadDraft = (host: DeadHost): DeadDraft => {
	const { config, page, pages } = readPages(host.advancedConfig ?? "");
	return { ...toSite(host), advancedConfig: config, page, pages };
};

export const newDead = (): DeadDraft => ({ ...newSite, page: missing, pages: [] });

/** Only what the chosen kind uses. The draft keeps the rest, for when the choice is changed back. */
const tidyContent = ({ kind, html, status, folder }: PageContent): PageContent => ({
	...missing,
	kind,
	...(kind === "html" ? { html, status } : {}),
	...(kind === "folder"
		? {
				folder: folder
					.trim()
					.replace(/^\/data\/pages\//, "")
					.replace(/^\/+|\/+$/g, ""),
			}
		: {}),
});

/** nginx compares addresses decoded, while browsers copy them encoded */
const decodePath = (path: string): string => {
	try {
		return decodeURIComponent(path);
	} catch {
		return path;
	}
};

const tidyPath = (path: string): string => {
	const trimmed = decodePath(path.trim()).replace(/\/+$/, "");
	return trimmed && !trimmed.startsWith("/") ? `/${trimmed}` : trimmed;
};

export const tidyDead = (draft: DeadDraft, saved?: DeadDraft): DeadDraft => ({
	...draft,
	domainNames: tidyDomains(draft, saved),
	page: tidyContent(draft.page),
	pages: draft.pages.map((at): PageAt => ({ path: tidyPath(at.path), ...tidyContent(at) })),
});

export const toDeadPayload = ({ page, pages, ...draft }: DeadDraft, isAdmin: boolean): Record<string, any> =>
	toSitePayload({ ...draft, advancedConfig: writePages(draft.advancedConfig, { page, pages }) }, isAdmin);

const checkContent = ({ kind, html, folder }: PageContent, prefix: string, problems: Problems) => {
	if (kind === "html" && !html.trim()) {
		problems[`${prefix}html`] = required;
	}
	if (kind === "folder" && !FOLDER.test(folder)) {
		problems[`${prefix}folder`] = folder ? { id: "ui.problem.folder" } : required;
	}
};

const checkPath = (at: PageAt, others: Set<string>, config: string): Problem | undefined => {
	const { path } = at;
	if (!path) {
		return required;
	}
	if (!PATH.test(path) || /\/\.\.?(?:\/|$)/.test(path)) {
		return { id: "ui.problem.page-path" };
	}
	if (/^\/\.well-known\/acme-challenge(?:\/|$)/.test(path)) {
		return { id: "ui.problem.page-acme" };
	}
	if (others.has(path)) {
		return { id: "ui.problem.path-twice" };
	}
	return hasLocation(config, at) ? { id: "ui.problem.page-location" } : undefined;
};

/** The choice that takes the most room, which is the one to change when everything is too big */
const findBiggest = ({ page, pages }: Pages): string =>
	pages.reduce(
		(biggest, { html }, index) =>
			html.length > biggest.size ? { field: `pages.${index}.kind`, size: html.length } : biggest,
		{ field: "page.kind", size: page.html.length },
	).field;

export const validateDead = (draft: DeadDraft, saved?: DeadDraft): Problems => {
	const { page, pages, advancedConfig } = draft;
	const problems = validateSite(draft);
	const paths = new Set<string>();
	pages.forEach((at, index) => {
		const problem = checkPath(at, paths, advancedConfig);
		if (problem) {
			problems[`pages.${index}.path`] = problem;
		}
		paths.add(at.path);
		checkContent(at, `pages.${index}.`, problems);
	});
	checkContent(page, "page.", problems);

	const written = writePages(advancedConfig, draft);
	// What is stored already fits, and someone else's config is none of this page's business
	if (written === advancedConfig || (saved && written === writePages(saved.advancedConfig, saved))) {
		return problems;
	}
	if (hasLostPages(advancedConfig)) {
		problems["page.kind"] = { id: "ui.problem.page-changed" };
	} else if (page.kind !== "missing" && answersEverything(advancedConfig)) {
		problems["page.kind"] = { id: "ui.problem.page-config" };
	} else if (written.length > MAX_CONFIG) {
		problems[findBiggest(draft)] = { id: "ui.problem.page-size" };
	}
	return problems;
};

/** Something to start from, instead of an empty box */
export const STARTER = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Back soon</title>
  <style>
    :root { color-scheme: light dark; }
    body {
      min-height: 100vh; margin: 0; padding: 2rem; box-sizing: border-box;
      display: grid; place-content: center; text-align: center;
      font: 1.1rem/1.5 system-ui, sans-serif;
    }
    h1 { margin: 0; font-size: clamp(2rem, 8vw, 4rem); letter-spacing: -0.03em; line-height: 1.1; }
    p { opacity: 0.7; }
  </style>
</head>
<body>
  <h1>Back soon</h1>
  <p>This site is being worked on. Please try again later.</p>
</body>
</html>
`;
