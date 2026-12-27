import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { intl, T } from "src/locale";
import { dead, proxy, redirection, stream } from "./lib/kinds";
import type { NginxError } from "./lib/nginxError";

const KINDS = { proxy, redirection, dead, stream };

/** Why nobody can reach the host. No error means nginx was never told about it. */
export function NginxNotice({ error }: { error: NginxError | null }) {
	const box = useRef<HTMLDivElement>(null);
	const message = error?.message;

	// It can be out of sight after saving at the bottom of the page
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new message has to be seen too
	useEffect(() => {
		box.current?.scrollIntoView?.({ block: "nearest" });
	}, [message]);

	return (
		<div ref={box} role="alert" className="mb-8 max-w-2xl scroll-mt-5 rounded-2xl bg-bad/14 px-4 py-3.5">
			<b className="block font-semibold text-base">
				<T id={error ? "ui.nginx.refused" : "ui.nginx.never"} />
			</b>
			{error ? (
				message ? (
					<pre
						dir="ltr"
						className="wrap-anywhere mt-1.5 max-h-60 overflow-y-auto whitespace-pre-wrap font-mono text-[13px] leading-relaxed"
					>
						{message}
					</pre>
				) : null
			) : (
				<T id="ui.nginx.never.text" />
			)}
			{error?.otherHost ? <OtherHost {...error.otherHost} samePort={error.step === "port"} /> : null}
		</div>
	);
}

/** nginx checks all hosts together, so another one can be in the way */
function OtherHost({ type, id, samePort }: NonNullable<NginxError["otherHost"]> & { samePort: boolean }) {
	const known = useQueryClient()
		.getQueriesData<{ id: number; domainNames?: string[] }[]>({ queryKey: [KINDS[type].listKey[0]] })
		.flatMap(([, hosts]) => hosts ?? [])
		.find((host) => host.id === id);
	return (
		<p className="mt-2">
			<T id={samePort ? "ui.nginx.same-port" : "ui.nginx.other"} />{" "}
			<Link to={`/hosts/${type}/${id}`} className="font-semibold underline underline-offset-3">
				{known?.domainNames?.[0] ?? intl.formatMessage({ id: "ui.nginx.other.name" }, { id })}
			</Link>
		</p>
	);
}
