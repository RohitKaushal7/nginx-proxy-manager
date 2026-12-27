import { camelizeKeys, decamelize, decamelizeKeys } from "humps";
import queryString, { type StringifiableRecord } from "query-string";
import AuthStore from "src/modules/AuthStore";

const contentTypeHeader = "Content-Type";

/** Sent when the server doesn't accept the session any more, after its token was taken out of the store */
export const SESSION_OVER = "npm-session-over";

// The server only answers 401 after a new password. For an old session, or an account that was turned off or deleted,
// it says 400 and one of these.
const OVER = ["Token has expired", "User cannot be loaded for Token"];

interface BuildUrlArgs {
	url: string;
	params?: StringifiableRecord;
}

function decamelizeParams(params?: StringifiableRecord): StringifiableRecord | undefined {
	if (!params) {
		return undefined;
	}
	const result: StringifiableRecord = {};
	for (const [key, value] of Object.entries(params)) {
		result[decamelize(key)] = value;
	}

	return result;
}

function buildUrl({ url, params }: BuildUrlArgs) {
	const endpoint = url.replace(/^\/|\/$/g, "");
	const baseUrl = `/api/${endpoint}`;
	const apiUrl = queryString.stringifyUrl({
		url: baseUrl,
		query: decamelizeParams(params),
	});
	return apiUrl;
}

const currentToken = (): string | undefined => AuthStore.token?.token;

function buildAuthHeader(token?: string): Record<string, string> {
	return token ? { Authorization: `Bearer ${token}` } : {};
}

function buildBody(data?: Record<string, any>): string | undefined {
	if (data) {
		return JSON.stringify(decamelizeKeys(data));
	}
}

/** `token` is the one the request was sent with. By now there can be another one. */
async function processResponse(response: Response, token?: string, preserveResponseKeys = false) {
	const payload = await response.json();
	if (!response.ok) {
		const { message, message_i18n, messageI18n = message_i18n } = payload.error;
		if (token && (response.status === 401 || OVER.includes(message)) && AuthStore.remove(token)) {
			window.dispatchEvent(new Event(SESSION_OVER));
		}
		throw new Error(messageI18n ?? message);
	}
	return (preserveResponseKeys ? payload : camelizeKeys(payload)) as any;
}

interface GetArgs {
	url: string;
	params?: queryString.StringifiableRecord;
}

export async function get({ url, params }: GetArgs, abortController?: AbortController) {
	const apiUrl = buildUrl({ url, params });
	const method = "GET";
	const token = currentToken();
	const headers = buildAuthHeader(token);
	const signal = abortController?.signal;
	const response = await fetch(apiUrl, { method, headers, signal });
	return processResponse(response, token);
}

export async function download({ url, params }: GetArgs, filename = "download.file") {
	const token = currentToken();
	const headers = buildAuthHeader(token);
	const res = await fetch(buildUrl({ url, params }), { headers });
	if (!res.ok) {
		// Throws what went wrong, instead of saving the error as the file
		await processResponse(res, token);
	}
	const bl = await res.blob();
	const u = window.URL.createObjectURL(bl);
	const a = document.createElement("a");
	a.href = u;
	a.download = filename;
	a.click();
	window.URL.revokeObjectURL(url);
}

interface PostArgs {
	url: string;
	params?: queryString.StringifiableRecord;
	data?: any;
	noAuth?: boolean;
	preserveResponseKeys?: boolean;
}

export async function post({ url, params, data, noAuth, preserveResponseKeys }: PostArgs, abortController?: AbortController) {
	const apiUrl = buildUrl({ url, params });
	const method = "POST";

	const token = noAuth ? undefined : currentToken();
	let headers = buildAuthHeader(token);

	let body: string | FormData | undefined;
	// Check if the data is an instance of FormData
	// If data is FormData, let the browser set the Content-Type header
	if (data instanceof FormData) {
		body = data;
	} else {
		// If data is JSON, set the Content-Type header to 'application/json'
		headers = {
			...headers,
			[contentTypeHeader]: "application/json",
		};
		body = buildBody(data);
	}

	const signal = abortController?.signal;
	const response = await fetch(apiUrl, { method, headers, body, signal });
	return processResponse(response, token, preserveResponseKeys);
}

interface PutArgs {
	url: string;
	params?: queryString.StringifiableRecord;
	data?: Record<string, any>;
}
export async function put({ url, params, data }: PutArgs, abortController?: AbortController) {
	const apiUrl = buildUrl({ url, params });
	const method = "PUT";
	const token = currentToken();
	const headers = {
		...buildAuthHeader(token),
		[contentTypeHeader]: "application/json",
	};
	const signal = abortController?.signal;
	const body = buildBody(data);
	const response = await fetch(apiUrl, { method, headers, body, signal });
	return processResponse(response, token);
}

interface DeleteArgs {
	url: string;
	params?: queryString.StringifiableRecord;
}
export async function del({ url, params }: DeleteArgs, abortController?: AbortController) {
	const apiUrl = buildUrl({ url, params });
	const method = "DELETE";
	const token = currentToken();
	const headers = {
		...buildAuthHeader(token),
	};
	const signal = abortController?.signal;
	const response = await fetch(apiUrl, { method, headers, signal });
	return processResponse(response, token);
}
