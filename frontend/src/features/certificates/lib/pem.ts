/** What a browser would read from a certificate */
export interface CertificateInfo {
	/** Domains and addresses it is valid for */
	names: string[];
	from: Date;
	to: Date;
	/** Meant for signing other certificates */
	isAuthority: boolean;
	/** Who it is about, and who signed it, as comparable text */
	subject: string;
	issuer: string;
	/** Identifies its key. A private key with the same one belongs to it. */
	key: string | null;
}

export interface PemBlock {
	kind: "certificate" | "key" | "locked-key";
	/** The block itself, with its first and last line */
	text: string;
}

const BLOCK = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/g;

/** The certificates and private keys in a file. Anything else in it is skipped. */
export const readBlocks = (text: string): PemBlock[] =>
	[...text.replace(/\r\n?/g, "\n").matchAll(BLOCK)].flatMap(([block, label, body]): PemBlock[] => {
		if (label === "CERTIFICATE" || label === "X509 CERTIFICATE" || label === "TRUSTED CERTIFICATE") {
			return [{ kind: "certificate", text: block }];
		}
		if (label.endsWith("PRIVATE KEY")) {
			const locked = label.startsWith("ENCRYPTED") || /Proc-Type:.*ENCRYPTED/.test(body);
			return [{ kind: locked ? "locked-key" : "key", text: block }];
		}
		return [];
	});

/** One value of a certificate, which is a tree of tagged values (DER) */
interface Value {
	tag: number;
	bytes: Uint8Array;
}

const readValues = (bytes: Uint8Array): Value[] => {
	const values: Value[] = [];
	let at = 0;
	while (at < bytes.length) {
		const tag = bytes[at];
		let length = bytes[at + 1];
		let start = at + 2;
		if (length > 0x80) {
			const size = length - 0x80;
			length = bytes.subarray(start, start + size).reduce((sum, byte) => sum * 256 + byte, 0);
			start += size;
		}
		if (!(length >= 0) || start + length > bytes.length) {
			throw new Error("Not a certificate");
		}
		values.push({ tag, bytes: bytes.subarray(start, start + length) });
		at = start + length;
	}
	return values;
};

const toHex = (bytes: Uint8Array) => [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
const toText = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

const decode = (block: string): Uint8Array => {
	const base64 = block.replace(/-----[^-]+-----/g, "").replace(/\s/g, "");
	return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
};

// Text can be stored in different ways, which the tag tells
const ENCODINGS: Record<number, string> = { 20: "latin1", 30: "utf-16be" };
const readText = ({ tag, bytes }: Value) => new TextDecoder(ENCODINGS[tag]).decode(bytes);

const INTEGER = 0x02;
const BITS = 0x03;
const OCTETS = 0x04;
const SEQUENCE = 0x30;

const COMMON_NAME = "550403";
const ALTERNATIVE_NAMES = "551d11";
const CONSTRAINTS = "551d13";

/** "270327094053Z", or with a year of four digits */
const readTime = ({ tag, bytes }: Value): Date => {
	const text = toText(bytes);
	const full = tag === 0x18 ? text : `${Number(text.slice(0, 2)) < 50 ? "20" : "19"}${text}`;
	const [, year, month, day, hour, minute, second] = full.match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)Z$/) ?? [];
	return new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}Z`);
};

const readName = ({ tag, bytes }: Value): string[] => {
	if (tag === 0x82) {
		return [toText(bytes)];
	}
	if (tag === 0x87 && bytes.length === 4) {
		return [bytes.join(".")];
	}
	if (tag === 0x87 && bytes.length === 16) {
		const groups = toHex(bytes).match(/.{4}/g)?.join(":");
		// The browser writes it in the usual short way
		return [new URL(`http://[${groups}]`).hostname.slice(1, -1)];
	}
	return [];
};

/** Null for the short way to write a point, because it can't be compared with the long one */
const readPoint = (bytes: Uint8Array): string | null => (bytes[0] === 4 ? toHex(bytes) : null);

/** The numbers of an RSA key start with its size, those of other keys are a point on a curve */
const readPublicKey = (info: Value): string | null => {
	const [, bits] = readValues(info.bytes);
	// The first byte says how many bits at the end don't count
	const content = bits.bytes.subarray(1);
	if (content[0] !== SEQUENCE) {
		return readPoint(content);
	}
	return toHex(readValues(readValues(content)[0].bytes)[0].bytes);
};

/** What `CertificateInfo.key` is for the certificate that belongs to a private key. Null when the file doesn't tell. */
export const readKey = (text: string): string | null => {
	const block = readBlocks(text).find(({ kind }) => kind === "key");
	try {
		let values = block ? readValues(readValues(decode(block.text))[0].bytes) : [];
		// The usual format wraps the key itself, after saying what kind it is
		if (values[1]?.tag === SEQUENCE && values[2]?.tag === OCTETS) {
			values = readValues(readValues(values[2].bytes)[0].bytes);
		}
		if (values.length > 5 && values.every(({ tag }) => tag === INTEGER)) {
			return toHex(values[1].bytes);
		}
		const point = values.find(({ tag }) => tag === 0xa1);
		const [bits] = point ? readValues(point.bytes) : [];
		return bits?.tag === BITS ? readPoint(bits.bytes.subarray(1)) : null;
	} catch {
		return null;
	}
};

