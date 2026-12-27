import { useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useIntervalWhen } from "rooks";
import {
	getToken,
	isTwoFactorChallenge,
	loginAsUser,
	refreshToken,
	type TokenResponse,
	verify2FA,
} from "src/api/backend";
import { SESSION_OVER } from "src/api/backend/base";
import AuthStore, { TOKEN_KEY } from "src/modules/AuthStore";

// 2FA challenge state
export interface TwoFactorChallenge {
	challengeToken: string;
}

// Context
export interface AuthContextType {
	authenticated: boolean;
	twoFactorChallenge: TwoFactorChallenge | null;
	login: (username: string, password: string) => Promise<void>;
	verifyTwoFactor: (code: string) => Promise<void>;
	cancelTwoFactor: () => void;
	loginAs: (id: number) => Promise<void>;
	/** Signed in as someone else, on top of the own account. Logging out goes back to that. */
	actingAs: boolean;
	logout: () => void;
	token?: string;
}

const initalValue = null;
const AuthContext = createContext<AuthContextType | null>(initalValue);

// Provider
interface Props {
	children?: ReactNode;
	tokenRefreshInterval?: number;
}
function AuthProvider({ children, tokenRefreshInterval = 5 * 60 * 1000 }: Props) {
	const queryClient = useQueryClient();
	const [authenticated, setAuthenticated] = useState(AuthStore.hasActiveToken());
	const [twoFactorChallenge, setTwoFactorChallenge] = useState<TwoFactorChallenge | null>(null);

	// Who this page belongs to. Only changes along with the page, so a change by another tab stands out.
	const who = useRef(AuthStore.who);

	const handleTokenUpdate = (response: TokenResponse, old?: string) => {
		// Takes the place of the one in use, and leaves the way back to the own account alone
		if (old && AuthStore.tokens.some(({ token }: TokenResponse) => token === old)) {
			AuthStore.renew(old, response);
		} else {
			AuthStore.add(response);
		}
		who.current = AuthStore.who;
		setAuthenticated(true);
		setTwoFactorChallenge(null);
	};

	const signedOut = useCallback(() => {
		who.current = "";
		setAuthenticated(false);
		queryClient.clear();
	}, [queryClient]);

	/**
	 * Goes on as someone else, or as yourself again. The page goes away first: what is on it belongs to the account
	 * before, but anything it sent now would be done by the other one.
	 */
	const [switching, setSwitching] = useState(false);
	const switched = useCallback(() => {
		if (AuthStore.count()) {
			setSwitching(true);
		} else {
			signedOut();
		}
	}, [signedOut]);

	useEffect(() => {
		if (switching) {
			window.location.assign("/");
		}
	}, [switching]);

	// The session ended on the server, or another tab changed who is signed in
	useEffect(() => {
		const onStorage = ({ key }: StorageEvent) => {
			if ((key === TOKEN_KEY || key === null) && AuthStore.who !== who.current) {
				switched();
			}
		};
		// Back can bring this page as it was left, which is empty or of someone else
		const onShow = ({ persisted }: PageTransitionEvent) => {
			if (persisted && (switching || AuthStore.who !== who.current)) {
				window.location.reload();
			}
		};
		window.addEventListener("pageshow", onShow);
		window.addEventListener(SESSION_OVER, switched);
		window.addEventListener("storage", onStorage);
		return () => {
			window.removeEventListener("pageshow", onShow);
			window.removeEventListener(SESSION_OVER, switched);
			window.removeEventListener("storage", onStorage);
		};
	}, [switched, switching]);

	const login = async (identity: string, secret: string) => {
		const old = AuthStore.token?.token;
		const response = await getToken(identity, secret);
		if (isTwoFactorChallenge(response)) {
			// After a new password this happens while signed in, and only the login page asks for the code
			AuthStore.drop();
			if (AuthStore.count()) {
				switched();
				return;
			}
			who.current = "";
			setTwoFactorChallenge({ challengeToken: response.challengeToken });
			setAuthenticated(false);
			return;
		}
		handleTokenUpdate(response, old);
	};

	const verifyTwoFactor = async (code: string) => {
		if (!twoFactorChallenge) {
			throw new Error("No 2FA challenge pending");
		}
		const response = await verify2FA(twoFactorChallenge.challengeToken, code);
		handleTokenUpdate(response);
	};

	const cancelTwoFactor = () => {
		setTwoFactorChallenge(null);
	};

	const loginAs = async (id: number) => {
		AuthStore.add(await loginAsUser(id));
		switched();
	};

	const logout = () => {
		AuthStore.drop();
		// Whoever signs in next starts at the front page
		window.history.replaceState(null, "", "/");
		switched();
	};

	const refresh = async () => {
		const { token } = AuthStore.token ?? {};
		try {
			// By now someone else can be signed in
			AuthStore.renew(token, await refreshToken());
		} catch {
			// The next one can work, and a session that ended tells by itself
		}
	};

	useIntervalWhen(
		() => {
			if (authenticated) {
				refresh();
			}
		},
		tokenRefreshInterval,
		true,
	);

	const value = {
		authenticated,
		twoFactorChallenge,
		login,
		verifyTwoFactor,
		cancelTwoFactor,
		loginAs,
		actingAs: AuthStore.count() > 1,
		logout,
	};

	return <AuthContext.Provider value={value}>{switching ? null : children}</AuthContext.Provider>;
}

function useAuthState() {
	const context = useContext(AuthContext);
	if (!context) {
		throw new Error("useAuthState must be used within a AuthProvider");
	}
	return context;
}

export { AuthProvider, useAuthState };
export default AuthContext;
