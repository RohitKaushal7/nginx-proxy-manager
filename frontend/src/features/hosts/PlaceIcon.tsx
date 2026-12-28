import { IconDeviceDesktop, IconHome, IconMapPin, IconShield, IconWorld } from "@tabler/icons-react";
import { intl } from "src/locale";
import type { Place } from "./lib/reach";

const ICONS = {
	internet: IconWorld,
	tailnet: IconShield,
	local: IconHome,
	named: IconMapPin,
	address: IconDeviceDesktop,
};

export function PlaceIcon({ place, size }: { place: Place; size: number }) {
	const Icon = ICONS[place.kind];
	return <Icon size={size} aria-hidden="true" className="shrink-0" />;
}

export const placeName = ({ kind, label }: Place): string => label ?? intl.formatMessage({ id: `ui.place.${kind}` });

/** The place inside a sentence, such as "your tailnet" */
export const placePhrase = ({ kind, label }: Place): string =>
	label ?? intl.formatMessage({ id: `ui.place.${kind}.phrase` });
