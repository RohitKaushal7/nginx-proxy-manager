import { useEffect, useRef } from "react";
import { useAuthState } from "src/context";

/** A page of its own, so the one before it can ask about unsaved changes first */
export function SignOut() {
	const { logout } = useAuthState();
	const done = useRef(false);

	useEffect(() => {
		if (!done.current) {
			done.current = true;
			logout();
		}
	}, [logout]);

	return null;
}
