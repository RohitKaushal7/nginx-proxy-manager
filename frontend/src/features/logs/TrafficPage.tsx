import { IconArrowRight, IconArrowsLeftRight, IconCertificate, IconFileText, IconServer } from "@tabler/icons-react";
import { useState } from "react";
import { Link, NavLink, useNavigate, useParams } from "react-router-dom";
import { Button } from "src/components/ui/button";
import { Input } from "src/components/ui/input";
import { Select } from "src/components/ui/select";
import { AppIcon } from "src/features/hosts/AppIcon";
import type { HostItem } from "src/features/hosts/lib/groups";
import { useHostMap } from "src/features/hosts/useHostMap";
import { usePermissions } from "src/features/usePermissions";
import { useLogSources } from "src/hooks";
import { cn } from "src/lib/utils";
import { intl, T } from "src/locale";
import { isAdmin } from "src/modules/Permissions";
import { Loading, NoPermission } from "src/shell/Message";
import { LoadFailed, PageTitle, SplitPage } from "src/shell/SplitPage";
import { LogsNav } from "./LogsNav";
import { LogView } from "./LogView";
import { groupSources, type NamedSource, parseSource, type SourceGroup, serverSource } from "./lib/sources";

/** What visitors did on each host, and what NPM did itself */
export default function TrafficPage() {
	const { source: id } = useParams();
	const navigate = useNavigate();
	const { me, roles } = usePermissions();
	const admin = isAdmin(roles);
	const { data, error, refetch, isLoading } = useLogSources({ enabled: admin, retry: 1 });

	// Only for their icons
	const known = new Map(
		useHostMap()
			.groups.flatMap(({ hosts }) => hosts)
			.map((host) => [`${host.type}-${host.id}`, host]),
	);

	if (me.isLoading || isLoading) {
		return <Loading />;
	}
	if (!admin) {
		return <NoPermission />;
	}

	// What NPM does can still be seen without the list of hosts
	const groups: SourceGroup[] = data
		? groupSources(data)
		: [{ id: "server", sources: [serverSource("system"), serverSource("letsencrypt")] }];
	const all = groups.flatMap(({ sources }) => sources);
	const wanted = id ? parseSource(id) : all[0].source;
	const chosen = all.find(({ source }) => source.id === wanted?.id);

	return (
		<SplitPage
			glow="ip"
			aside={
				<>
					<LogsNav />
					<PageTitle title={<T id="ui.logs.traffic.title" />}>
						<T id="ui.logs.traffic.text" />
					</PageTitle>
					<div className="flex items-center gap-2 lg:hidden">
						<Select
							className="min-w-0 flex-1"
							aria-label={intl.formatMessage({ id: "ui.logs.source" })}
							placeholder={intl.formatMessage({ id: "ui.logs.source" })}
							options={all.map(({ source, name, about }) => ({
								value: source.id as string,
								label: name,
								hint: about || undefined,
							}))}
							value={wanted?.id ?? null}
							onChange={(next) => navigate(`/logs/traffic/${next}`, { replace: true })}
						/>
						{chosen ? <ToHost item={chosen} /> : null}
					</div>
					<Sources groups={groups} known={known} chosen={wanted?.id} />
				</>
			}
		>
			<div className="grid min-w-0 content-start gap-4 lg:pt-6">
				{error ? (
					<LoadFailed
						title={<T id="ui.logs.sources.failed" />}
						message={error.message}
						retry={
							<Button onClick={() => refetch()}>
								<T id="ui.retry" />
							</Button>
						}
					/>
				) : null}
				{wanted ? (
					<>
						<header className={cn("flex items-center gap-3.5", chosen && "max-lg:hidden")}>
							{chosen ? (
								<SourceIcon
									item={chosen}
									host={known.get(chosen.source.id)}
									className="size-12 rounded-[14px] text-xl"
								/>
							) : null}
							<div className="min-w-0 flex-1">
								<h2 className="wrap-anywhere font-semibold text-2xl leading-tight tracking-[-0.03em]">
									{chosen ? (
										<bdi>{chosen.name}</bdi>
									) : (
										<T id="ui.logs.gone" data={{ id: "hostId" in wanted ? wanted.hostId : "" }} />
									)}
								</h2>
								<p className="wrap-anywhere text-mute">
									{chosen ? chosen.about : <T id="ui.logs.gone.text" />}
								</p>
							</div>
							{chosen ? <ToHost item={chosen} /> : null}
						</header>
						<LogView key={wanted.id} source={wanted} isAdmin />
					</>
				) : (
					<p role="alert" className="py-4 text-lg text-mute">
						<T id="ui.logs.unknown" />
					</p>
				)}
			</div>
		</SplitPage>
	);
}