/** Reads the first certificate in a text. Null when there is none, or when it can't be read. */
export const readCertificate = (text: string): CertificateInfo | null => {
	const block = readBlocks(text).find(({ kind }) => kind === "certificate");
	if (!block) {
		return null;
	}
	try {
		const [certificate] = readValues(decode(block.text));
		const [signed] = readValues(certificate.bytes);
		const parts = readValues(signed.bytes);
		// The version is left out in very old certificates
		const [, , issuer, validity, subject, publicKey] = parts[0].tag === 0xa0 ? parts.slice(1) : parts;
		const [from, to] = readValues(validity.bytes).map(readTime);
		if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
			return null;
		}

		const extensions = new Map<string, Value>();
		const listed = parts.find(({ tag }) => tag === 0xa3);
		for (const extension of listed ? readValues(readValues(listed.bytes)[0].bytes) : []) {
			const values = readValues(extension.bytes);
			const type = toHex(values[0].bytes);
			// Others can hold anything
			if (type === ALTERNATIVE_NAMES || type === CONSTRAINTS) {
				extensions.set(type, readValues(values[values.length - 1].bytes)[0]);
			}
		}

		const alternatives = extensions.get(ALTERNATIVE_NAMES);
		let names = alternatives ? readValues(alternatives.bytes).flatMap(readName) : [];
		if (!names.length) {
			names = readValues(subject.bytes)
				.flatMap((set) => readValues(set.bytes))
				.map((pair) => readValues(pair.bytes))
				.filter(([type]) => toHex(type.bytes) === COMMON_NAME)
				.map(([, value]) => readText(value));
		}

		const constraints = extensions.get(CONSTRAINTS);
		const isAuthority =
			!!constraints && readValues(constraints.bytes).some(({ tag, bytes }) => tag === 1 && !!bytes[0]);
		return {
			names: [...new Set(names)],
			from,
			to,
			isAuthority,
			subject: toHex(subject.bytes),
			issuer: toHex(issuer.bytes),
			key: readPublicKey(publicKey),
		};
	} catch {
		return null;
	}
};

/** The files someone was given for a domain, sorted by what is in them */
export interface CertificateFiles {
	certificate: string | null;
	info: CertificateInfo | null;
	/** Certificates between this one and the ones browsers know, in that order */
	chain: string[];
	/** Certificates for something else, which aren't used */
	others: (CertificateInfo | null)[];
	keys: string[];
	/** The key is known to belong to the certificate. Not every file tells. */
	fits: boolean;
	/** The key is for none of the certificates */
	mismatch: boolean;
	locked: boolean;
}

interface Known {
	text: string;
	info: CertificateInfo | null;
}

/** Whether it signed one of the others, so it isn't the one for the site */
const signsAnother = ({ info }: Known, certificates: Known[]): boolean =>
	certificates.some((other) => other.info && other.info !== info && other.info.issuer === info?.subject);

/** Without a key to go by: not one that signed another, preferably one with names, and the one that lasts longest */
const byLooks = (certificates: Known[]): Known | undefined => {
	const score = (known: Known) =>
		(signsAnother(known, certificates) ? 0 : 4) +
		(known.info?.isAuthority ? 0 : 2) +
		(known.info?.names.length ? 1 : 0);
	return [...certificates].sort(
		(a, b) => score(b) - score(a) || (b.info?.to.getTime() ?? 0) - (a.info?.to.getTime() ?? 0),
	)[0];
};

export const sortFiles = (texts: string[]): CertificateFiles => {
	const blocks = texts.flatMap(readBlocks);
	const textsOf = (kind: PemBlock["kind"]) => [
		...new Set(blocks.filter((block) => block.kind === kind).map(({ text }) => text)),
	];
	const certificates = textsOf("certificate").map((text): Known => ({ text, info: readCertificate(text) }));
	const keys = textsOf("key");
	const key = keys.length === 1 ? readKey(keys[0]) : null;
	const fitting = key
		? certificates.filter((known) => known.info?.key === key && !signsAnother(known, certificates))
		: [];
	const own = byLooks(fitting.length ? fitting : certificates);

	const chain: Known[] = [];
	for (let last = own; last?.info && last.info.issuer !== last.info.subject; ) {
		const { issuer } = last.info;
		const next = certificates.find(
			(known) => known.info?.subject === issuer && known !== own && !chain.includes(known),
		);
		if (!next) {
			break;
		}
		chain.push(next);
		last = next;
	}

	return {
		certificate: own?.text ?? null,
		info: own?.info ?? null,
		chain: chain.map(({ text }) => text),
		others: certificates.filter((known) => known !== own && !chain.includes(known)).map(({ info }) => info),
		keys,
		fits: fitting.length > 0,
		mismatch:
			key !== null && certificates.every(({ info }) => info?.key) && certificates.length > 0 && !fitting.length,
		locked: blocks.some(({ kind }) => kind === "locked-key"),
	};
};
