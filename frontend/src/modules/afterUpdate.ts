const KEY = "reloaded-at";

/**
 * NPM was updated while this page was open, or the browser kept an older copy of it. The files it asks for are gone
 * then. Gets the new page, at most once in a while in case that isn't what is wrong.
 */
export const loadNewVersion = async (to = window.location.href) => {
	if (Date.now() - Number(sessionStorage.getItem(KEY)) < 10_000) {
		return false;
	}
	sessionStorage.setItem(KEY, `${Date.now()}`);
	// The server doesn't say how long the page can be kept, so the browser decides that by itself
	await fetch("/", { cache: "reload" }).catch(() => {});
	await fetch(to, { cache: "reload" }).catch(() => {});
	if (to === window.location.href) {
		window.location.reload();
	} else {
		window.location.assign(to);
	}
	return true;
};
