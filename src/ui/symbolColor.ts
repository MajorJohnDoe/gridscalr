import {
  DEFAULT_SCHEMATIC_SYMBOL_COLOR,
  isSchematicSymbol,
  schematicSymbolColor,
} from "../features/schematics";
import { t } from "../i18n";
import type { MarkupItem } from "../model/types";
import { colorInputValue, setColorInput } from "./colorInput";
import { colorWithEyedropper } from "./colorPicker";
import { el } from "./dom";

/**
 * Shared schematic-symbol colour presentation for the panels (#485).
 *
 * Canvas and PDF export already resolve the glyph colour through the one
 * `schematicSymbolColor` helper; the rows and the Properties colour fields
 * now share this module instead of repeating the schematic ternary and the
 * eyedropper colour-field construction at every site.
 */

/**
 * Colour of a row icon in the Layers and Markups panels: the glyph colour
 * override for schematic symbols, otherwise the item colour (sign symbols
 * keep their stored category colour, exactly as the rows rendered before).
 */
export function itemIconColor(item: MarkupItem): string {
  return item.kind === "symbol" && isSchematicSymbol(item.symbolId)
    ? schematicSymbolColor(item)
    : item.color;
}

/**
 * The schematic glyph colour shared by a selection: the common override
 * when every symbol agrees, otherwise the historical default.
 */
export function commonSchematicSymbolColor(items: readonly MarkupItem[]): string {
  const first = items[0] ? schematicSymbolColor(items[0]) : DEFAULT_SCHEMATIC_SYMBOL_COLOR;
  return items.every((item) => schematicSymbolColor(item) === first)
    ? first
    : DEFAULT_SCHEMATIC_SYMBOL_COLOR;
}

export interface SchematicSymbolColorFieldOptions {
  /** Colour shown in the picker; a valid #rrggbb or a value the input normalizes. */
  color: string;
  disabled: boolean;
  /** Called with the canonical colour when the picker changes. */
  onColorChange: (color: string) => void;
  /** Optional aria-label for the colour input (bulk selection sets one). */
  ariaLabel?: string;
  /** Optional title for the colour input (bulk selection explains a lock). */
  title?: string;
}

/** The Properties colour field for schematic symbols, with its eyedropper. */
export function schematicSymbolColorField(options: SchematicSymbolColorFieldOptions): HTMLElement {
  const colorLabel = t("toolFlyout.colour");
  const colorField = el("label", "field");
  colorField.append(el("span", "field-label", colorLabel));
  const colorInput = el("input", "color-swatch");
  colorInput.type = "color";
  setColorInput(colorInput, options.color, DEFAULT_SCHEMATIC_SYMBOL_COLOR);
  colorInput.disabled = options.disabled;
  if (options.ariaLabel !== undefined) colorInput.setAttribute("aria-label", options.ariaLabel);
  if (options.title !== undefined) colorInput.title = options.title;
  colorInput.addEventListener("change", () => {
    options.onColorChange(colorInputValue(colorInput, DEFAULT_SCHEMATIC_SYMBOL_COLOR));
  });
  colorField.append(colorWithEyedropper(colorInput, colorLabel));
  return colorField;
}
