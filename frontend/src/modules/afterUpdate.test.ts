import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadNewVersion } from "./afterUpdate";

describe("loadNewVersion", () => {
	const reload = vi.fn();
	const assign = vi.fn();
	beforeEach(() => {
		sessionStorage.clear();
		reload.mockClear();
		assign.mockClear();
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue({}));
		vi.spyOn(window.location, "reload").mockImplementation(reload);
		vi.spyOn(window.location, "assign").mockImplementation(assign);
	});
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
		vi.useRealTimers();
	});

	it("loads the page again, past what the browser kept", async () => {
		await loadNewVersion();
		expect(fetch).toHaveBeenCalledWith(window.location.href, { cache: "reload" });
		expect(reload).toHaveBeenCalledOnce();
	});

	it("goes on to where someone was going", async () => {
		await loadNewVersion("http://localhost:3000/certificates");
		expect(assign).toHaveBeenCalledWith("http://localhost:3000/certificates");
		expect(reload).not.toHaveBeenCalled();
	});

	it("doesn't keep trying when that didn't help", async () => {
		vi.useFakeTimers();
		expect(await loadNewVersion()).toBe(true);
		expect(await loadNewVersion()).toBe(false);
		expect(reload).toHaveBeenCalledOnce();
		vi.advanceTimersByTime(11_000);
		expect(await loadNewVersion()).toBe(true);
	});
});
