import { IconChevronRight } from "@tabler/icons-react";
import { type ReactNode, useState } from "react";
import { NavLink, useParams } from "react-router-dom";
import type { User } from "src/api/backend";
import { Avatar } from "src/components/ui/avatar";
import { Button } from "src/components/ui/button";
import { FindAndAdd } from "src/components/ui/find-and-add";
import { AccountCards } from "src/features/account/AccountPage";
import { usePermissions } from "src/features/usePermissions";
import { useUsers } from "src/hooks";
import { cn } from "src/lib/utils";
import { intl, T } from "src/locale";
import { isAdmin } from "src/modules/Permissions";
import { Loading, NoPermission } from "src/shell/Message";
import { Pane } from "src/shell/Pane";
import { LoadFailed, PageTitle, SplitPage } from "src/shell/SplitPage";
import { usePane, usePaneLink } from "src/shell/usePane";
import { describeUser } from "./describeUser";
import { toUserDraft } from "./lib/users";
import { SettingsNav } from "./SettingsNav";
import { UserPanel } from "./UserPanel";

/** Who can sign in to NPM, and what they can do there */
export default function UsersPage() {
	const { id } = useParams();
	const pane = usePane("/settings/users");
	const { me, roles } = usePermissions();
	const admin = isAdmin(roles);
	const { data, error, refetch, isLoading } = useUsers(["permissions"], { enabled: admin, retry: 1 });
	const [query, setQuery] = useState("");
	// Stays open when someone else deletes the user, because it can hold changes
	const [opened, setOpened] = useState<User | null>(null);

	if (me.isLoading || isLoading) {
		return <Loading />;
	}
	if (!admin) {
		return <NoPermission />;
	}

	const all = data ?? [];
	const text = query.trim().toLowerCase();
	const shown = all
		.filter(({ name, nickname, email }) => `${name} ${nickname} ${email}`.toLowerCase().includes(text))
		.sort((a, b) => a.name.localeCompare(b.name));
	const found = all.find((user) => user.id === Number(id));
	if (found && found.id !== opened?.id) {
		setOpened(found);
	}
	const chosen = found ?? (opened?.id === Number(id) ? opened : undefined);
	const actions = { onClose: pane.close, onSaved: pane.saved, onDeleted: pane.leave };
	let picked: ReactNode = null;
	if (id === "new") {
		picked = <UserPanel {...actions} />;
	} else if (me.data && Number(id) === me.data.id) {
		// Some things about yourself work in another way, such as the password
		picked = (
			<Pane
				key={me.data.id}
				onClose={pane.close}
				title={<bdi>{me.data.name}</bdi>}
				description={describeUser(toUserDraft(me.data))}
			>
				<AccountCards me={me.data} />
			</Pane>
		);
	} else if (chosen) {
		picked = (
			<UserPanel key={pane.keyOf(chosen.id)} user={chosen} justSaved={pane.justSaved(chosen.id)} {...actions} />
		);
	}

	return (
		<SplitPage
			glow="pw"
			pane={picked}
			aside={
				<>
					<SettingsNav />
					<PageTitle
						title={
							data ? (
								<T
									id="ui.users.title"
									data={{ count: all.filter(({ isDisabled }) => !isDisabled).length }}
								/>
							) : (
								<T id="users" />
							)
						}
					>
						<T id="ui.users.about" />
					</PageTitle>
					<FindAndAdd
						value={query}
						onChange={setQuery}
						label={intl.formatMessage({ id: "ui.users.find" })}
						add={{ to: "/settings/users/new", label: <T id="ui.users.new" /> }}
					/>
				</>
			}
		>
			<div className="grid min-w-0 content-start gap-3 lg:pt-6">
				{error ? (
					<LoadFailed
						title={<T id="ui.users.failed" />}
						message={error.message}
						retry={
							<Button onClick={() => refetch()}>
								<T id="ui.retry" />
							</Button>
						}
					/>
				) : null}
				{data && id && id !== "new" && !chosen ? (
					<p role="alert" className="text-mute">
						<T id="ui.users.unknown" />
					</p>
				) : null}
				{shown.length ? (
					<ul className="grid gap-2.5">
						{shown.map((user) => (
							<li key={user.id}>
								<Row user={user} isMe={user.id === me.data?.id} compact={!!picked} />
							</li>
						))}
					</ul>
				) : null}
				{data && !shown.length ? (
					<p className="py-6 text-lg text-mute">
						<T id="ui.users.nothing" />
					</p>
				) : null}
			</div>
		</SplitPage>
	);
}

function Row({ user, isMe, compact }: { user: User; isMe: boolean; compact: boolean }) {
	const link = usePaneLink();
	const off = user.isDisabled;
	return (
		<NavLink
			to={`/settings/users/${user.id}`}
			{...link}
			className="group flex items-center gap-4 rounded-[18px] bg-up px-4 py-3.5 transition-colors hover:bg-up2 aria-[current=page]:bg-up2 sm:px-5"
		>
			<Avatar name={user.name} className={cn("group-aria-[current=page]:bg-tile", off && "opacity-50")} />
			<span className="min-w-0 flex-1">
				<span className="flex flex-wrap items-baseline gap-x-2.5">
					<bdi className={cn("wrap-anywhere font-semibold text-lg tracking-[-0.015em]", off && "text-mute")}>
						{user.name}
					</bdi>
					{isMe ? <Tag id="ui.users.you" /> : null}
					{off ? <Tag id="ui.users.off" /> : null}
				</span>
				<bdi className="wrap-anywhere block text-mute">{user.email}</bdi>
				{compact ? null : <span className="mt-1 block">{describeUser(toUserDraft(user))}</span>}
			</span>
			{compact ? null : (
				<IconChevronRight size={18} aria-hidden="true" className="shrink-0 text-mute rtl:rotate-180" />
			)}
		</NavLink>
	);
}

const Tag = ({ id }: { id: string }) => (
	<span className="rounded-full border px-2 py-px text-mute text-sm">
		<T id={id} />
	</span>
);
