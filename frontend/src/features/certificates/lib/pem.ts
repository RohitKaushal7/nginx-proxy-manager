/** What a browser would read from a certificate */
export interface CertificateInfo {
	/** Domains and addresses it is valid for */
	names: string[];
	from: Date;
	to: Date;
	/** Meant for signing other certificates */
	isAuthority: boolean;
}

export interface PemBlock {
	kind: "certificate" | "key" | "locked-key";
	/** The block itself, with its first and last line */
	text: string;
}

const BLOCK = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/g;

/** The certificates and private keys in a file. Anything else in it is skipped. */
export const readBlocks = (text: string): PemBlock[] =>
	[...text.matchAll(BLOCK)].flatMap(([block, label, body]): PemBlock[] => {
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
	return tag === 0x87 && bytes.length === 4 ? [bytes.join(".")] : [];
};

/** Reads the first certificate in a text. Null when there is none, or when it can't be read. */
export const readCertificate = (text: string): CertificateInfo | null => {
	const block = readBlocks(text).find(({ kind }) => kind === "certificate");
	if (!block) {
		return null;
	}
	try {
		const base64 = block.text.replace(/-----[^-]+-----/g, "").replace(/\s/g, "");
		const [certificate] = readValues(Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)));
		const [signed] = readValues(certificate.bytes);
		const parts = readValues(signed.bytes);
		// The version is left out in very old certificates
		const [, , , validity, subject] = parts[0].tag === 0xa0 ? parts.slice(1) : parts;
		const [from, to] = readValues(validity.bytes).map(readTime);
		if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
			return null;
		}

		const extensions = new Map<string, Value>();
		const listed = parts.find(({ tag }) => tag === 0xa3);
		for (const extension of listed ? readValues(readValues(listed.bytes)[0].bytes) : []) {
			const values = readValues(extension.bytes);
			extensions.set(toHex(values[0].bytes), readValues(values[values.length - 1].bytes)[0]);
		}

		const alternatives = extensions.get(ALTERNATIVE_NAMES);
		let names = alternatives ? readValues(alternatives.bytes).flatMap(readName) : [];
		if (!names.length) {
			names = readValues(subject.bytes)
				.flatMap((set) => readValues(set.bytes))
				.map((pair) => readValues(pair.bytes))
				.filter(([type]) => toHex(type.bytes) === COMMON_NAME)
				.map(([, value]) => toText(value.bytes));
		}

		const constraints = extensions.get(CONSTRAINTS);
		const isAuthority =
			!!constraints && readValues(constraints.bytes).some(({ tag, bytes }) => tag === 1 && !!bytes[0]);
		return { names: [...new Set(names)], from, to, isAuthority };
	} catch {
		return null;
	}
};

/** The files someone was given for a domain, sorted by what is in them */
export interface CertificateFiles {
	certificate: string | null;
	info: CertificateInfo | null;
	/** Certificates between this one and the ones browsers know */
	chain: string[];
	keys: string[];
	locked: boolean;
}

export const sortFiles = (texts: string[]): CertificateFiles => {
	const blocks = texts.flatMap(readBlocks);
	const certificates = blocks
		.filter(({ kind }) => kind === "certificate")
		.map(({ text }) => ({ text, info: readCertificate(text) }));
	// A self-signed certificate can be both, so this only matters when there are several
	const own =
		certificates.find(({ info }) => info && !info.isAuthority && info.names.length > 0) ??
		certificates.find(({ info }) => info && !info.isAuthority) ??
		certificates[0];
	const keys = new Set(blocks.filter(({ kind }) => kind === "key").map(({ text }) => text));
	return {
		certificate: own?.text ?? null,
		info: own?.info ?? null,
		chain: [...new Set(certificates.filter(({ text }) => text !== own?.text).map(({ text }) => text))],
		keys: [...keys],
		locked: blocks.some(({ kind }) => kind === "locked-key"),
	};
};
