import { describe, expect, it } from "vitest";
import { parseLog } from "./parse";

const one = (line: string) => parseLog([line])[0];

describe("parseLog", () => {
	it("reads a visit to a proxy host", () => {
		const entry = one(
			'[27/Dec/2026:13:16:56 +0530] - 502, 200 200 - GET https photos.example.com "/api?q=a b" [Client 203.0.113.7] [Length 1534] [Gzip 2.1] [Sent-to 127.0.0.1] "Mozilla/5.0 (X11)" "https://example.com/"',
		);
		expect(entry).toMatchObject({
			outcome: "answered",
			client: "203.0.113.7",
			visit: {
				status: 200,
				method: "GET",
				scheme: "https",
				host: "photos.example.com",
				uri: "/api?q=a b",
				bytes: 1534,
				agent: "Mozilla/5.0 (X11)",
				referer: "https://example.com/",
			},
		});
		expect(entry.time?.toISOString()).toBe("2026-12-27T07:46:56.000Z");
	});

	it("reads a visit to a redirect or page, which has no app behind it", () => {
		const entry = one(
			'[27/Dec/2026:13:20:59 +0000] 404 - POST http old.example.com "/x" [Client 2001:db8::1] [Length 150] [Gzip -] "-" "-"',
		);
		expect(entry).toMatchObject({ outcome: "missing", client: "2001:db8::1", visit: { agent: "", referer: "" } });
	});

	it("reads a request that makes no sense", () => {
		const entry = one(
			String.raw`[27/Dec/2026:13:20:59 +0000] - - 400 -  http old.example.com "-" [Client 203.0.113.7] [Length 0] [Gzip -] [Sent-to 127.0.0.1] "\x22] [Client 1.1.1.1]" "-"`,
		);
		expect(entry).toMatchObject({ outcome: "refused", client: "203.0.113.7", visit: { status: 400, uri: "" } });
	});

	it("isn't fooled by an address that looks like a log line", () => {
		const entry = one(
			'[27/Dec/2026:13:20:59 +0000] - - 403 - GET http a.example.com "/ 200 - GET http b [Client 1.1.1.1] [Length 1] [Gzip -]" [Client 203.0.113.7] [Length 0] [Gzip -] [Sent-to 127.0.0.1] "-" "-"',
		);
		expect(entry).toMatchObject({ client: "203.0.113.7", visit: { status: 403 } });
	});

	it("reads a connection of a stream", () => {
		const entry = one(
			"[27/Dec/2026:13:20:59 +0000] [Client 2001:db8::1:51234] TCP 502 10 20 1.503 [Sent-to 10.0.0.5:22] [Sent 0] [Received 0] [Time -] - -",
		);
		expect(entry).toMatchObject({
			outcome: "broken",
			client: "2001:db8::1",
			connection: { protocol: "TCP", sent: 10, received: 20, seconds: 1.503, target: "10.0.0.5:22" },
		});
	});

	it("tells what went wrong from who it happened to", () => {
		const entry = one(
			'2026/12/27 13:21:10 [error] 18622#18622: *70569 user "eve": password mismatch, client: 127.0.0.1, server: a.example.com, request: "GET /admin HTTP/1.1", host: "a.example.com"',
		);
		expect(entry.message).toEqual({ text: 'user "eve": password mismatch', about: "GET /admin" });
		expect(entry).toMatchObject({ client: "127.0.0.1", outcome: "error", serverTime: true });
		expect(entry.time?.getHours()).toBe(13);
	});

	it.each([
		'user "eve, client: 10.0.0.1, server: x": password mismatch, client: 203.0.113.7, server: y, request: "GET / HTTP/1.1"',
		'user "eve" was not found, client: 203.0.113.7, server: y, request: "GET / HTTP/1.1", referrer: "http://x, client: 10.0.0.1, server: y, request: "GET /harmless"',
	])("doesn't pick a visitor when a line names more than one", (line) => {
		const entry = one(`2026/12/27 13:21:10 [error] 18622#18622: *70569 ${line}`);
		expect(entry).toMatchObject({ client: "", message: { text: line, about: "" } });
	});

	it("reads what NPM writes itself", () => {
		const [warn, info] = parseLog([
			"2026-12-27T13:31:07.430Z INFO    [Nginx] Reloading Nginx",
			"2026-12-27T13:31:08.430Z WARN    [SSL     ] Something [odd]",
		]);
		expect(info).toMatchObject({ outcome: "info", message: { text: "Reloading Nginx", about: "Nginx" } });
		expect(warn).toMatchObject({ outcome: "warning", message: { text: "Something [odd]", about: "SSL" } });
	});

	it("keeps a stack trace with the message it belongs to", () => {
		const entries = parseLog([
			"    end of something older",
			"  and more of it",
			"2026-12-27 13:05:17,728:DEBUG:certbot._internal.log:Traceback:",
			'  File "main.py", line 1',
			"",
			"ValueError: no",
			"2026-12-27 13:05:18,100:ERROR:certbot._internal.log:No certificate: npm-11",
		]);
		expect(entries).toHaveLength(3);
		expect(entries[0]).toMatchObject({ outcome: "error", message: { text: "No certificate: npm-11" } });
		expect(entries[1].raw).toMatch(/Traceback:\n {2}File.*\n\nValueError: no$/);
		expect(entries[2]).toMatchObject({
			time: null,
			message: { text: "    end of something older\n  and more of it" },
		});
	});

	it("shows visits in a format of your own one by one", () => {
		expect(parseLog(["10.0.0.1 GET /", "10.0.0.2 GET /", ""], true)).toHaveLength(2);
	});

	it("gives every entry its own key, that stays the same while older lines drop out", () => {
		const line = "2026-12-27T13:31:07.430Z INFO    [Nginx] Reloading Nginx";
		const later = "2026-12-27T13:31:09.430Z INFO    [Nginx] Reloading Nginx";
		const keys = parseLog([line, line, later]).map(({ key }) => key);
		expect(new Set(keys).size).toBe(3);
		expect(parseLog([line, later]).map(({ key }) => key)).toEqual([keys[0], keys[2]]);
	});
});
