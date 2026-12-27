import { useId, useState } from "react";
import { Input } from "src/components/ui/input";
import { Pills } from "src/components/ui/pills";
import { toUrl } from "src/features/hosts/lib/url";
import { useProxyHosts } from "src/hooks";
import { intl, T } from "src/locale";
import { HIDDEN } from "src/modules/Permissions";
import { AREAS, canHaveExtras, LEVELS, type Level, leastOf, setLevel, type Permissions as Values } from "./lib/users";

interface Props {
	/** Null for someone who doesn't exist yet */
	userId: number | null;
	admin: boolean;
	value: Values;
	onChange: (value: Values) => void;
}

/** What someone may see and change */
export function Permissions({ userId, admin, value, onChange }: Props) {
	return (
		<>
			<Pills<Values["visibility"]>
				label={intl.formatMessage({ id: "ui.users.visibility" })}
				options={[
					{ value: "user", label: <T id="ui.users.visibility.user" /> },
					{ value: "all", label: <T id="ui.users.visibility.all" /> },
				]}
				value={value.visibility}
				onChange={(visibility) => onChange({ ...value, visibility })}
			/>
			{admin ? null : (
				<>
					<div className="mt-3.5 divide-y divide-up overflow-hidden rounded-2xl bg-bg">
						{AREAS.map((area) => {
							const label = intl.formatMessage({ id: `ui.users.area.title.${area}` });
							const needed = leastOf(area, value) !== HIDDEN;
							return (
								<div key={area} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
									<div className="min-w-32 flex-1">
										<b className="block font-semibold text-base">{label}</b>
										{needed ? (
											<p className="text-mute text-sm">
												<T id={`ui.users.needed.${area}`} />
											</p>
										) : null}
									</div>
									<Pills<Level>
										label={label}
										options={LEVELS.map((level) => ({
											value: level,
											label: <T id={`ui.users.level.${level}`} />,
											disabled: level === HIDDEN && needed,
										}))}
										value={value[area]}
										onChange={(level) => onChange(setLevel(value, area, level))}
									/>
								</div>
							);
						})}
					</div>
					{canHaveExtras(value) ? (
						<ExtraHosts
							userId={userId}
							value={value.extraHosts}
							onChange={(extraHosts) => onChange({ ...value, extraHosts })}
						/>
					) : null}
				</>
			)}
		</>
	);
}

interface ExtraProps {
	userId: number | null;
	value: number[];
	onChange: (value: number[]) => void;
}

/** Proxy hosts that others added, but they may use too */
function ExtraHosts({ userId, value, onChange }: ExtraProps) {
	const id = useId();
	const [query, setQuery] = useState("");
	const { data, error } = useProxyHosts(["access_list"], { retry: 1 });
	// They see what they added themselves anyway
	const others = (data ?? [])
		.filter(({ ownerUserId }) => ownerUserId !== userId)
		.sort((a, b) => a.domainNames[0].localeCompare(b.domainNames[0], "en", { numeric: true }));
	const text = query.trim().toLowerCase();
	const shown = others.filter((host) => `${host.domainNames.join(" ")} ${toUrl(host)}`.toLowerCase().includes(text));
	const label = intl.formatMessage({ id: "ui.users.extra.find" });

	if (!error && !others.length) {
		return null;
	}
	return (
		<fieldset className="mt-6 min-w-0" aria-describedby={`${id}-about`}>
			<legend className="font-semibold text-base">
				<T id="ui.users.extra" data={{ count: value.length }} />
			</legend>
			<p id={`${id}-about`} className="mb-2.5 text-mute text-sm">
				<T id="ui.users.extra.text" />
			</p>
			{error ? (
				<p role="alert" className="text-bad">
					{error.message}
				</p>
			) : null}
			{others.length > 8 ? (
				<Input
					className="mb-2 h-11 rounded-xl bg-bg"
					value={query}
					aria-label={label}
					placeholder={label}
					onChange={(e) => setQuery(e.target.value)}
				/>
			) : null}
			<div className="relative max-h-72 divide-y divide-up overflow-y-auto rounded-2xl bg-bg">
				{shown.map((host) => (
					<label
						key={host.id}
						className="flex cursor-pointer items-center gap-3 px-4 py-2.5 transition-colors hover:bg-up2"
					>
						<input
							type="checkbox"
							className="size-4.5 shrink-0 accent-(--solid)"
							checked={value.includes(host.id)}
							onChange={(e) =>
								onChange(
									e.target.checked ? [...value, host.id] : value.filter((other) => other !== host.id),
								)
							}
						/>
						<span className="min-w-0">
							<bdi className="block truncate">{host.domainNames[0]}</bdi>
							<bdi className="block truncate text-mute text-sm">{toUrl(host)}</bdi>
						</span>
					</label>
				))}
				{shown.length ? null : (
					<p className="px-4 py-3 text-mute">
						<T id="ui.users.extra.nothing" />
					</p>
				)}
			</div>
		</fieldset>
	);
}
