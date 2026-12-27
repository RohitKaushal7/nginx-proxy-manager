import type { ReactNode } from "react";

interface Props {
	/** Colour of the light behind the title, such as "pub" */
	glow?: string;
	/** Stays in view on wide screens */
	aside: ReactNode;
	children: ReactNode;
}

/** What the page is about on one side, what is on it on the other */
export function SplitPage({ glow = "pub", aside, children }: Props) {
	return (
		<div
			style={{ "--light": `var(--${glow})` } as React.CSSProperties}
			className="grid gap-x-10 px-4 pb-10 sm:px-6 lg:grid-cols-[minmax(0,23rem)_minmax(0,1fr)] lg:px-9 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]"
		>
			<div
				aria-hidden="true"
				className="pointer-events-none absolute -top-16 -z-10 h-190 w-full max-w-190 overflow-hidden bg-[radial-gradient(closest-side_at_30%_50%,var(--light),transparent)] opacity-(--glow) [inset-inline-start:0]"
			/>
			<div className="relative z-10 grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4 pt-3 pb-7 lg:sticky lg:top-0 lg:self-start lg:pt-6">
				{aside}
			</div>
			{children}
		</div>
	);
}

/** The page in one sentence, and what else there is to say about it */
export function PageTitle({ title, children }: { title: ReactNode; children?: ReactNode }) {
	return (
		<div className="mb-5">
			<h1 className="max-w-[15em] text-balance font-semibold text-[clamp(1.75rem,5.2vw,2.875rem)] lg:text-[2.1rem] xl:text-[2.45rem] leading-[1.06] tracking-[-0.035em]">
				{title}
			</h1>
			{children ? <div className="mt-2 text-base text-mute">{children}</div> : null}
		</div>
	);
}

/** Something didn't load */
export function LoadFailed({ title, message, retry }: { title: ReactNode; message: string; retry: ReactNode }) {
	return (
		<div role="alert" className="flex flex-wrap items-center gap-3 rounded-[18px] bg-bad/14 p-4">
			<p className="min-w-0 flex-1">
				<b className="block">{title}</b>
				{message}
			</p>
			{retry}
		</div>
	);
}
