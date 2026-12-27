import type { DeadHost } from "src/api/backend";
import {
	answersEverything,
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
import { type Problems, required, validateSite } from "./validate";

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

const tidyPath = (path: string): string => {
	const trimmed = path.trim().replace(/\/+$/, "");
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

export const validateDead = (draft: DeadDraft): Problems => {
	const { page, pages, advancedConfig } = draft;
	const problems = validateSite(draft);
	const paths = new Set<string>();
	pages.forEach(({ path, ...content }, index) => {
		const field = `pages.${index}.path`;
		if (!path) {
			problems[field] = required;
		} else if (!PATH.test(path)) {
			problems[field] = { id: "ui.problem.page-path" };
		} else if (paths.has(path)) {
			problems[field] = { id: "ui.problem.path-twice" };
		}
		paths.add(path);
		checkContent(content, `pages.${index}.`, problems);
	});
	if (page.kind !== "missing" && answersEverything(advancedConfig)) {
		problems["page.kind"] = { id: "ui.problem.page-config" };
	}
	checkContent(page, "page.", problems);
	if (writePages(advancedConfig, draft).length > MAX_CONFIG) {
		problems["page.kind"] = { id: "ui.problem.page-size" };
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
