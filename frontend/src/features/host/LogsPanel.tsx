import { useState } from "react";
import { Button } from "src/components/ui/button";
import { Pills } from "src/components/ui/pills";
import { Sheet } from "src/components/ui/sheet";
import { useProxyHostLogs } from "src/hooks";
import { intl, T } from "src/locale";
import { Note } from "./Step";

type Log = "access" | "error";

export function LogsPanel({ id, name, onClose }: { id: number; name: string; onClose: () => void }) {
	const [log, setLog] = useState<Log>("access");
	const { data, error, isLoading, isFetching, refetch } = useProxyHostLogs(id, log);

	return (
		<Sheet open fill onClose={onClose} title={<T id="ui.logs.title" />} description={name}>
			<div className="mb-3 flex flex-wrap items-center gap-2">
				<Pills<Log>
					className="flex-1"
					label={intl.formatMessage({ id: "ui.logs.pick" })}
					options={[
						{ value: "access", label: <T id="ui.logs.access" /> },
						{ value: "error", label: <T id="ui.logs.error" /> },
					]}
					value={log}
					onChange={setLog}
				/>
				<Button disabled={isFetching} onClick={() => refetch()}>
					<T id="ui.logs.refresh" />
				</Button>
			</div>
			{isLoading ? <T id="loading" /> : null}
			{error ? (
				<Note tone="bad">
					<b className="block">
						<T id="ui.logs.failed" />
					</b>
					{error.message}
				</Note>
			) : null}
			{data && !data.logs.trim() ? (
				<p className="py-3 text-mute">
					<T id="ui.logs.empty" />
				</p>
			) : null}
			{data?.logs.trim() ? (
				<pre
					dir="ltr"
					className="wrap-anywhere min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap rounded-2xl bg-up p-4 font-mono text-[12.5px] leading-relaxed"
				>
					{data.logs}
				</pre>
			) : null}
		</Sheet>
	);
}
