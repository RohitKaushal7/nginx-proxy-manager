/** An inclusive range of addresses. IPv4 and IPv6 never overlap. */
export interface Range {
	v: 4 | 6;
	from: bigint;
	to: bigint;
}

const parseV4 = (address: string): bigint | null => {
	const parts = address.split(".");
	if (parts.length !== 4 || !parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255)) {
		return null;
	}
	return parts.reduce((value, part) => value * 256n + BigInt(part), 0n);
};

const parseV6 = (address: string): bigint | null => {
	let text = address;
	// An IPv4 tail such as ::ffff:10.0.0.1 is the last two groups
	const tail = text.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
	if (tail) {
		const v4 = parseV4(tail[2]);
		if (v4 === null) {
			return null;
		}
		text = `${tail[1]}${(v4 >> 16n).toString(16)}:${(v4 & 0xffffn).toString(16)}`;
	}

	const halves = text.split("::");
	if (halves.length > 2) {
		return null;
	}
	const [head, rest] = halves.map((half) => (half ? half.split(":") : []));
	const missing = 8 - head.length - (rest?.length ?? 0);
	if (rest ? missing < 1 : missing !== 0) {
		return null;
	}
	const groups = rest ? [...head, ...Array<string>(missing).fill("0"), ...rest] : head;
	if (!groups.every((g) => /^[0-9a-f]{1,4}$/i.test(g))) {
		return null;
	}
	return groups.reduce((value, group) => value * 65536n + BigInt(`0x${group}`), 0n);
};

/** Reads an address or CIDR block. Returns null for "all" and anything invalid. */
export const parseRange = (address: string): Range | null => {
	const [ip, prefix, ...extra] = address.trim().split("/");
	const v = ip.includes(":") ? 6 : 4;
	const value = v === 6 ? parseV6(ip) : parseV4(ip);
	const bits = v === 6 ? 128 : 32;
	const size = prefix === undefined ? bits : Number(prefix);
	if (value === null || extra.length || prefix === "" || !Number.isInteger(size) || size < 0 || size > bits) {
		return null;
	}
	const span = 1n << BigInt(bits - size);
	const from = value - (value % span);
	return { v, from, to: from + span - 1n };
};

export const sizeOf = (range: Range): bigint => range.to - range.from + 1n;

export const contains = (outer: Range, inner: Range): boolean =>
	outer.v === inner.v && outer.from <= inner.from && outer.to >= inner.to;

/** Splits ranges into the part covered by `cut` and the rest */
export const split = (ranges: Range[], cut: Range): { inside: Range[]; outside: Range[] } => {
	const inside: Range[] = [];
	const outside: Range[] = [];
	for (const range of ranges) {
		if (range.v !== cut.v || range.to < cut.from || range.from > cut.to) {
			outside.push(range);
			continue;
		}
		// biome-ignore lint/complexity/useMathMinMax: Math.max can't take a bigint
		const from = range.from > cut.from ? range.from : cut.from;
		// biome-ignore lint/complexity/useMathMinMax: Math.min can't take a bigint
		const to = range.to < cut.to ? range.to : cut.to;
		inside.push({ v: range.v, from, to });
		if (range.from < from) {
			outside.push({ v: range.v, from: range.from, to: from - 1n });
		}
		if (range.to > to) {
			outside.push({ v: range.v, from: to + 1n, to: range.to });
		}
	}
	return { inside, outside };
};
