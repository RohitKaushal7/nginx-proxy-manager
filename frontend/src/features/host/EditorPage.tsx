import { IconArrowLeft } from "@tabler/icons-react";
import { type ReactNode, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { Confirm } from "src/components/ui/confirm";
import { formatDay } from "src/features/certificates/lib/certificates";
import { getPlaces, type Place } from "src/features/hosts/lib/reach";
import { schemeOf } from "src/features/hosts/lib/url";
import type { Route } from "src/features/hosts/RouteLines";
import { T } from "src/locale";
import { ScreenBar, useGoBack } from "src/shell/ScreenBar";
import { HostHeader } from "./HostHeader";
import type { Journey } from "./lib/journey";
import { NginxNotice } from "./NginxNotice";
import { RouteSummary } from "./RouteSummary";
import { SaveBar } from "./SaveBar";
import type { Editor } from "./useEditor";
import { VisitPreview, VisitRun } from "./VisitPreview";

const [internet] = getPlaces([]);

interface Props {
	editor: Editor;
	route: Route;
	/** The same as it is saved */
	savedRoute: Route;
	journey: Journey;
	/** Helps to find the icon of the app */
	forwardHost?: string;
	tone?: string;
	places?: Place[];
	place?: Place;
	onPlace?: (id: string) => void;
	/** Runs the visit again when it changes */
	trigger?: string;
	/** The steps */
	children: ReactNode;
}

/** A host on one side, the way a visit takes through it on the other */
export function EditorPage(props: Props) {
	const { editor, route, savedRoute, journey, forwardHost, tone = "pub", children } = props;
	const { places = [internet], place = internet, onPlace = () => {}, trigger = "" } = props;
	const { host, busy, viewOnly, refusal, neverSetUp, error, failedStep, blocker } = editor;
	const path = useRef<HTMLDivElement>(null);
	const title = route.from[0] ?? "";
	const savedTitle = savedRoute.from[0] ?? "";
	const { security } = savedRoute;
	const goBack = useGoBack("/");

	return (
		<div ref={editor.page} style={{ "--tone": `var(--${tone})` } as React.CSSProperties}>
			<ScreenBar title={<bdi>{title}</bdi>} onBack={goBack} />
			<div className="grid gap-x-16 px-4 pb-6 max-md:min-h-[calc(100dvh-var(--bar))] max-md:grid-rows-[auto_auto_1fr_auto] sm:px-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:px-9 xl:grid-cols-[minmax(0,25.5rem)_minmax(0,1fr)]">
				<div
					aria-hidden="true"
					className="pointer-events-none absolute -top-16 -z-10 h-190 w-full max-w-190 overflow-hidden bg-[radial-gradient(closest-side_at_30%_50%,var(--tone),transparent)] opacity-(--glow) [inset-inline-start:0]"
				/>
				<div className="max-md:hidden lg:col-span-full">
					<Link
						to="/"
						viewTransition
						className="inline-flex items-center gap-1.5 py-2 text-mute transition-colors hover:text-text"
					>
						<IconArrowLeft size={17} aria-hidden="true" className="rtl:rotate-180" />
						<T id="ui.back" />
					</Link>
				</div>
				<div className="grid min-w-0 content-start gap-7 pt-3 pb-8 lg:sticky lg:top-(--bar) lg:self-start">
					<HostHeader
						type={editor.type}
						title={title}
						forwardHost={forwardHost}
						host={host}
						savedTitle={savedTitle}
						site={
							security && savedTitle && !savedTitle.startsWith("*")
								? `${schemeOf(security)}://${savedTitle}`
								: null
						}
						canManage={!viewOnly}
						isAdmin={editor.isAdmin}
						busy={busy}
						icon={editor.icon}
						onIcon={editor.setIcon}
						onToggle={editor.toggle}
						onDelete={editor.remove}
					/>
					<div className="grid gap-4">
						<VisitPreview verdict={journey.verdict} places={places} place={place} onPlace={onPlace} />
						<RouteSummary route={route} saved={host ? savedRoute : null} arrives={journey.stop === null} />
					</div>
				</div>
				<div className="min-w-0 lg:pt-3">
					{viewOnly ? (
						<p className="mb-6 text-mute">
							<T id="ui.view-only" />
						</p>
					) : null}
					{refusal ? <NginxNotice error={refusal} /> : null}
					{neverSetUp && !error ? <NginxNotice error={null} /> : null}
					<fieldset
						disabled={viewOnly || busy}
						data-view-only={viewOnly ? "" : undefined}
						className="group/page min-w-0"
						onFocusCapture={(e) => editor.onFocus(e.target)}
					>
						<div ref={path} className="relative">
							<VisitRun path={path} trigger={`${place.id} ${trigger} ${journey.verdict}`} />
							{children}
						</div>
					</fieldset>
					{host ? (
						<p className="mt-9 text-mute text-sm">
							<T
								id={host.owner ? "ui.cert.added.by" : "ui.cert.added"}
								data={{ date: formatDay(host.createdOn), name: host.owner?.name ?? "" }}
							/>
						</p>
					) : null}
				</div>
				<SaveBar
					type={editor.type}
					mode={editor.mode}
					busy={busy}
					requesting={editor.requesting}
					error={
						error ? (
							<SaveError message={error} added={failedStep} isStream={editor.type === "stream"} />
						) : null
					}
					onSave={editor.save}
					onUndo={editor.undo}
				/>
				<Confirm
					open={blocker.state === "blocked"}
					title={<T id={busy ? "ui.leave.busy" : "ui.leave"} />}
					confirm={<T id="ui.leave.leave" />}
					cancel={<T id="ui.leave.stay" />}
					onConfirm={() => blocker.proceed?.()}
					onCancel={() => blocker.reset?.()}
				>
					<T id={busy ? "ui.leave.busy.text" : "ui.leave.text"} />
				</Confirm>
			</div>
		</div>
	);
}

interface SaveErrorProps {
	message: string;
	/** What went wrong after a new host was added */
	added?: "certificate" | "setup";
	isStream: boolean;
}

function SaveError({ message, added, isStream }: SaveErrorProps) {
	const box = useRef<HTMLSpanElement>(null);

	// Certbot starts with warnings and only says at the end what went wrong
	// biome-ignore lint/correctness/useExhaustiveDependencies: scroll again for a new message
	useEffect(() => {
		box.current?.scrollTo?.({ top: box.current.scrollHeight });
	}, [message]);

	return (
		<>
			<b className="block">
				<T id={added ? `ui.save.failed.${added}` : "ui.save.failed"} />
			</b>
			<span ref={box} className="my-1 block max-h-28 overflow-y-auto">
				{message}
			</span>
			{added ? (
				<T
					id={
						isStream && added === "certificate"
							? "ui.save.failed.certificate.stream"
							: "ui.save.failed.certificate.text"
					}
				/>
			) : null}
		</>
	);
}
