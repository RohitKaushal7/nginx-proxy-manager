import { describe, expect, it } from "vitest";
import { linePath, lineWidth } from "./lines";

const orb = { x: 100, y: 50, r: 29 };

describe("linePath", () => {
	it("runs straight to a gate at the same height", () => {
		expect(linePath({ orb, gate: { x: 200, y: 52 }, index: 0, total: 3, rtl: false })).toEqual({
			d: "M100 52H200",
			length: 100,
		});
	});

	it("runs down beside the other lines and turns into its gate", () => {
		const line = linePath({ orb, gate: { x: 200, y: 300 }, index: 1, total: 3, rtl: false });
		expect(line.d).toBe("M100 50V286Q100 300 114 300H200");
		expect(line.length).toBe(350);
	});

	it("puts the first line nearest to the gates, so lines never cross", () => {
		const startX = (index: number, rtl: boolean) =>
			Number(
				linePath({ orb, gate: { x: rtl ? 0 : 200, y: 300 }, index, total: 3, rtl }).d.match(/^M([\d.]+)/)?.[1],
			);
		expect([0, 1, 2].map((i) => startX(i, false))).toEqual([109, 100, 91]);
		expect([0, 1, 2].map((i) => startX(i, true))).toEqual([91, 100, 109]);
	});

	it("mirrors for right-to-left", () => {
		expect(linePath({ orb, gate: { x: 0, y: 300 }, index: 1, total: 3, rtl: true }).d).toBe(
			"M100 50V286Q100 300 86 300H0",
		);
	});

	it("draws thinner lines when there are many, so they stay apart", () => {
		expect(lineWidth(orb.r, 5)).toBe(3);
		expect(lineWidth(orb.r, 13)).toBeCloseTo(2.1, 1);
	});

	it("keeps many lines inside the visitor circle", () => {
		const { d } = linePath({ orb, gate: { x: 200, y: 900 }, index: 19, total: 20, rtl: false });
		expect(Number(d.match(/^M([\d.]+)/)?.[1])).toBeGreaterThan(orb.x - orb.r);
	});
});
