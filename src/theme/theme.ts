import { loadAppPreferences, saveAppPreferences, type ThemePreference } from "../io/appPreferences";
import type { MessageKey } from "../i18n/types.generated";

export type ThemeId =
  | "medium-grey"
  | "light-green"
  | "light-grey"
  | "dark-grey"
  | "jade"
  | "navy"
  | "slate"
  | "graphite";

export interface ThemeOption {
  value: ThemePreference;
  labelKey: MessageKey;
}

export const THEME_OPTIONS: ThemeOption[] = [
  { value: "system", labelKey: "theme.system" },
  { value: "medium-grey", labelKey: "theme.mediumGrey" },
  { value: "light-green", labelKey: "theme.lightGreen" },
  { value: "light-grey", labelKey: "theme.lightGrey" },
  { value: "dark-grey", labelKey: "theme.darkGrey" },
  { value: "jade", labelKey: "theme.jade" },
  { value: "navy", labelKey: "theme.navy" },
  { value: "slate", labelKey: "theme.slate" },
  { value: "graphite", labelKey: "theme.graphite" },
];

const LIGHT_QUERY = "(prefers-color-scheme: light)";

/**
 * Palettes that carry dark text on light surfaces inside the app.
 * `public/boot-theme.js` repeats this list as a standalone pre-paint script
 * (it cannot import this module); `tests/theme.test.ts` pins the two sides
 * together so a palette added on only one side fails the suite.
 */
export const LIGHT_THEMES: ReadonlySet<ThemeId> = new Set<ThemeId>(["light-green", "light-grey"]);

export function resolveTheme(preference: ThemePreference): ThemeId {
  if (preference !== "system") return preference;
  if (typeof window === "undefined" || !window.matchMedia) return "medium-grey";
  return window.matchMedia(LIGHT_QUERY).matches ? "light-green" : "medium-grey";
}

export function applyTheme(preference: ThemePreference): ThemeId {
  const theme = resolveTheme(preference);
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = LIGHT_THEMES.has(theme) ? "light" : "dark";
  return theme;
}

export function setThemePreference(preference: ThemePreference): ThemeId {
  saveAppPreferences({ theme: preference });
  const theme = applyTheme(preference);
  window.dispatchEvent(new CustomEvent("gridscalr:theme-changed", { detail: theme }));
  return theme;
}

export function currentThemePreference(): ThemePreference {
  return loadAppPreferences().theme;
}

/** Re-applies System mode when the operating system appearance changes. */
export function watchSystemTheme(): () => void {
  if (typeof window === "undefined" || !window.matchMedia) return () => undefined;
  const media = window.matchMedia(LIGHT_QUERY);
  const onChange = () => {
    if (loadAppPreferences().theme === "system") applyTheme("system");
  };
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
