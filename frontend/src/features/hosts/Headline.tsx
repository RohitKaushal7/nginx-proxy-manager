import { Fragment } from "react";
import { Link } from "react-router-dom";
import { T } from "src/locale";
import { PageTitle } from "src/shell/SplitPage";
import type { Counts } from "./lib/groups";
import type { Place } from "./lib/reach";

interface Props {
	counts: Counts;
	place: Place;
	/** Hosts of any type */
	hosts: number;
	/** Something didn't load, so no hosts doesn't mean there are none */
	failed: boolean;
	/** Where to go to fix the first broken host */
	fix?: string;
}

/** The map in words */
export function Headline({ counts, place, hosts, failed, fix }: Props) {
	const { total, open, login, closed, unclear, off, broken } = counts;
	const known = open + login + closed > 0;

	let title = <T id={failed ? "ui.headline.failed" : "ui.headline.empty"} />;
	if (total && known) {
		title = <T id={`ui.headline.${place.kind}`} data={{ open, total, place: place.label }} />;
	} else if (hosts) {
		title = <T id="ui.headline.plain" data={{ count: total || hosts }} />;
	}

	const details = [
		{ id: "ui.count.login", count: login },
		{ id: "ui.count.closed", count: closed },
		{ id: "ui.count.unclear", count: unclear },
		{ id: "ui.count.off", count: off },
	].filter(({ count }) => count > 0);

	return (
		<PageTitle title={title}>
			{details.map(({ id, count }) => (
				<Fragment key={id}>
					<T id={id} data={{ count }} />{" "}
				</Fragment>
			))}
			{broken && fix ? (
				<Link to={fix} className="font-semibold text-bad underline underline-offset-3">
					<T id="ui.count.broken" data={{ count: broken }} />
				</Link>
			) : null}
		</PageTitle>
	);
}
