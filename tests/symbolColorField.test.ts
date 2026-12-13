// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { t } from "../src/i18n";
import type { MarkupItem } from "../src/model/types";
import { pageIdFor } from "./helpers/pages";
import {
  commonSchematicSymbolColor,
  itemIconColor,
  schematicSymbolColorField,
} from "../src/ui/symbolColor";

const NOW = "2026-01-01T00:00:00.000Z";

function symbolItem(overrides: Partial<MarkupItem>): MarkupItem {
  return {
    id: "item_symbol",
    pageId: pageIdFor(1),
    kind: "symbol",
    points: [{ x: 60, y: 60 }],
    color: "#8a4fbf",
    strokeWidth: 2,
    symbolId: "schematic.sensor",
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe("shared symbol colour UI (#485)", () => {
  it("resolves the row icon colour for schematic, sign and other items", () => {
    expect(itemIconColor(symbolItem({ fillColor: "#C0392B" }))).toBe("#c0392b");
    expect(itemIconColor(symbolItem({}))).toBe("#111111");
    expect(itemIconColor(symbolItem({ symbolId: "fire.extinguisher", fillColor: "#C0392B" }))).toBe(
      "#8a4fbf",
    );
    expect(itemIconColor(symbolItem({ kind: "rect", symbolId: undefined }))).toBe("#8a4fbf");
  });

  it("resolves the common schematic colour for a bulk selection", () => {
    const a = symbolItem({ id: "item_a", fillColor: "#1f6fb2" });
    const b = symbolItem({ id: "item_b", fillColor: "#1F6FB2" });
    const c = symbolItem({ id: "item_c" });
    expect(commonSchematicSymbolColor([a, b])).toBe("#1f6fb2");
    expect(commonSchematicSymbolColor([a, c])).toBe("#111111");
    expect(commonSchematicSymbolColor([])).toBe("#111111");
  });

  it("builds the Properties colour field with its eyedropper and change callback", () => {
    const onColorChange = vi.fn();
    const field = schematicSymbolColorField({
      color: "#c0392b",
      disabled: true,
      onColorChange,
    });
    document.body.append(field);

    expect(field.querySelector(".field-label")?.textContent).toBe(t("toolFlyout.colour"));
    const input = field.querySelector<HTMLInputElement>('input[type="color"]');
    expect(input).not.toBeNull();
    expect(input?.value).toBe("#c0392b");
    expect(input?.disabled).toBe(true);
    expect(field.querySelector(".color-pick")).not.toBeNull();

    input!.value = "#1f6fb2";
    input!.dispatchEvent(new Event("change", { bubbles: true }));
    expect(onColorChange).toHaveBeenCalledWith("#1f6fb2");
  });

  it("passes the bulk aria-label and lock title through to the input", () => {
    const field = schematicSymbolColorField({
      color: "#111111",
      disabled: true,
      ariaLabel: t("toolFlyout.colour"),
      title: t("inspector.unlockSelectedSymbols"),
      onColorChange: vi.fn(),
    });
    const input = field.querySelector<HTMLInputElement>('input[type="color"]');
    expect(input?.getAttribute("aria-label")).toBe(t("toolFlyout.colour"));
    expect(input?.title).toBe(t("inspector.unlockSelectedSymbols"));
  });
});
