import type { TakeoffTemplate } from "../model/types";
import { normalizeTakeoffTemplates } from "./projectFile/takeoffTemplates";

/**
 * App-local takeoff-template library (the stamp-defaults precedent): a
 * convenience copy on this computer, stored in localStorage and copied into
 * projects on apply. The project file remains the portable home; the library
 * never feeds project data. Storage failures (quota, blocked storage,
 * corrupt JSON) degrade to an empty/unchanged list — never a throw into a
 * save flow.
 */

export const TAKEOFF_TEMPLATE_LIBRARY_KEY = "gridscalr.takeoffTemplates.v1";
export const TAKEOFF_TEMPLATE_LIBRARY_LIMIT = 100;

interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): KeyValueStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function storageOr(storage?: KeyValueStorage): KeyValueStorage | null {
  return storage ?? defaultStorage();
}

/** Loads the library, normalized like project templates; corrupt data reads empty. */
export function loadTakeoffTemplateLibrary(storage?: KeyValueStorage): TakeoffTemplate[] {
  const store = storageOr(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(TAKEOFF_TEMPLATE_LIBRARY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return normalizeTakeoffTemplates(parsed).slice(0, TAKEOFF_TEMPLATE_LIBRARY_LIMIT);
  } catch {
    return [];
  }
}

/**
 * Persists the library. Returns false when storage refuses the write
 * (quota/blocked); the caller's project-side copy is unaffected.
 */
export function saveTakeoffTemplateLibrary(
  templates: readonly TakeoffTemplate[],
  storage?: KeyValueStorage,
): boolean {
  const store = storageOr(storage);
  if (!store) return false;
  try {
    store.setItem(
      TAKEOFF_TEMPLATE_LIBRARY_KEY,
      JSON.stringify(templates.slice(0, TAKEOFF_TEMPLATE_LIBRARY_LIMIT)),
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Adds one template to the library, replacing the entry with the same stable
 * id (an explicit update) and refusing a new entry past the limit. Returns
 * the resulting list and whether the write landed.
 */
export function upsertTakeoffTemplateLibrary(
  template: TakeoffTemplate,
  storage?: KeyValueStorage,
): { templates: TakeoffTemplate[]; saved: boolean } {
  const current = loadTakeoffTemplateLibrary(storage);
  const index = current.findIndex((entry) => entry.id === template.id);
  let next: TakeoffTemplate[];
  if (index >= 0) {
    next = [...current];
    next[index] = template;
  } else {
    if (current.length >= TAKEOFF_TEMPLATE_LIBRARY_LIMIT) {
      return { templates: current, saved: false };
    }
    next = [...current, template];
  }
  return { templates: next, saved: saveTakeoffTemplateLibrary(next, storage) };
}

/** Removes one library template by stable id. */
export function removeTakeoffTemplateFromLibrary(
  templateId: string,
  storage?: KeyValueStorage,
): { templates: TakeoffTemplate[]; saved: boolean } {
  const next = loadTakeoffTemplateLibrary(storage).filter((entry) => entry.id !== templateId);
  return { templates: next, saved: saveTakeoffTemplateLibrary(next, storage) };
}

/** Serializes one template as a portable JSON file body. */
export function serializeTakeoffTemplate(template: TakeoffTemplate): string {
  return `${JSON.stringify(template, null, 2)}\n`;
}

/**
 * Parses one template JSON file body through the same normalizer project
 * files use. Returns null for anything that is not one usable template.
 */
export function parseTakeoffTemplateJson(text: string): TakeoffTemplate | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const templates = normalizeTakeoffTemplates([parsed]);
  const template = templates[0];
  return template && template.name.trim() ? template : null;
}
