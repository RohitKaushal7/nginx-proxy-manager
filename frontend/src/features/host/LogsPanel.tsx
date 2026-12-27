import { IconArrowRight } from "@tabler/icons-react";
import { Link } from "react-router-dom";
import { Button } from "src/components/ui/button";
import { Sheet } from "src/components/ui/sheet";
import type { HostType } from "src/features/hosts/lib/groups";
import { LogView } from "src/features/logs/LogView";
import { hostSource } from "src/features/logs/lib/sources";
import { T } from "src/locale";

interface Props {
	type: HostType;
	id: number;
	name: string;
	isAdmin: boolean;
	onClose: () => void;
}

export function LogsPanel({ type, id, name, isAdmin, onClose }: Props) {
	const source = hostSource(type, id);
	return (
		<Sheet
			open
			wide
			onClose={onClose}
			title={<T id="ui.logs.title" />}
			description={name}
			footer={
				isAdmin ? (
					<Button asChild>
						<Link to={`/logs/traffic/${source.id}`}>
							<T id="ui.logs.all-logs" />
							<IconArrowRight size={16} aria-hidden="true" className="rtl:rotate-180" />
						</Link>
					</Button>
				) : null
			}
		>
			<LogView source={source} isAdmin={isAdmin} />
		</Sheet>
	);
}
