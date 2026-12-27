import { IconChevronLeft } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "src/components/ui/button";
import { cn } from "src/lib/utils";
import { T } from "src/locale";
import { useScrolled } from "./useScrolled";

/** The page fades and blurs away under a bar, instead of being cut off */
export function BarEdge({ side = "top", shown = true }: { side?: "top" | "bottom"; shown?: boolean }) {
	return <div aria-hidden="true" data-shown={shown} className={cn("bar-edge", `bar-edge-${side}`)} />;
}

/** The title of a page moves into the bar once it is scrolled away. The one on the page is there for screen readers. */
export function BarTitle({ children }: { children: ReactNode }) {
	const shown = useScrolled(64);
	return (
		<div
			aria-hidden="true"
			className={cn(
				"min-w-0 flex-1 truncate text-center font-semibold text-[17px] tracking-[-0.01em] transition duration-200 md:hidden",
				!shown && "translate-y-1.5 opacity-0",
			)}
		>
			{children}
		</div>
	);
}

interface Props {
	title: ReactNode;
	onBack: () => void;
	className?: string;
	/** Shows Back on wide screens too, where the rest of the bar isn't needed */
	wide?: boolean;
}

/**
 * On a phone, something that was opened is a screen of its own. This bar takes the place of the one with the logo and
 * of the tabs, see `data-screen` in styles.css.
 */
export function ScreenBar({ title, onBack, className, wide }: Props) {
	const scrolled = useScrolled(4);
	return (
		<div
			data-screen
			className={cn(
				"max-md:sticky max-md:top-0 max-md:z-20 max-md:h-(--bar) max-md:pt-[env(safe-area-inset-top)]",
				!wide && "md:hidden",
				className,
			)}
		>
			<BarEdge shown={scrolled} />
			<div className="relative flex h-full items-center max-md:px-2">
				<Button className="max-md:size-11 max-md:bg-up2/80 max-md:px-0 md:gap-1 md:ps-2.5" onClick={onBack}>
					<IconChevronLeft
						aria-hidden="true"
						className="size-4.5 max-md:-ms-0.5 max-md:size-6 rtl:rotate-180"
					/>
					<span className="max-md:sr-only">
						<T id="ui.pane.back" />
					</span>
				</Button>
				<BarTitle>{title}</BarTitle>
				{/* Keeps the title in the middle */}
				<span className="size-11 shrink-0 md:hidden" />
			</div>
		</div>
	);
}

/** To where someone came from, scrolled as it was. Opened from outside, there is only the page it belongs to. */
export const useGoBack = (to: string) => {
	const navigate = useNavigate();
	return () => {
		if (window.history.state?.idx > 0) {
			navigate(-1);
		} else {
			navigate(to, { replace: true, viewTransition: true });
		}
	};
};
