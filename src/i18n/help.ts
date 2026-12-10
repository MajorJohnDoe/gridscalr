import { HELP_CONTENT, QUICK_START_SV, USER_GUIDE_SV, type HelpTopic } from "../help/content";
import { SUPPORTED_LOCALES, currentLocale, type HelpBundleId, type Locale } from "./index";

type HelpBundleTopic = Exclude<HelpTopic, "about">;

/**
 * Per-language help bundles. A topic without a translation in the active
 * bundle falls back to the English content, so a partially translated
 * language still shows complete help.
 */
const HELP_BUNDLES: Record<HelpBundleId, Record<HelpBundleTopic, string>> = {
  en: HELP_CONTENT,
  sv: { ...HELP_CONTENT, quickstart: QUICK_START_SV, guide: USER_GUIDE_SV },
};

const helpBundles = Object.fromEntries(
  Object.entries(SUPPORTED_LOCALES).map(([id, descriptor]) => [id, HELP_BUNDLES[descriptor.help]]),
) as Record<Locale, Record<HelpBundleTopic, string>>;

export function helpContentFor(topic: HelpBundleTopic, locale: Locale = currentLocale()): string {
  return helpBundles[locale]?.[topic] ?? HELP_CONTENT[topic];
}

/** True when the topic has real translated content in the locale, not the English fallback. */
export function isHelpContentLocalized(
  topic: HelpBundleTopic,
  locale: Locale = currentLocale(),
): boolean {
  return helpContentFor(topic, locale) !== HELP_CONTENT[topic];
}
