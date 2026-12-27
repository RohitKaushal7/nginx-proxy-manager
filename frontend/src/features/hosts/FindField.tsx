import { IconPlus } from "@tabler/icons-react";
import { type ReactNode, useId } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AddButton } from "src/components/ui/add-button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "src/components/ui/dropdown-menu";
import { Input } from "src/components/ui/input";
import { intl, T } from "src/locale";
import { AppIcon } from "./AppIcon";
import { parseAdd } from "./lib/addInput";
import type { HostType } from "./lib/groups";

interface Props {
	value: string;
	onChange: (value: string) => void;
	/** Opened with Enter */
	firstMatch?: string;
	canAdd: HostType[];
	autoFocus?: boolean;
	/** Next to the field */
	children?: ReactNode;
}

/** Finds hosts, and turns "photos.example.com immich:2283" into a new one */
export function FindField({ value, onChange, firstMatch, canAdd, autoFocus, children }: Props) {
	const id = useId();
	const navigate = useNavigate();
	const mayAddProxy = canAdd.includes("proxy");
	const added = mayAddProxy ? parseAdd(value) : null;
	const addHref = `/hosts/proxy/new?${new URLSearchParams({ add: value.trim() })}`;

	return (
		<div className="group/find relative">
			<form
				className="flex gap-2"
				onSubmit={(e) => {
					e.preventDefault();
					if (added) {
						navigate(addHref, { viewTransition: true });
					} else if (value.trim() && firstMatch) {
						navigate(firstMatch, { viewTransition: true });
					}
				}}
			>
				<Input
					value={value}
					onChange={(e) => onChange(e.target.value)}
					aria-label={intl.formatMessage({ id: mayAddProxy ? "ui.find.or-add" : "ui.find" })}
					aria-describedby={mayAddProxy ? id : undefined}
					placeholder={intl.formatMessage({ id: mayAddProxy ? "ui.find.or-add" : "ui.find" })}
					autoComplete="off"
					autoCapitalize="none"
					spellCheck={false}
					enterKeyHint="go"
					autoFocus={autoFocus}
				/>
				{children}
				{canAdd.length ? (
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<AddButton aria-label={intl.formatMessage({ id: "ui.add" })}>
								<IconPlus aria-hidden="true" />
							</AddButton>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end">
							{canAdd.map((type) => (
								<DropdownMenuItem key={type} onSelect={() => navigate(`/hosts/${type}/new`)}>
									<T id={`ui.add.${type}`} />
								</DropdownMenuItem>
							))}
						</DropdownMenuContent>
					</DropdownMenu>
				) : null}
			</form>
			{mayAddProxy ? (
				<p id={id} className="mt-2 text-mute text-sm max-md:hidden max-md:group-focus-within/find:block">
					<T id="ui.find.hint" />{" "}
					<span className="whitespace-nowrap text-text" dir="ltr">
						photos.example.com immich:2283
					</span>
				</p>
			) : null}
			{added ? (
				<div className="absolute inset-x-0 top-14.5 z-10 rounded-2xl border bg-up p-2 shadow-2xl shadow-black/30">
					<Link to={addHref} viewTransition className="flex items-center gap-3 rounded-xl bg-up2 p-2.5">
						<AppIcon
							name={added.domain}
							forwardHost={added.host}
							domain={added.domain}
							className="size-11"
						/>
						<span className="min-w-0 flex-1">
							<span className="block truncate font-semibold text-lg leading-tight" dir="ltr">
								{added.domain}
							</span>
							<span className="block truncate text-mute text-sm">
								<T
									id="ui.find.goes-to"
									data={{ to: `${added.scheme}://${added.host}:${added.port}` }}
								/>
							</span>
						</span>
						<span className="font-semibold">
							<T id="ui.add.proxy" />
						</span>
					</Link>
				</div>
			) : null}
		</div>
	);
}
