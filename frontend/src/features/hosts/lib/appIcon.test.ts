import { describe, expect, it } from "vitest";
import { findIcon } from "./appIcon";

const names = new Set(["jellyfin", "immich", "paperless-ngx", "home-assistant", "adguard-home", "code", "memos"]);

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
});
