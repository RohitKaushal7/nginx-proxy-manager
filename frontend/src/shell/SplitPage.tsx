import { type ReactNode, useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { cn } from "src/lib/utils";

interface Props {
	/** Colour of the light behind the title, such as "pub" */
	glow?: string;
	/** Stays in view on wide screens */
	aside: ReactNode;
	/**
	 * What was picked from the page, or null while nothing is. It takes the place of the aside, next to the list. Leave
	 * it out for a page where nothing can be picked.
	 */
	pane?: ReactNode;
	children: ReactNode;
}

const COLUMNS = "lg:grid-cols-[minmax(0,23rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]";
const COLUMNS_WITH_PANE = "lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]";

/** What the page is about on one side, what is on it on the other */
export function SplitPage({ glow = "pub", aside, pane, children }: Props) {
	const page = useRef<HTMLDivElement>(null);
	const list = useRef<HTMLDivElement>(null);
	const open = !!pane;
	useStayInPlace(page, list, open);
	// Only these pages move their parts around, see styles.css
	const moves = (name: string) => (pane === undefined ? undefined : { viewTransitionName: name });

	return (
		<div
			ref={page}
			style={{ "--light": `var(--${glow})` } as React.CSSProperties}
			className={cn("grid gap-x-10 px-4 sm:px-6 lg:px-9", open ? COLUMNS_WITH_PANE : COLUMNS)}
		>
			<div
				aria-hidden="true"
				className="pointer-events-none absolute -top-16 -z-10 h-190 w-full max-w-190 overflow-hidden bg-[radial-gradient(closest-side_at_30%_50%,var(--light),transparent)] opacity-(--glow) [inset-inline-start:0]"
			/>
			{open ? null : (
				<div
					style={moves("split-aside")}
					className="relative z-10 grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4 pt-3 pb-7 max-md:pb-5 lg:sticky lg:top-(--bar) lg:self-start lg:pt-4"
				>
					{aside}
				</div>
			)}
			{/* On a phone there is only room for one of them */}
			<div
				ref={list}
				style={moves("split-list")}
				className={cn("min-w-0 pb-10 max-md:pb-(--room-for-tabs) [&_a]:scroll-my-3", open && "max-lg:hidden")}
			>
				{children}
			</div>
			{pane}
		</div>
	);
}

type Part = React.RefObject<HTMLDivElement | null>;

/** Keeps what was picked in view while the page moves around it, and puts the keyboard back there afterwards */
const useStayInPlace = (page: Part, list: Part, open: boolean) => {
	const { pathname } = useLocation();
	const before = useRef<{ path: string; scroll: number } | null>(null);

	useLayoutEffect(() => {
		const linkTo = (path: string) => page.current?.querySelector<HTMLElement>(`a[href="${path}"]`);
		if (open) {
			// On a phone the list goes away, and with it how far it was scrolled
			const hidden = !!list.current && getComputedStyle(list.current).display === "none";
			before.current = { path: pathname, scroll: before.current?.scroll ?? window.scrollY };
			if (hidden) {
				window.scrollTo(0, 0);
			} else {
				linkTo(pathname)?.scrollIntoView?.({ block: "nearest" });
			}
			return;
		}
		if (before.current) {
			const { path, scroll } = before.current;
			before.current = null;
			window.scrollTo(0, scroll);
			const link = linkTo(path);
			link?.scrollIntoView?.({ block: "nearest" });
			link?.focus({ preventScroll: true });
		}
	}, [open, pathname, page, list]);
};

/** The page in one sentence, and what else there is to say about it */
export function PageTitle({ title, children }: { title: ReactNode; children?: ReactNode }) {
	return (
		<div className="mb-5 max-md:mb-1">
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
