import {
  dynamicTokenNames,
  hasDynamicTokens,
  isDynamicTokenKey,
  type DynamicTokenKey,
} from "../../../model/toolChest";
import type { DynamicText } from "../../../model/types";
import { t } from "../../../i18n";

/**
 * Dynamic tokens for text and stamp tools (schema 30). Storage always uses
 * the canonical keys `{user}`, `{date}`, `{time}`; the UI shows and inserts
 * the localized names (`{användare}` … in Swedish). Resolution is plain text
 * substitution into an editable snapshot — no expressions, no network, and
 * `{user}` comes only from the optional local display name, never from the
 * OS account.
 */

export interface TokenValues {
  user: string;
  date: string;
  time: string;
}

export const TOKEN_WORD_KEYS: Record<
  DynamicTokenKey,
  "toolChest.tokenWord.user" | "toolChest.tokenWord.date" | "toolChest.tokenWord.time"
> = {
  user: "toolChest.tokenWord.user",
  date: "toolChest.tokenWord.date",
  time: "toolChest.tokenWord.time",
};

/** The token as shown in the current UI language, braces included. */
export function localizedTokenName(key: DynamicTokenKey): string {
  return `{${t(TOKEN_WORD_KEYS[key])}}`;
}

/** Canonicalizes a UI-typed template written with localized token names. */
export function canonicalizeTokenTemplate(text: string): string {
  let result = text;
  for (const key of ["user", "date", "time"] as const) {
    const localized = localizedTokenName(key);
    if (localized !== `{${key}}`) result = result.split(localized).join(`{${key}}`);
  }
  return result;
}

/** Presents a stored canonical template in the current UI language. */
export function localizeTokenTemplate(template: string): string {
  let result = template;
  for (const key of ["user", "date", "time"] as const) {
    const localized = localizedTokenName(key);
    if (localized !== `{${key}}`) result = result.split(`{${key}}`).join(localized);
  }
  return result;
}

/**
 * Resolves a canonical template with the given values. Unknown tokens are
 * left untouched (the validator reports them); `{user}` with an empty
 * display name resolves to the empty string — placement prompts first when
 * the template needs a name and none is stored.
 */
export function resolveTokenTemplate(template: string, values: TokenValues): string {
  return template.replace(/\{([^{}]+)\}/g, (whole, name: string) => {
    const key = name.trim();
    return isDynamicTokenKey(key) ? values[key] : whole;
  });
}

export function templateNeedsUser(template: string): boolean {
  return dynamicTokenNames(template).includes("user");
}

export function templateHasTokens(template: string): boolean {
  return hasDynamicTokens(template);
}

/** Builds the item record for a fresh placement from a token template. */
export function dynamicTextForPlacement(
  template: string,
  values: TokenValues,
  now: string,
): { text: string; dynamicText: DynamicText } {
  const resolved = resolveTokenTemplate(template, values);
  return {
    text: resolved,
    dynamicText: { template, resolved, resolvedAt: now },
  };
}

/** Re-resolves a stored record; the caller previews old vs new before writing. */
export function refreshedDynamicText(
  record: DynamicText,
  values: TokenValues,
  now: string,
): DynamicText {
  return {
    template: record.template,
    resolved: resolveTokenTemplate(record.template, values),
    resolvedAt: now,
  };
}
