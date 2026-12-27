/** Builds certificates for tests, so no real ones have to be kept in the repository */
const value = (tag: number, ...parts: (number[] | string)[]): number[] => {
	const body = parts.flatMap((part) => (typeof part === "string" ? [...new TextEncoder().encode(part)] : part));
	const length = body.length < 128 ? [body.length] : [0x82, Math.floor(body.length / 256), body.length % 256];
	return [tag, ...length, ...body];
};

const SEQUENCE = 0x30;
const sequence = (...parts: number[][]) => value(SEQUENCE, ...parts);
const id = (...bytes: number[]) => value(0x06, bytes);

interface Options {
	/** Domains, or addresses as four numbers */
	names?: (string | number[])[];
	commonName?: string;
	from?: string;
	to?: string;
	isAuthority?: boolean;
	/** Common name of the one that signed it. Leave out for a self-signed one. */
	issuer?: string;
	/** Any number that stands for the key */
	key?: number;
}

const point = (key: number) => [0x04, key, 1, 2, 3];
const pem = (label: string, der: number[]) => {
	const lines = btoa(String.fromCharCode(...der)).match(/.{1,64}/g) ?? [];
	return `-----BEGIN ${label}-----\n${lines.join("\n")}\n-----END ${label}-----`;
};

/** Dates as in the file: "260101000000Z", or with four digits for the year from 2050 on */
export const makePem = (options: Options): string => {
	const {
		names = [],
		commonName,
		from = "260101000000Z",
		to = "490101000000Z",
		isAuthority,
		issuer,
		key = 1,
	} = options;
	const time = (text: string) => value(text.length > 13 ? 0x18 : 0x17, text);
	const extensions = [
		...(isAuthority
			? [sequence(id(0x55, 0x1d, 0x13), value(1, [0xff]), value(4, sequence(value(1, [0xff]))))]
			: []),
		...(names.length
			? [
					sequence(
						id(0x55, 0x1d, 0x11),
						value(4, sequence(...names.map((name) => value(typeof name === "string" ? 0x82 : 0x87, name)))),
					),
				]
			: []),
	];
	const nameOf = (text?: string) =>
		text ? sequence(value(0x31, sequence(id(0x55, 0x04, 0x03), value(0x0c, text)))) : sequence();
	const signed = sequence(
		value(0xa0, value(2, [2])),
		value(2, [1]),
		sequence(id(0x2a)),
		nameOf(issuer ?? commonName),
		sequence(time(from), time(to)),
		nameOf(commonName),
		sequence(sequence(id(0x2a)), value(3, [0, ...point(key)])),
		...(extensions.length ? [value(0xa3, sequence(...extensions))] : []),
	);
	return pem("CERTIFICATE", sequence(signed, sequence(id(0x2a)), value(3, [0, 1])));
};

/** A private key that belongs to the certificates made with the same `key` */
export const makeKey = (key = 1, label = "PRIVATE KEY"): string => {
	const inner = sequence(value(2, [1]), value(4, [9]), value(0xa1, value(3, [0, ...point(key)])));
	const wrapped = sequence(value(2, [0]), sequence(id(0x2a)), value(4, inner));
	return pem(label, label === "PRIVATE KEY" ? wrapped : inner);
};
