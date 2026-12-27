import { describe, expect, it } from "vitest";
import { chosenIcon, findIcon, LETTER, searchIcons, suggestIcons, withIcon } from "./appIcon";

const names = new Set([
	"jellyfin",
	"immich",
	"paperless-ngx",
	"home-assistant",
	"adguard-home",
	"code",
	"memos",
	"x",
	"home-assistant-alt",
]);

describe("findIcon", () => {
	it.each([
		["jellyfin", "media.example.com", "jellyfin"],
		["10.0.0.2", "immich.example.com", "immich"],
		["memos", "code.example.com", "memos"],
		["paperless", "docs.example.com", "paperless-ngx"],
		["homeassistant", "x.example.com", "home-assistant"],
		["10.0.0.2", "ha.example.com", "home-assistant"],
		["immich-server", "photos.example.com", "immich"],
		["Jellyfin", "x.example.com", "jellyfin"],
		["code-server", "x.example.com", "code"],
	])("finds the icon of %s at %s", (host, domain, icon) => {
		expect(findIcon(names, host, domain)).toBe(icon);
	});

	it("finds nothing for an unknown app", () => {
		expect(findIcon(names, "10.0.0.2", "cpamc.example.com")).toBeNull();
		expect(findIcon(names, "", "")).toBeNull();
	});

	it("doesn't take a single letter for an app", () => {
		expect(findIcon(names, "10.0.0.2", "x.example.com")).toBeNull();
	});
});

describe("picking one", () => {
	it("keeps what else is noted about the host", () => {
		const meta = { nginxOnline: true };
		expect(withIcon(meta, "plex")).toEqual({ nginxOnline: true, icon: "plex" });
		expect(chosenIcon({ meta: withIcon(meta, LETTER) })).toBe(LETTER);
		expect(chosenIcon({ meta })).toBeUndefined();
		expect(withIcon({ ...meta, icon: "plex" }, undefined)).toEqual(meta);
	});

	it("finds icons by any word, the closest first", () => {
		expect(searchIcons(names, "Home assistant")).toEqual(["home-assistant", "home-assistant-alt"]);
		expect(searchIcons(names, "home")).toEqual(
			["home-assistant", "adguard-home", "home-assistant-alt"].sort((a, b) =>
				a.startsWith("home") === b.startsWith("home") ? 0 : a.startsWith("home") ? -1 : 1,
			),
		);
		expect(searchIcons(names, "nothing")).toEqual([]);
	});

	it("starts with names like that of the host", () => {
		expect(suggestIcons(names, "10.0.0.2", "home.example.com")[0]).toBe("home-assistant");
		expect(suggestIcons(names, "immich-server", "photos.example.com")[0]).toBe("immich");
		expect(suggestIcons(names, "", "")).toContain("jellyfin");
	});
});
