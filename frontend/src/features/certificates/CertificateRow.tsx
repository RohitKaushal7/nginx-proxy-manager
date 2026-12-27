import { IconAlertTriangle, IconLoader2, IconLock } from "@tabler/icons-react";
import { Fragment } from "react";
import { NavLink } from "react-router-dom";
import { cn } from "src/lib/utils";
import { T } from "src/locale";
import { usePaneLink } from "src/shell/usePane";
import { HostPile } from "./HostRefs";
import { LifeBar, LifeText } from "./Life";
import { type CertificateItem, needsFix } from "./lib/certificates";

/** Columns shared by the scale and every row */
export const COLUMNS = "@2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_7.5rem]";

/** How a certificate is renewed */
export function Kind({ item }: { item: CertificateItem }) {
	return <T id={`ui.cert.kind.${item.kind}`} />;
}

/** One line per certificate. Opens its panel. */
export function CertificateRow({ item, renewing }: { item: CertificateItem; renewing: boolean }) {
	const link = usePaneLink();
	const busy = renewing || item.state === "pending";
	const { id, name, names, hosts } = item;
	const broken = needsFix(item);
	const Icon = busy ? IconLoader2 : broken ? IconAlertTriangle : IconLock;
	const others = names.filter((other) => other !== name);

	return (
		<NavLink
			to={`/certificates/${id}`}
			{...link}
			className={cn(
				"grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-3 rounded-2xl px-3 py-3.5 transition-colors hover:bg-up aria-[current=page]:bg-up2",
				COLUMNS,
			)}
		>
			<span className="flex min-w-0 items-center gap-3">
				<span
					className={cn(
						"grid size-9.5 shrink-0 place-items-center rounded-full bg-ok/14 text-ok",
						broken && "bg-bad/16 text-bad",
						busy && "bg-up2 text-text",
					)}
				>
					<Icon size={19} stroke={2.2} aria-hidden="true" className={cn(busy && "animate-spin")} />
				</span>
				<span className="wrap-anywhere min-w-0 leading-snug">
					<b className="block font-semibold text-[17px] tracking-[-0.01em]" dir="auto">
						{/* Breaks between the parts of a domain rather than inside them */}
						{name.split(/(?=\.)/).map((part, index) => (
							<Fragment key={index}>
								<wbr />
								{part}
							</Fragment>
						))}
					</b>
					<span className="block text-mute text-sm">
						{others.length ? (
							<>
								<bdi>{others[0]}</bdi>
								{others.length > 1 ? ` +${others.length - 1}` : null}
								{" · "}
							</>
						) : null}
						<Kind item={item} />
					</span>
				</span>
			</span>
			<span className="col-span-full grid gap-2 @2xl:col-span-1 @2xl:pt-1">
				<LifeBar item={item} />
				<span className="text-mute text-sm">
					{renewing ? <T id="ui.cert.renewing" /> : <LifeText item={item} />}
				</span>
			</span>
			<span className="row-start-1 col-start-2 justify-self-end @2xl:col-start-3">
				<HostPile hosts={hosts} />
			</span>
		</NavLink>
	);
}
