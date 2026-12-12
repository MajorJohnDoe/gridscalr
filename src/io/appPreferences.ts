/** App-level preferences stored on this computer, never in the project file. */

import { isLanguagePreference, type LanguagePreference } from "../i18n/registry";

export type { LanguagePreference };

/** Locale-aware CSV for Excel, or RFC 4180 interchange for scripts. */
export type CsvFormat = "locale" | "interchange";

/** Stored theme choice. `system` maps dark to steel and light to light green. */
export type ThemePreference =
  | "system"
  | "steel"
  | "medium-grey"
  | "light-green"
  | "light-grey"
  | "dark-grey"
  | "navy"
  | "slate";

/** Allowed maximum gaps between periodic recovery snapshots. */
export type AutosaveIntervalSeconds = 15 | 30 | 60;

export const AUTOSAVE_INTERVAL_OPTIONS: readonly AutosaveIntervalSeconds[] = [15, 30, 60];

/** Rolling backups kept per project. Bounded in the UI and in the Rust command. */
export const BACKUP_RETENTION_MIN = 2;
export const BACKUP_RETENTION_MAX = 10;
export const DEFAULT_BACKUP_RETENTION = 3;

export interface AutosavePreference {
  /** Whether periodic recovery snapshots are written at all. */
  enabled: boolean;
  /** Maximum time between automatic snapshots after a change. */
  intervalSeconds: AutosaveIntervalSeconds;
}

export interface BackupPreference {
  /** Number of rolling backups kept for one project after a successful save. */
  retention: number;
}

/** Opt-in performance recorder and panel. Off until the user turns it on. */
export interface PerformancePreference {
  recording: boolean;
}

export interface AppPreferences {
  /** UI language. `system` follows the operating system locale. */
  language: LanguagePreference;
  /** CSV separator and decimal style. */
  csvFormat: CsvFormat;
  /** UI theme choice. */
  theme: ThemePreference;
  /** Periodic recovery snapshots. Project files are never saved automatically. */
  autosave: AutosavePreference;
  /** Rolling backup retention applied on the next successful save. */
  backups: BackupPreference;
  /** Performance panel and its recorder. */
  performance: PerformancePreference;
}

const PREFERENCES_KEY = "gridscalr.preferences.v1";

export const DEFAULT_APP_PREFERENCES: AppPreferences = {
  language: "system",
  csvFormat: "locale",
  theme: "steel",
  autosave: { enabled: true, intervalSeconds: 15 },
  backups: { retention: DEFAULT_BACKUP_RETENTION },
  performance: { recording: false },
};

function isLanguage(value: unknown): value is LanguagePreference {
  return isLanguagePreference(value);
}

function isCsvFormat(value: unknown): value is CsvFormat {
  return value === "locale" || value === "interchange";
}

function isTheme(value: unknown): value is ThemePreference {
  return (
    value === "system" ||
    value === "steel" ||
    value === "medium-grey" ||
    value === "light-green" ||
    value === "light-grey" ||
    value === "dark-grey" ||
    value === "navy" ||
    value === "slate"
  );
}

/**
 * Stored-preference migration for themes a release no longer offers. Older
 * releases stored the jade palette as `default` and grey as `grey`; Jade and
 * Graphite were disabled in favour of Steel, so any stored preference
 * naming them (or the old `default`) resolves to Steel. Kept palettes keep
 * their meaning, and an unknown value falls back to the Steel default.
 * `public/boot-theme.js` repeats this table for the pre-paint boot screen.
 */
export function normalizeThemePreference(value: unknown): ThemePreference {
  if (value === "grey") return "dark-grey";
  if (value === "default" || value === "jade" || value === "graphite") return "steel";
  return isTheme(value) ? value : DEFAULT_APP_PREFERENCES.theme;
}

function isAutosaveInterval(value: unknown): value is AutosaveIntervalSeconds {
  return value === 15 || value === 30 || value === 60;
}

/** Missing or invalid autosave fields fall back independently. */
export function normalizeAutosavePreference(value: unknown): AutosavePreference {
  const record = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    enabled:
      typeof record.enabled === "boolean"
        ? record.enabled
        : DEFAULT_APP_PREFERENCES.autosave.enabled,
    intervalSeconds: isAutosaveInterval(record.intervalSeconds)
      ? record.intervalSeconds
      : DEFAULT_APP_PREFERENCES.autosave.intervalSeconds,
  };
}

/** Retention is a whole number inside the documented range; anything else uses the default. */
export function normalizeBackupPreference(value: unknown): BackupPreference {
  const record = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const retention = record.retention;
  return {
    retention:
      typeof retention === "number" &&
      Number.isInteger(retention) &&
      retention >= BACKUP_RETENTION_MIN &&
      retention <= BACKUP_RETENTION_MAX
        ? retention
        : DEFAULT_APP_PREFERENCES.backups.retention,
  };
}

/** The performance panel is opt-in; only an explicit `true` enables it. */
export function normalizePerformancePreference(value: unknown): PerformancePreference {
  const record = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return { recording: record.recording === true };
}

function defaultPreferences(): AppPreferences {
  return {
    ...DEFAULT_APP_PREFERENCES,
    autosave: { ...DEFAULT_APP_PREFERENCES.autosave },
    backups: { ...DEFAULT_APP_PREFERENCES.backups },
    performance: { ...DEFAULT_APP_PREFERENCES.performance },
  };
}

export function loadAppPreferences(): AppPreferences {
  try {
    const raw = localStorage.getItem(PREFERENCES_KEY);
    if (!raw) return defaultPreferences();
    const parsed = JSON.parse(raw) as Partial<AppPreferences>;
    return {
      language: isLanguage(parsed.language) ? parsed.language : DEFAULT_APP_PREFERENCES.language,
      csvFormat: isCsvFormat(parsed.csvFormat)
        ? parsed.csvFormat
        : DEFAULT_APP_PREFERENCES.csvFormat,
      theme: normalizeThemePreference(parsed.theme),
      autosave: normalizeAutosavePreference(parsed.autosave),
      backups: normalizeBackupPreference(parsed.backups),
      performance: normalizePerformancePreference(parsed.performance),
    };
  } catch {
    return defaultPreferences();
  }
}

export function saveAppPreferences(patch: Partial<AppPreferences>): AppPreferences {
  const next: AppPreferences = { ...loadAppPreferences(), ...patch };
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(next));
  } catch {
    // Preferences are a convenience; the running session still uses the value.
  }
  return next;
}

export function resetAppPreferences(): AppPreferences {
  try {
    localStorage.removeItem(PREFERENCES_KEY);
  } catch {
    // Ignore storage failures.
  }
  return defaultPreferences();
}
