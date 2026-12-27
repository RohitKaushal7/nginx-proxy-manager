import { createIntl, createIntlCache } from "react-intl";
import langEn from "./lang/en.json";
import langList from "./lang/lang-list.json";
// Text of the new interface, in English until it is translated
import langUi from "./lang/ui.json";

// first item of each array should be the language code,
// or the full locale when multiple variants share a language
// Remember when adding to this list, also update check-locales.js script
const localeOptions: [code: string, locale: string][] = [
	["en", "en-US"],
	["de", "de-DE"],
	["es", "es-ES"],
	["et", "et-EE"],
	["pt", "pt-PT"],
	["pt-BR", "pt-BR"],
	["fr", "fr-FR"],
	["ga", "ga-IE"],
	["ja", "ja-JP"],
	["it", "it-IT"],
	["nl", "nl-NL"],
	["pl", "pl-PL"],
	["ru", "ru-RU"],
	["sk", "sk-SK"],
	["cs", "cs-CZ"],
	["vi", "vi-VN"],
	["zh", "zh-CN"],
	["zh-TW", "zh-TW"],
	["ko", "ko-KR"],
	["bg", "bg-BG"],
	["id", "id-ID"],
	["tr", "tr-TR"],
	["hu", "hu-HU"],
	["no", "no-NO"],
	["uk", "uk-UA"],
	["az", "az-AZ"],
	["fa", "fa-IR"],
];

type Messages = typeof langList & typeof langEn & typeof langUi;

const englishMessages: Messages = Object.assign({}, langList, langEn, langUi);

// English is always there. The other languages are only downloaded when they are used.
const languageFiles = import.meta.glob<{ default: Partial<Messages> }>([
	"./lang/*.json",
	"!./lang/{en,ui,lang-list}.json",
]);

const loadMessages = async (locale?: string): Promise<Messages> => {
	const requestedLocale = (locale || "en").toLowerCase();
	const shortLocale = requestedLocale.slice(0, 2);
	const localeOption =
		localeOptions.find((option) => option[1].toLowerCase() === requestedLocale) ??
		localeOptions.find((option) => option[0].toLowerCase() === shortLocale);

	const load = localeOption && languageFiles[`./lang/${localeOption[0].toLowerCase()}.json`];
	if (!load) {
		return englishMessages;
	}
	try {
		return Object.assign({}, englishMessages, (await load()).default);
	} catch (err) {
		console.error(`Couldn't load the language ${locale}`, err);
		return englishMessages;
	}
};

const getFlagCodeForLocale = (locale?: string) => {
	const requestedLocale = (locale || "en").toLowerCase();
	if (requestedLocale === "zh-tw") {
		return "TW";
	}
	if (requestedLocale === "pt-br") {
		return "BR";
	}
	const thisLocale = requestedLocale.slice(0, 2);

	// only add to this if your flag is different from the locale code
	const specialCases: Record<string, string> = {
		ja: "jp", // Japan
		zh: "cn", // China
		vi: "vn", // Vietnam
		ko: "kr", // Korea
		cs: "cz", // Czechia
		ga: "ie", // Ireland (Irish)
		et: "ee", // Estonia (ISO 3166-1). "et" as a country code would be Ethiopia.
		uk: "ua", // Ukraine
		fa: "ir", // Iran (Persian)
	};

	if (specialCases[thisLocale]) {
		return specialCases[thisLocale].toUpperCase();
	}
	return thisLocale.toUpperCase();
};

const rtlLocales = ["fa"];

const isRTLLocale = (locale?: string) => rtlLocales.includes((locale || "en").slice(0, 2));

const applyDocumentLocale = (locale: string): void => {
	document.documentElement.lang = locale;
	document.documentElement.dir = isRTLLocale(locale) ? "rtl" : "ltr";
};

const getLocale = (short = false) => {
	let loc = window.localStorage.getItem("locale");
	if (!loc) {
		loc = document.documentElement.lang;
	}
	if (short) {
		return loc.slice(0, 2);
	}
	// finally, fallback
	if (!loc) {
		loc = "en";
	}
	return loc;
};

const cache = createIntlCache();

applyDocumentLocale(getLocale());
let intl = createIntl({ locale: getLocale(), messages: englishMessages }, cache);

// Loads the stored language. Wait for it before the first render.
const initLocale = async (): Promise<void> => {
	const locale = getLocale();
	const messages = await loadMessages(locale);
	intl = createIntl({ locale, messages }, cache);
};

// Stores the language. The page has to be reloaded to show it.
const changeLocale = (locale: string): void => {
	window.localStorage.setItem("locale", locale);
	applyDocumentLocale(locale);
};

// This is a translation component that wraps the translation in a span with a data
// attribute so devs can inspect the element to see the translation ID
const T = ({
	id,
	data,
	tData,
}: {
	id: string;
	data?: Record<string, string | number | undefined>;
	tData?: Record<string, string>;
}) => {
	const translatedData: Record<string, string> = {};
	if (tData) {
		// iterate over tData and translate each value
		Object.entries(tData).forEach(([key, value]) => {
			translatedData[key] = intl.formatMessage({ id: value });
		});
	}
	return (
		<span data-translation-id={id}>
			{intl.formatMessage(
				{ id },
				{
					...data,
					...translatedData,
				},
			)}
		</span>
	);
};

//console.log("L:", localeOptions);

export {
	changeLocale,
	createIntl,
	getFlagCodeForLocale,
	getLocale,
	initLocale,
	intl,
	isRTLLocale,
	loadMessages,
	localeOptions,
	T,
};
