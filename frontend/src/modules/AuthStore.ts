import { getUnixTime, parseISO } from "date-fns";
import type { TokenResponse } from "src/api/backend";

export const TOKEN_KEY = "authentications";

export class AuthStore {
	// Get all tokens from stack
	get tokens() {
		const t = localStorage.getItem(TOKEN_KEY);
		let tokens: unknown = [];
		if (t !== null) {
			try {
				tokens = JSON.parse(t);
			} catch (e) {
				console.error("Failed to parse tokens from localStorage", e);
			}
		}
		// Anything else would leave an empty page instead of the login
		return Array.isArray(tokens) ? tokens.filter((one) => typeof one?.token === "string") : [];
	}

	// Get last token from stack
	get token() {
		const t = this.tokens;
		if (t.length) {
			return t[t.length - 1];
		}
		return null;
	}

	// Get expires from last token
	get expires() {
		const t = this.token;
		if (t && typeof t.expires !== "undefined") {
			const expires = Number(t.expires);
			if (expires && !Number.isNaN(expires)) {
				return expires;
			}
		}
		return null;
	}

	// Filter out invalid tokens and return true if we find one that is valid
	// hasActiveToken() {
	// 	const t = this.tokens;
	// 	return t.length > 0;
	// }
	// Start from the END of the stack and work backwards
	hasActiveToken() {
		const t = this.tokens;
		if (!t.length) {
			return false;
		}

		const now = Math.round(Date.now() / 1000);
		const oneMinuteBuffer = 60;
		for (let i = t.length - 1; i >= 0; i--) {
			const dte = getUnixTime(parseISO(`${t[i].expires}`));
			const valid = dte - oneMinuteBuffer > now;
			if (valid) {
				return true;
			}
			this.drop();
		}
		return false;
	}

	// Who is signed in, and on top of whom. Renewing a token doesn't change this.
	get who(): string {
		return this.tokens
			.map(({ token }: TokenResponse) => {
				try {
					const data = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
					return `${data.attrs.id}`;
				} catch {
					return token;
				}
			})
			.join(" > ");
	}

	// Take out a token the server doesn't accept any more. False if that happened already.
	remove(old: string): boolean {
		const t = this.tokens;
		const left = t.filter(({ token }: TokenResponse) => token !== old);
		localStorage.setItem(TOKEN_KEY, JSON.stringify(left));
		return left.length < t.length;
	}

	// Replace a token with a newer one for the same user, wherever it is on the stack by now
	renew(old: string, { token, expires }: TokenResponse) {
		const t = this.tokens.map((known: TokenResponse) => (known.token === old ? { token, expires } : known));
		localStorage.setItem(TOKEN_KEY, JSON.stringify(t));
	}

	// Add a token to the END of the stack
	add({ token, expires }: TokenResponse) {
		const t = this.tokens;
		t.push({ token, expires });
		localStorage.setItem(TOKEN_KEY, JSON.stringify(t));
	}

	// Drop a token from the END of the stack
	drop() {
		const t = this.tokens;
		t.splice(-1, 1);
		localStorage.setItem(TOKEN_KEY, JSON.stringify(t));
	}

	clear() {
		localStorage.removeItem(TOKEN_KEY);
	}

	count() {
		return this.tokens.length;
	}
}

export default new AuthStore();
