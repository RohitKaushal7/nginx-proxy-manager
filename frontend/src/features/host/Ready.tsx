import { type ReactNode, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "src/components/ui/button";
import { T } from "src/locale";
import { Loading, Message } from "src/shell/Message";

interface Props {
	isLoading: boolean;
	error: Error | null;
	/** Whether there is something to show */
	found: boolean;
	onRetry: () => void;
	children: () => ReactNode;
}

/** Waits for the host. From then on refreshing in the background never replaces the page, which would lose edits. */
export function Ready({ isLoading, error, found, onRetry, children }: Props) {
	const usable = !error && found;
	const [ready, setReady] = useState(false);
	if (!ready && usable && !isLoading) {
		setReady(true);
	}

	if (!ready && isLoading) {
		return <Loading />;
	}
	if (usable) {
		return children();
	}
	return (
		<Message
			title={<T id="ui.error.host" />}
			action={
				<div className="flex gap-2">
					<Button variant="solid" onClick={onRetry}>
						<T id="ui.retry" />
					</Button>
					<Button asChild>
						<Link to="/">
							<T id="ui.to-hosts" />
						</Link>
					</Button>
				</div>
			}
		>
			{error?.message}
		</Message>
	);
}
