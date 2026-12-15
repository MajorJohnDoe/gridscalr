import {
  CUSTOM_SUMMARY_CARD_NAME_MAX_LENGTH,
  customSummaryCardUsesSourceId,
  isCustomSummaryCardKind,
} from "../../model/summary";
import type { CustomSummaryCard } from "../../model/types";
import { uniqueId } from "./shared";

/**
 * Schema 29 user-defined summary key figure ("egna nyckeltal") normalization.
 *
 * Entries are sanitized like their siblings: trimmed and clamped name and
 * ids, duplicate ids made unique deterministically, malformed entries
 * reported and dropped, and `visible` defaulting to true. One deliberate
 * difference: a `sourceId` that points nowhere is kept — the integrity
 * validator reports it and the card renders zero with a Configure action,
 * never a silently remapped or dropped source. The spaces kinds carry no
 * source and any stored `sourceId` on them is discarded here.
 */

type Report = (code: string) => void;

function trimmed(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

export function normalizeCustomSummaryCards(value: unknown, report?: Report): CustomSummaryCard[] {
  if (!Array.isArray(value)) return [];
  const cards: CustomSummaryCard[] = [];
  const ids = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) {
      report?.("droppedCustomSummaryCard");
      continue;
    }
    const raw = entry as Partial<CustomSummaryCard>;
    const rawId = trimmed(raw.id, 120);
    const name = trimmed(raw.name, CUSTOM_SUMMARY_CARD_NAME_MAX_LENGTH);
    if (!rawId || !name || !isCustomSummaryCardKind(raw.kind)) {
      report?.("droppedCustomSummaryCard");
      continue;
    }
    const id = uniqueId(rawId, ids);
    if (id !== rawId) report?.("repairedCustomSummaryCardId");
    const card: CustomSummaryCard = {
      id,
      name,
      kind: raw.kind,
      visible: raw.visible !== false,
    };
    if (customSummaryCardUsesSourceId(raw.kind)) {
      const sourceId = trimmed(raw.sourceId, 120);
      // Kept even when it dangles: the validator reports it, this
      // normalizer never silently drops or remaps a reference.
      if (sourceId) card.sourceId = sourceId;
    }
    cards.push(card);
  }
  return cards;
}
