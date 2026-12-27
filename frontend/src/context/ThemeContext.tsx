import type React from "react";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";

const StorageKey = "tabler-theme";
export const Light = "light";
export const Dark = "dark";

// Define theme types
export type Theme = "light" | "dark";

interface ThemeContextType {
	theme: Theme;
	toggleTheme: () => void;
	setTheme: (theme: Theme) => void;
	getTheme: () => Theme;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

interface ThemeProviderProps {
	children: ReactNode;
}

const getBrowserDefault = (): Theme => {
	if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
		return Dark;
	}
	return Light;
};

export const ThemeProvider: React.FC<ThemeProviderProps> = ({ children }) => {
	// Only what the user picked is stored. Until then the system decides, also while the page is open.
	const [picked, setPicked] = useState(() => localStorage.getItem(StorageKey) as Theme | null);
	const [system, setSystem] = useState(getBrowserDefault);
	const theme = picked ?? system;

	useEffect(() => {
		const query = window.matchMedia("(prefers-color-scheme: dark)");
		const onChange = () => setSystem(getBrowserDefault());
		query.addEventListener("change", onChange);
		return () => query.removeEventListener("change", onChange);
	}, []);

	const setTheme = (newTheme: Theme) => {
		localStorage.setItem(StorageKey, newTheme);
		setPicked(newTheme);
	};

	const toggleTheme = () => {
		setTheme(theme === Light ? Dark : Light);
	};

	const getTheme = () => {
		return theme;
	};

	document.documentElement.setAttribute("data-theme", theme);
	return <ThemeContext.Provider value={{ theme, toggleTheme, setTheme, getTheme }}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextType {
	const context = useContext(ThemeContext);
	if (!context) {
		throw new Error("useTheme must be used within a ThemeProvider");
	}
	return context;
}
