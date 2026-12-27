interface Point {
	x: number;
	y: number;
}

interface Args {
	orb: Point & { r: number };
	gate: Point;
	/** Position of the group, from the top */
	index: number;
	total: number;
	rtl: boolean;
}

const CORNER = 14;
const SPACING = 9;
const WIDTH = 3;

const lineSpacing = (radius: number, total: number) => Math.min(SPACING, (radius * 2 - 12) / Math.max(total, 2));

export const lineWidth = (radius: number, total: number): number => Math.min(WIDTH, lineSpacing(radius, total) * 0.6);

/** The line from the visitor to a gate. Lines run side by side, the first one nearest to the gates. */
export const linePath = ({ orb, gate, index, total, rtl }: Args): { d: string; length: number } => {
	if (Math.abs(gate.y - orb.y) < orb.r) {
		return { d: `M${orb.x} ${gate.y}H${gate.x}`, length: Math.abs(gate.x - orb.x) };
	}
	const direction = rtl ? -1 : 1;
	const x = orb.x + ((total - 1) / 2 - index) * lineSpacing(orb.r, total) * direction;
	return {
		d: `M${x} ${orb.y}V${gate.y - CORNER}Q${x} ${gate.y} ${x + CORNER * direction} ${gate.y}H${gate.x}`,
		length: Math.abs(gate.y - orb.y) + Math.abs(gate.x - x),
	};
};
