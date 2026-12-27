import { IconArrowBackUp } from "@tabler/icons-react";
import { Link } from "react-router-dom";
import { Button } from "src/components/ui/button";
import { useAuthState } from "src/context";
import { useUser } from "src/hooks";
import { T } from "src/locale";

/** Reminds an admin that they are using someone else's account */
export function ActingBanner() {
	const { actingAs } = useAuthState();
	const { data: user } = useUser("me");
	if (!actingAs) {
		return null;
	}
	return (
		<div
			role="status"
			className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 bg-solid px-4 py-2 text-center text-on-solid"
		>
			<span>
				<T id="ui.acting" data={{ name: user?.name ?? "…" }} />
			</span>
			<Button asChild className="h-8 bg-on-solid/15 px-3 hover:bg-on-solid/25">
				<Link to="/sign-out">
					<IconArrowBackUp size={16} aria-hidden="true" className="rtl:-scale-x-100" />
					<T id="ui.acting.back" />
				</Link>
			</Button>
		</div>
	);
}
