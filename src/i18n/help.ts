import {
  HELP_CONTENT,
  QUICK_START_SV,
  SHORTCUTS_SV,
  USER_GUIDE_SV,
  WORKFLOWS_SV,
  type HelpTopic,
} from "../help/content";
import {
  SUPPORTED_LOCALES,
  currentLocale,
  localeDescriptor,
  type HelpBundleId,
  type Locale,
} from "./index";

type HelpBundleTopic = Exclude<HelpTopic, "about">;

/**
 * Per-language help bundles. A topic without a translation in the active
 * bundle falls back to the English content, so a partially translated
 * language still shows complete help.
 */
const HELP_BUNDLES: Record<HelpBundleId, Record<HelpBundleTopic, string>> = {
  en: HELP_CONTENT,
  sv: {
    ...HELP_CONTENT,
    quickstart: QUICK_START_SV,
    guide: USER_GUIDE_SV,
    workflows: WORKFLOWS_SV,
    shortcuts: SHORTCUTS_SV,
  },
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

/**
 * True when the dialog should note that this topic is English-only: the
 * locale uses a non-English help bundle, but that bundle has no translation
 * for the topic. English locales never get the note — their bundle IS the
 * English content. The en-XA pseudo-locale shares the English bundle, so it
 * never gets the note either; if it ever gains its own bundle content,
 * `isHelpContentLocalized` above decides per topic.
 */
export function shouldShowEnglishFallbackNote(
  topic: HelpBundleTopic,
  locale: Locale = currentLocale(),
): boolean {
  return localeDescriptor(locale).help !== "en" && !isHelpContentLocalized(topic, locale);
}
