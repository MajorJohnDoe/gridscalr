import { currentLocale, type Locale } from "../i18n";

/**
 * Help images are bundled by Vite so the offline help dialog can display them.
 * Only files inside docs/screenshots are available; the Markdown renderer never
 * receives a filesystem path.
 *
 * The English set lives directly in `docs/screenshots/`; the Swedish set is
 * captured into `docs/screenshots/sv/` by `npm run docs:capture:sv` and uses
 * the same basenames, because the Swedish guides reference images by the same
 * relative paths as the English ones. When the UI locale is Swedish, the
 * Swedish image wins and any image without a Swedish capture falls back to
 * the English one; every other locale resolves the English set.
 */
const englishModules = import.meta.glob("../../docs/screenshots/*.{png,webp}", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;
const swedishModules = import.meta.glob("../../docs/screenshots/sv/*.{png,webp}", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

function byBasename(modules: Record<string, string>): Map<string, string> {
  const map = new Map<string, string>();
  for (const [path, url] of Object.entries(modules)) {
    const name = path.split("/").pop();
    if (name) map.set(name, url);
  }
  return map;
}

const englishByName = byBasename(englishModules);
const swedishByName = byBasename(swedishModules);

export const HELP_IMAGE_NAMES = [...englishByName.keys()].sort();

/** Basenames available for a locale: the Swedish set for `sv`, the English set otherwise. */
export function helpImageNamesForLocale(locale: Locale = currentLocale()): string[] {
  return [...(locale === "sv" ? swedishByName : englishByName).keys()].sort();
}

/** The Swedish image for `name` when the locale is Swedish, else the English fallback. */
export function localizedHelpImageUrl(
  name: string,
  locale: Locale,
  localizedByName: ReadonlyMap<string, string>,
  englishByNameToUse: ReadonlyMap<string, string>,
): string | null {
  if (locale === "sv") return localizedByName.get(name) ?? englishByNameToUse.get(name) ?? null;
  return englishByNameToUse.get(name) ?? null;
}

export function resolveHelpImage(src: string, locale: Locale = currentLocale()): string | null {
  const name = src.split(/[\\/]/).pop() ?? "";
  return localizedHelpImageUrl(name, locale, swedishByName, englishByName);
}
