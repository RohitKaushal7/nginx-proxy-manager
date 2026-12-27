import { fireEvent, screen } from "@testing-library/react";

/** Opens a Select with the keyboard and picks an option by its label */
export const pick = (select: HTMLElement, option: string | RegExp) => {
	fireEvent.keyDown(select, { key: "Enter" });
	fireEvent.keyDown(screen.getByRole("option", { name: option }), { key: "Enter" });
};
