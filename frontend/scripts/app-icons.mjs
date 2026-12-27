#!/usr/bin/env node

// Copies the app icons from a checkout of https://github.com/homarr-labs/dashboard-icons, small enough to
// ship with the interface, and lists their names. Needs ImageMagick.
//
//   node scripts/app-icons.mjs path/to/dashboard-icons

import { execFile } from "node:child_process";
import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const source = process.argv[2];
const target = "public/images/apps";
const BATCH = 40;

if (!source) {
	console.error("Usage: node scripts/app-icons.mjs path/to/dashboard-icons");
	process.exit(1);
}

const all = readdirSync(join(source, "webp")).map((file) => file.replace(/\.webp$/, ""));
const names = all.filter((name) => !/-(?:light|dark)$/.test(name)).sort();

rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });

const batches = [];
for (let i = 0; i < names.length; i += BATCH) {
	batches.push(names.slice(i, i + BATCH));
}
const work = async () => {
	for (let batch = batches.pop(); batch; batch = batches.pop()) {
		const files = batch.map((name) => join(source, "webp", `${name}.webp`));
		await run("magick", ["mogrify", "-path", target, "-resize", "80x80>", "-strip", "-quality", "75", ...files]);
	}
};
await Promise.all(Array.from({ length: Math.max(1, Math.floor(availableParallelism() / 2)) }, work));

cpSync(join(source, "LICENSE"), join(target, "LICENSE"));
writeFileSync("src/features/hosts/app-icons.json", `${JSON.stringify(names)}\n`);
console.log(`${names.length} icons`);
