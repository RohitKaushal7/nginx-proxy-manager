import { IconCheck } from "@tabler/icons-react";
import { type ReactNode, useEffect, useId, useState } from "react";
import { useKeepFocus } from "src/components/ui/useKeepFocus";
import { T } from "src/locale";

/** A part of the page that is saved by itself */
export function Card({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
	const id = useId();
	return (
		<section aria-labelledby={id} className="rounded-[22px] bg-up px-5 py-5 sm:px-6">
			<h2 id={id} className="font-semibold text-xl tracking-[-0.02em]">
				<T id={title} />
			</h2>
			{text ? (
				<p className="mt-0.5 text-mute">
					<T id={text} />
				</p>
			) : null}
			<div className="mt-5">{children}</div>
		</section>
	);
}

/** Sends something to the server, and says how that went */
export const useTask = () => {
	const [state, setState] = useState<{ busy?: boolean; done?: boolean; error?: string }>({});

	useKeepFocus(!!state.busy);

	useEffect(() => {
		if (state.done) {
			const timer = setTimeout(() => setState({}), 3000);
			return () => clearTimeout(timer);
		}
	}, [state.done]);

	const run = async (task: () => Promise<unknown>) => {
		setState({ busy: true });
		try {
			await task();
			setState({ done: true });
		} catch (failure) {
			setState({ error: (failure as Error).message });
		}
	};
	return { ...state, run, reset: () => setState({}) };
};

export function Outcome({ done, error }: { done?: ReactNode; error?: ReactNode }) {
	return (
		<>
			{error ? (
				<p role="alert" className="wrap-anywhere min-w-0 font-medium text-bad">
					{error}
				</p>
			) : null}
			<p role="status">
				{done ? (
					<span className="flex items-center gap-1.5 font-semibold">
						<IconCheck size={17} aria-hidden="true" />
						{done}
					</span>
				) : null}
			</p>
		</>
	);
}
