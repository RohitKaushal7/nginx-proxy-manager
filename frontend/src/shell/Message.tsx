import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "src/components/ui/button";
import { T } from "src/locale";
import { Logo } from "./Logo";

interface Props {
	title: ReactNode;
	children?: ReactNode;
	action?: ReactNode;
}

/** A page that only has something to say */
export function Message({ title, children, action }: Props) {
	return (
		<div className="mx-auto max-w-lg px-6 py-[14vh]">
			<h1 className="text-balance font-semibold text-4xl leading-tight tracking-[-0.03em]">{title}</h1>
			{children ? <div className="mt-3 text-lg text-mute">{children}</div> : null}
			{action ? <div className="mt-7">{action}</div> : null}
		</div>
	);
}

const toHosts = (
	<Button variant="solid" asChild>
		<Link to="/">
			<T id="ui.to-hosts" />
		</Link>
	</Button>
);

export const NotFound = () => (
	<Message title={<T id="ui.not-found" />} action={toHosts}>
		<T id="ui.not-found.text" />
	</Message>
);

export const NoPermission = () => (
	<Message title={<T id="ui.no-permission" />}>
		<T id="ui.no-permission.text" />
	</Message>
);

export const NotBuilt = () => (
	<Message title={<T id="ui.not-built" />} action={toHosts}>
		<T id="ui.not-built.text" />
	</Message>
);

export const Loading = () => (
	<div className="grid min-h-[60vh] place-items-center text-mute" role="status">
		<span className="flex items-center gap-3">
			<Logo className="size-7" />
			<T id="loading" />
		</span>
	</div>
);

export const Unhealthy = () => (
	<Message title={<T id="ui.unhealthy" />}>
		<T id="ui.unhealthy.text" />
	</Message>
);
