import { t, translate, type MessageKey } from "../../i18n";
import { canonicalColor } from "../color";
import type { InspectionStatus, MarkupItem, SymbolCategory } from "../types";
import { roundedRectPathData } from "../symbolPaths";
import {
  INSPECTION_STATUSES,
  INSPECTION_STATUS_COLORS,
  SYMBOL_CATEGORY_COLORS,
  SYMBOL_CATEGORY_LABELS,
} from "./categories";
import { symbolById } from "./catalog";
import { centerArt } from "./signArt";
import { filled, stroked, SIGN_BADGE } from "./signArtHelpers";
import type { SymbolDefinition } from "./types";

export const UNKNOWN_SYMBOL: SymbolDefinition = {
  id: "unknown",
  name: translate("en", "symbol.unknown"),
  category: "building",
  keywords: ["unknown", "missing"],
  art: centerArt({
    shapes: [
      filled(
        [roundedRectPathData(8, 8, 48, 48, 7), roundedRectPathData(15, 15, 34, 34, 4)].join(" "),
        "evenodd",
      ),
      stroked("M 23 23 L 41 41", 6),
      stroked("M 41 23 L 23 41", 6),
    ],
    badge: SIGN_BADGE,
  }),
};

export function symbolFor(id: string | undefined): SymbolDefinition {
  return symbolById(id) ?? UNKNOWN_SYMBOL;
}

export function hasSymbol(id: string | undefined): boolean {
  return Boolean(symbolById(id));
}

export function symbolName(id: string | undefined): string {
  const symbol = symbolFor(id);
  return t(`symbol.${symbol.id}` as MessageKey);
}

export function symbolCategoryOf(id: string | undefined): SymbolCategory {
  return symbolFor(id).category;
}

export function symbolCategoryLabel(category: SymbolCategory | undefined): string {
  return category ? t(`symbolCategory.${category}` as MessageKey) : t("symbolCategory.none");
}

/**
 * Search text for the library. English names stay in the index, and the
 * keyword list carries the Swedish display names, so both languages match
 * regardless of the active UI language.
 */
export function symbolSearchText(symbol: SymbolDefinition): string {
  return [
    symbol.name,
    symbolName(symbol.id),
    SYMBOL_CATEGORY_LABELS[symbol.category],
    symbolCategoryLabel(symbol.category),
    ...symbol.keywords,
  ]
    .join(" ")
    .toLocaleLowerCase();
}

export function symbolCategoryColor(category: SymbolCategory | undefined): string {
  return category ? SYMBOL_CATEGORY_COLORS[category] : "#9aa8ae";
}

/**
 * Historical schematic glyph colour. Schematic symbols rendered in this
 * near-black before #112, and projects created before then carry no
 * `fillColor` override on their schematic symbols.
 */
export const DEFAULT_SCHEMATIC_SYMBOL_COLOR = "#111111";

/**
 * Effective glyph colour for a schematic symbol: the explicit `fillColor`
 * override when present and valid, otherwise the historical default. The
 * shared `color` field cannot carry this override: item creation always
 * stores the category colour there (also for schematic symbols), so it has
 * no absent state that could mean "keep the old appearance".
 */
export function schematicSymbolColor(item: Pick<MarkupItem, "fillColor">): string {
  return canonicalColor(item.fillColor) ?? DEFAULT_SCHEMATIC_SYMBOL_COLOR;
}

export function inspectionStatusLabel(status: InspectionStatus | undefined): string {
  return status ? t(`inspectionStatus.${status}` as MessageKey) : t("inspectionStatus.notAssessed");
}

export function inspectionStatusColor(status: InspectionStatus | undefined): string {
  return status ? INSPECTION_STATUS_COLORS[status] : "#9aa8ae";
}

export function isInspectionStatus(value: unknown): value is InspectionStatus {
  return typeof value === "string" && INSPECTION_STATUSES.includes(value as InspectionStatus);
}
