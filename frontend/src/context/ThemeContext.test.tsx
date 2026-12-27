import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider, useTheme } from "./ThemeContext";

let dark = false;
let listeners: (() => void)[] = [];

const setSystem = (value: boolean) => {
	dark = value;
	act(() => {
		for (const listener of listeners) {
			listener();
		}
	});
};

const Probe = () => {
	const { theme, toggleTheme } = useTheme();
	return (
		<button type="button" onClick={toggleTheme}>
			{theme}
		</button>
	);
};

const show = () =>
	render(
		<ThemeProvider>
			<Probe />
		</ThemeProvider>,
	);

describe("ThemeProvider", () => {
	beforeEach(() => {
		dark = false;
		listeners = [];
		localStorage.clear();
		vi.stubGlobal("matchMedia", () => ({
			get matches() {
				return dark;
			},
			addEventListener: (_: string, listener: () => void) => listeners.push(listener),
			removeEventListener: (_: string, listener: () => void) => {
				listeners = listeners.filter((l) => l !== listener);
			},
		}));
	});

	afterEach(() => {
		cleanup();
		vi.unstubAllGlobals();
	});

	it("follows the system without storing anything", () => {
		show();
		expect(screen.getByRole("button")).toHaveTextContent("light");
		setSystem(true);
		expect(screen.getByRole("button")).toHaveTextContent("dark");
		expect(document.documentElement.dataset.theme).toBe("dark");
		expect(localStorage.length).toBe(0);
	});

	it("stops following the system once the user picks a theme, also after a reload", () => {
		show();
		act(() => screen.getByRole("button").click());
		expect(screen.getByRole("button")).toHaveTextContent("dark");
		setSystem(true);
		setSystem(false);
		expect(screen.getByRole("button")).toHaveTextContent("dark");

		cleanup();
		show();
		expect(screen.getByRole("button")).toHaveTextContent("dark");
	});
});
