import type {
  ToolFieldSetSnapshot,
  ToolPayload,
  ToolSelectionItem,
  ToolSelectionSnapshot,
} from "../../model/types";
import type { CustomValue } from "../../model/types";
import { normalizeFieldDefinitions, normalizeFieldSets } from "./fields";
import { isPoint } from "./shared";

/**
 * Schema 31 Tool Chest payload additions (ADR 0019): content-addressed asset
 * references, the field-set snapshot and the selection composition snapshot.
 * References and hash strings are preserved even when malformed so the
 * project doctor reports them instead of the normalizer silently repairing or
 * dropping them.
 */

type Report = (code: string) => void;
export type SelectionTemplateNormalizer = (
  raw: unknown,
  report: Report,
  allowImage: boolean,
) => ToolSelectionItem | undefined;

function finitePositive(value: unknown, min: number, max: number): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.max(min, Math.min(max, value))
    : undefined;
}

function normalizeDefaults(value: unknown, report: Report): Record<string, CustomValue> {
  const defaults: Record<string, CustomValue> = {};
  if (typeof value !== "object" || value === null || Array.isArray(value)) return defaults;
  const entries = Object.entries(value as Record<string, unknown>).slice(0, 500);
  for (const [key, entry] of entries) {
    const id = key.trim().slice(0, 120);
    if (!id) {
      report("droppedToolFieldSetDefault");
      continue;
    }
    const valid =
      entry === null ||
      typeof entry === "string" ||
      typeof entry === "number" ||
      typeof entry === "boolean" ||
      (Array.isArray(entry) && entry.every((item) => typeof item === "string"));
    if (!valid) {
      report("droppedToolFieldSetDefault");
      continue;
    }
    defaults[id] = Array.isArray(entry) ? [...entry] : (entry as CustomValue);
  }
  return defaults;
}

/** Normalizes a field-set tool snapshot; missing/malformed data is reported. */
export function normalizeToolFieldSetSnapshot(
  value: unknown,
  report?: Report,
): ToolFieldSetSnapshot | undefined {
  const emit: Report = (code) => report?.(code);
  if (typeof value !== "object" || value === null) return undefined;
  const raw = value as Partial<ToolFieldSetSnapshot>;
  if (raw.version !== 1) {
    emit("droppedToolFieldSetSnapshot");
    return undefined;
  }
  const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 120) : "";
  const fieldDefinitions =
    Array.isArray(raw.fieldDefinitions) && raw.fieldDefinitions !== null
      ? normalizeFieldDefinitions(raw.fieldDefinitions.slice(0, 500), emit)
      : [];
  const fieldSets = Array.isArray(raw.fieldSets)
    ? normalizeFieldSets(raw.fieldSets.slice(0, 100), fieldDefinitions, emit)
    : [];
  return {
    version: 1,
    name,
    fieldDefinitions,
    fieldSets,
    defaults: normalizeDefaults(raw.defaults, emit),
  };
}

/** Normalizes a selection composition snapshot; malformed values are reported. */
export function normalizeToolSelectionSnapshot(
  value: unknown,
  normalizeTemplate: SelectionTemplateNormalizer,
  report?: Report,
): ToolSelectionSnapshot | undefined {
  const emit: Report = (code) => report?.(code);
  if (typeof value !== "object" || value === null) return undefined;
  const raw = value as Partial<ToolSelectionSnapshot>;
  if (raw.version !== 1) {
    emit("droppedToolSelectionSnapshot");
    return undefined;
  }
  const anchor = isPoint(raw.anchor) ? { ...raw.anchor } : undefined;
  if (!anchor && raw.anchor !== undefined) emit("repairedToolSelection");
  const rawItems = Array.isArray(raw.items) ? raw.items.slice(0, 500) : [];
  const items: ToolSelectionItem[] = [];
  for (const entry of rawItems) {
    if (typeof entry !== "object" || entry === null) {
      emit("droppedToolSelectionItem");
      continue;
    }
    const record = entry as Record<string, unknown>;
    if (record.kind === "image") {
      if (
        !Array.isArray(record.points) ||
        record.points.length < 2 ||
        !record.points.every(isPoint)
      ) {
        emit("droppedToolSelectionItem");
        continue;
      }
    }
    const template = normalizeTemplate(record, emit, true);
    if (!template) {
      emit("droppedToolSelectionItem");
      continue;
    }
    const item: ToolSelectionItem = { ...template };
    if (typeof record.assetHash === "string")
      item.assetHash = record.assetHash.trim().slice(0, 200);
    else if (record.assetHash !== undefined) emit("repairedToolSelection");
    if (typeof record.assetKind === "string") {
      item.assetKind = record.assetKind.slice(0, 16) as ToolSelectionItem["assetKind"];
    } else if (record.assetKind !== undefined) emit("repairedToolSelection");
    items.push(item);
  }
  return { version: 1, anchor: anchor ?? { x: 0, y: 0 }, items };
}

/** Adds the schema 31 payload fields to an already-normalized base payload. */
export function normalizePhase2Payload(
  raw: ToolPayload,
  payload: ToolPayload,
  normalizeTemplate: SelectionTemplateNormalizer,
  report?: Report,
): void {
  const emit: Report = (code) => report?.(code);
  if (raw.assetHash !== undefined) {
    if (typeof raw.assetHash === "string") payload.assetHash = raw.assetHash.trim().slice(0, 200);
    else emit("repairedToolPayload");
  }
  if (raw.assetKind !== undefined) {
    if (typeof raw.assetKind === "string" && raw.assetKind.length <= 16) {
      payload.assetKind = raw.assetKind as ToolPayload["assetKind"];
    } else emit("repairedToolPayload");
  }
  const widthPt = finitePositive(raw.widthPt, 0.1, 1_000_000);
  if (widthPt !== undefined) payload.widthPt = widthPt;
  else if (raw.widthPt !== undefined) emit("repairedToolPayload");
  const heightPt = finitePositive(raw.heightPt, 0.1, 1_000_000);
  if (heightPt !== undefined) payload.heightPt = heightPt;
  else if (raw.heightPt !== undefined) emit("repairedToolPayload");
  if (raw.imageMode === "background" || raw.imageMode === "annotation") {
    payload.imageMode = raw.imageMode;
  } else if (raw.imageMode !== undefined) {
    emit("repairedToolPayload");
  }
  if (raw.fieldSet !== undefined) {
    const snapshot = normalizeToolFieldSetSnapshot(raw.fieldSet, report);
    if (snapshot) payload.fieldSet = snapshot;
  }
  if (raw.selection !== undefined) {
    const selection = normalizeToolSelectionSnapshot(raw.selection, normalizeTemplate, report);
    if (selection) payload.selection = selection;
  }
}
