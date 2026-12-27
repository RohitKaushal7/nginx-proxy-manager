import { IconRefresh } from "@tabler/icons-react";
import { cn } from "src/lib/utils";
import { T } from "src/locale";
import { type CertificateItem, formatDay, HORIZON, needsFix } from "./lib/certificates";

const percent = (days: number) => Math.min(Math.max(days / HORIZON, 0), 1) * 100;

/** The days the page looks ahead, above the bars */
export function Scale({ className }: { className?: string }) {
	return (
		<div aria-hidden="true" className={cn("relative h-5 text-mute text-sm", className)}>
			{[0, 30, 60, 90].map((days) => (
				<span
					key={days}
					style={{ insetInlineStart: `${percent(days)}%` }}
					className={cn(
						"absolute top-0 whitespace-nowrap",
						days === HORIZON && "-translate-x-full rtl:translate-x-full",
						days > 0 && days < HORIZON && "-translate-x-1/2 rtl:translate-x-1/2",
					)}
				>
					<T id={days ? "ui.cert.scale.days" : "ui.cert.scale.today"} data={{ days }} />
				</span>
			))}
		</div>
	);
}

/** How long a certificate lasts from today on, and where NPM replaces it */
export function LifeBar({ item }: { item: CertificateItem }) {
	const { days, state, renews } = item;
	const renewAt = percent(days - 30);
	const beyond = days > HORIZON;
	return (
		<div
			aria-hidden="true"
			className="relative h-2.5 rounded-full bg-up2 bg-[linear-gradient(90deg,transparent_calc(100%-2px),var(--bg)_0)] bg-size-[33.333%_100%]"
		>
			{days > 0 && state !== "empty" && state !== "pending" ? (
				<>
					<span
						style={{ width: `${percent(days)}%` }}
						className={cn(
							"absolute inset-y-0 start-0 rounded-full",
							state === "overdue" ? "bg-bad" : renews ? "bg-ok/35" : "bg-ok",
							// Goes on after the last day shown
							beyond &&
								"mask-[linear-gradient(90deg,#000_80%,transparent)] rtl:mask-[linear-gradient(-90deg,#000_80%,transparent)]",
						)}
					/>
					{renews && state === "fine" ? (
						<>
							<span
								style={{ width: `${renewAt}%` }}
								className="absolute inset-y-0 start-0 rounded-s-full bg-ok"
							/>
							<span
								style={{ insetInlineStart: `${renewAt}%` }}
								className="absolute top-1/2 grid size-5.5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-ok text-bg ring-3 ring-bg rtl:translate-x-1/2"
							>
								<IconRefresh size={14} stroke={2.6} />
							</span>
						</>
					) : null}
				</>
			) : null}
		</div>
	);
}

/** What happens to the certificate next, in words */
export function LifeText({ item, long }: { item: CertificateItem; long?: boolean }) {
	const { state, kind, expires, renews, days } = item;
	let id: string = state;
	if (state === "fine") {
		id = kind === "own" ? "own" : "renews";
	} else if (state === "expired" && long && kind !== "own") {
		id = "expired.renews";
	}
	return (
		<span className={cn(needsFix(item) && "font-semibold text-bad", state === "soon" && "font-semibold text-text")}>
			<T
				id={`ui.cert.${id}${long ? ".long" : ""}`}
				data={{
					date: expires ? formatDay(expires) : "",
					renews: renews ? formatDay(renews) : "",
					days: Math.max(Math.ceil(days), 0),
				}}
			/>
		</span>
	);
}
