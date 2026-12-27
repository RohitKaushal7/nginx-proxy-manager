import { IconCheck, IconLoader2, IconWorldSearch, IconX } from "@tabler/icons-react";
import { useState } from "react";
import { testHttpCertificate } from "src/api/backend";
import { Button } from "src/components/ui/button";
import { Note } from "src/features/host/Step";
import { T } from "src/locale";

const KNOWN: Record<string, string> = {
	ok: "ok",
	"no-host": "not-resolved",
	failed: "failed-to-check",
	"404": "404",
	"wrong-data": "wrong-data",
};

const about = (result: string) => {
	const known = KNOWN[result];
	return known
		? { id: `certificates.http.reachability-${known}` }
		: { id: "certificates.http.reachability-other", data: { code: result.replace(/^other:/, "") } };
};

/** Tries whether the domains lead to this server, the way Let's Encrypt will */
export function Reachability({ domains }: { domains: string[] }) {
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [tested, setTested] = useState<{ domains: string; results: Record<string, string> } | null>(null);
	const key = domains.join();
	// A result says nothing about domains that were changed since
	const results = tested?.domains === key ? tested.results : null;

	const test = async () => {
		setBusy(true);
		setError(null);
		try {
			setTested({ domains: key, results: await testHttpCertificate(domains) });
		} catch (failure) {
			setError((failure as Error).message);
		} finally {
			setBusy(false);
		}
	};

	return (
		<div className="mt-4">
			<Button disabled={busy || !domains.length} onClick={test}>
				{busy ? (
					<IconLoader2 size={17} aria-hidden="true" className="animate-spin" />
				) : (
					<IconWorldSearch size={17} aria-hidden="true" />
				)}
				<T id={busy ? "ui.cert.test.busy" : "ui.cert.test"} />
			</Button>
			<p className="mt-2 text-mute text-sm">
				<T id="ui.cert.test.text" />
			</p>
			<div role="status">
				{results ? (
					<ul className="mt-3 grid gap-2.5">
						{Object.entries(results).map(([domain, result]) => {
							const Icon = result === "ok" ? IconCheck : IconX;
							return (
								<li key={domain} className="flex gap-2">
									<Icon
										size={19}
										stroke={2.4}
										aria-hidden="true"
										className={result === "ok" ? "shrink-0 text-ok" : "shrink-0 text-bad"}
									/>
									<span className="min-w-0">
										<b className="wrap-anywhere block font-semibold leading-tight">
											<bdi>{domain}</bdi>
										</b>
										<span className="text-mute text-sm">
											<T {...about(result)} />
										</span>
									</span>
								</li>
							);
						})}
					</ul>
				) : null}
			</div>
			{error ? (
				<div role="alert">
					<Note tone="bad">{error}</Note>
				</div>
			) : null}
		</div>
	);
}