function ToHost({ item: { source } }: { item: NamedSource }) {
	return "hostId" in source ? (
		<Button asChild className="px-3.5">
			<Link to={`/hosts/${source.hostType}/${source.hostId}`}>
				<span className="max-sm:sr-only">
					<T id="ui.logs.to-host" />
				</span>
				<IconArrowRight size={16} aria-hidden="true" className="rtl:rotate-180" />
			</Link>
		</Button>
	) : null;
}

const SERVER_ICONS = { system: IconServer, letsencrypt: IconCertificate };

interface SourceIconProps {
	item: NamedSource;
	host?: HostItem;
	className?: string;
}

function SourceIcon({ item: { source, name }, host, className }: SourceIconProps) {
	if ("hostId" in source && source.hostType !== "stream") {
		return (
			<AppIcon
				name={name.replace(/^\*\./, "")}
				domain={name}
				forwardHost={host?.forwardHost}
				icon={host?.icon}
				className={className}
			/>
		);
	}
	const Icon = "hostId" in source ? IconArrowsLeftRight : SERVER_ICONS[source.id];
	return (
		<span
			aria-hidden="true"
			className={cn("grid size-9 shrink-0 place-items-center rounded-[10px] bg-tile text-mute", className)}
		>
			<Icon className="size-1/2" />
		</span>
	);
}

interface SourcesProps {
	groups: SourceGroup[];
	known: Map<string, HostItem>;
	chosen?: string;
}

/** Beside the log on wide screens. Smaller ones have a menu instead. */
function Sources({ groups, known, chosen }: SourcesProps) {
	const [query, setQuery] = useState("");
	const text = query.trim().toLowerCase();
	const shown = groups
		.map((group) => ({
			...group,
			sources: group.sources.filter(({ name, about }) => `${name} ${about}`.toLowerCase().includes(text)),
		}))
		.filter(({ sources }) => sources.length);
	const label = intl.formatMessage({ id: "ui.logs.source.find" });

	return (
		<nav
			aria-label={intl.formatMessage({ id: "ui.logs.source" })}
			className="hidden min-h-0 flex-col gap-3 lg:flex lg:max-h-[calc(100dvh-var(--bar)-17.5rem)]"
		>
			<Input
				className="shrink-0"
				value={query}
				onChange={(e) => setQuery(e.target.value)}
				aria-label={label}
				placeholder={label}
			/>
			<div className="-mx-2 grid min-h-0 grid-cols-[minmax(0,1fr)] content-start gap-3 relative overflow-y-auto px-2 pb-2">
				{shown.map(({ id, sources }) => (
					<section key={id}>
						<h2 className="mb-1 px-2.5 text-mute text-sm">
							<T id={`ui.logs.group.${id}`} />
						</h2>
						<ul>
							{sources.map((item) => (
								<li key={item.source.id}>
									<NavLink
										to={`/logs/traffic/${item.source.id}`}
										preventScrollReset
										aria-current={item.source.id === chosen ? "page" : undefined}
										className={cn(
											"flex items-center gap-3 rounded-xl px-2.5 py-1.5 transition-colors",
											item.source.id === chosen ? "bg-up2" : "hover:bg-up",
										)}
									>
										<SourceIcon
											item={item}
											host={known.get(item.source.id)}
											className="size-7 rounded-lg text-sm"
										/>
										<bdi className="min-w-0 truncate">{item.name}</bdi>
									</NavLink>
								</li>
							))}
						</ul>
					</section>
				))}
				{shown.length ? null : (
					<p className="flex items-center gap-2 px-2.5 text-mute">
						<IconFileText size={16} aria-hidden="true" />
						<T id="ui.logs.source.nothing" />
					</p>
				)}
			</div>
		</nav>
	);
}
