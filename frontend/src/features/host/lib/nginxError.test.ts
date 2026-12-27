import { describe, expect, it } from "vitest";
import { readNginxError } from "./nginxError";

const read = (nginxErr: string, data = {}) =>
	readNginxError({
		id: 5,
		meta: { nginxOnline: false, nginxErr },
		locations: [],
		advancedConfig: "",
		...data,
	} as any);

describe("readNginxError", () => {
	it("says nothing while nginx is happy", () => {
		expect(
			readNginxError({ id: 5, meta: { nginxOnline: true, nginxErr: null }, advancedConfig: "" } as any),
		).toBeNull();
		expect(readNginxError({ id: 5, meta: {}, advancedConfig: "" } as any)).toBeNull();
	});

	it("points at the custom path whose destination can't be found", () => {
		const message = 'nginx: [emerg] host not found in upstream "api" in /data/nginx/proxy_host/5.conf:40';
		expect(read(message, { locations: [{ path: "/api", forwardHost: "api" }] })).toMatchObject({
			step: "paths",
			otherHost: null,
		});
		expect(read(message)).toMatchObject({ step: null });
	});

	it("points at the nginx config or the certificate", () => {
		expect(
			read('nginx: [emerg] unknown directive "nonsense" in /data/nginx/proxy_host/5.conf:33', {
				advancedConfig: "nonsense on;",
			}),
		).toMatchObject({ step: "config" });
		expect(
			read(
				'nginx: [emerg] cannot load certificate "/etc/letsencrypt/live/npm-3/fullchain.pem": BIO_new_file() failed',
			),
		).toMatchObject({
			step: "certificate",
		});
	});

	it("doesn't blame a path to a host with a similar name", () => {
		const message = 'nginx: [emerg] host not found in upstream "api-v2" in /data/nginx/proxy_host/5.conf:40';
		expect(read(message, { locations: [{ path: "/api", forwardHost: "api" }] })).toMatchObject({ step: null });
	});

	it("looks past warnings about other hosts", () => {
		const message = [
			'nginx: [warn] the "listen ... http2" directive is deprecated in /data/nginx/proxy_host/3.conf:9',
			'nginx: [emerg] unknown directive "nonsense" in /data/nginx/proxy_host/5.conf:33',
		].join("\n");
		expect(read(message, { advancedConfig: "nonsense on;" })).toMatchObject({ step: "config", otherHost: null });
	});

	it("notices when another host is to blame", () => {
		expect(
			read('nginx: [emerg] unknown directive "x" in /data/nginx/proxy_host/12.conf:3', {
				advancedConfig: "x on;",
			}),
		).toMatchObject({
			step: null,
			otherHost: { type: "proxy", id: 12 },
		});
	});

	it("keeps a message it can't place", () => {
		expect(read("something odd")).toEqual({ message: "something odd", step: null, otherHost: null });
		expect(read("")).toMatchObject({ message: "" });
	});

	it("knows streams and hosts of another type with the same number", () => {
		const stream = (nginxErr: string) =>
			readNginxError({ id: 5, meta: { nginxOnline: false, nginxErr }, forwardingHost: "db" }, "stream");
		expect(stream('nginx: [emerg] host not found in upstream "db" in /data/nginx/stream/5.conf:10')).toMatchObject({
			step: "destination",
			otherHost: null,
		});
		expect(
			stream("nginx: [emerg] duplicate listen options for 0.0.0.0:5432 in /data/nginx/stream/5.conf:7"),
		).toMatchObject({ step: "port", otherHost: null });
		expect(stream('nginx: [emerg] unknown directive "x" in /data/nginx/proxy_host/5.conf:3')).toMatchObject({
			step: null,
			otherHost: { type: "proxy", id: 5 },
		});
	});
});
