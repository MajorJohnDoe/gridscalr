import { describe, expect, it } from "vitest";
import { pageIdFor, withTestPageIds } from "./helpers/pages";
import { parseProject, serializeProject } from "../src/io/projectFile";
import { setItemsSchematicSymbolColor } from "../src/model/commands/itemSymbol";
import { createProject, defaultDocument } from "../src/model/layers";
import { schematicSymbolColor } from "../src/model/symbols/lookup";
import {
  SCHEMA_VERSION,
  type Layer,
  type MarkupItem,
  type Project,
  type SelectionRef,
} from "../src/model/types";

const NOW = "2026-01-01T00:00:00.000Z";

function symbolItem(
  overrides: Partial<MarkupItem> & Pick<MarkupItem, "id" | "symbolId">,
): MarkupItem {
  return {
    pageId: pageIdFor(1),
    kind: "symbol",
    points: [{ x: 60, y: 60 }],
    // Item creation stores the category colour here, also for schematic
    // symbols. It must never become the effective glyph colour.
    color: "#8a4fbf",
    strokeWidth: 2,
    symbolSize: 40,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeProject(items: MarkupItem[]): Project {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 2)));
  const draw = project.layers.find((layer) => layer.kind === "draw");
  if (!draw) throw new Error("Missing draw layer");
  draw.items.push(...items);
  return project;
}

function ref(project: Project, itemId: string): SelectionRef {
  const layer = project.layers.find((candidate) =>
    candidate.items.some((item) => item.id === itemId),
  );
  if (!layer) throw new Error(`Missing item ${itemId}`);
  return { layerId: layer.id, itemId };
}

function makeDrawLayer(id: string, locked: boolean, items: MarkupItem[]): Layer {
  return {
    id,
    name: id,
    kind: "draw",
    visible: true,
    locked,
    opacity: 1,
    color: "#8a4fbf",
    items,
  };
}

function findItem(project: Project, itemId: string): MarkupItem {
  const item = project.layers.flatMap((layer) => layer.items).find((entry) => entry.id === itemId);
  if (!item) throw new Error(`Missing item ${itemId}`);
  return item;
}

describe("schematic symbol colour (#112)", () => {
  it("falls back to the historical #111111 when no override is stored", () => {
    const legacy = symbolItem({ id: "item_legacy", symbolId: "schematic.sensor" });
    expect(legacy.fillColor).toBeUndefined();
    expect(schematicSymbolColor(legacy)).toBe("#111111");
  });

  it("uses a valid stored override and ignores an invalid one", () => {
    expect(
      schematicSymbolColor(
        symbolItem({ id: "item_custom", symbolId: "schematic.sensor", fillColor: "#C0392B" }),
      ),
    ).toBe("#c0392b");
    expect(
      schematicSymbolColor(
        symbolItem({ id: "item_invalid", symbolId: "schematic.sensor", fillColor: "red-ish" }),
      ),
    ).toBe("#111111");
  });

  it("round-trips the override through the project file without a schema change", () => {
    const project = makeProject([
      symbolItem({ id: "item_custom", symbolId: "schematic.sensor", fillColor: "#1f6fb2" }),
      symbolItem({ id: "item_legacy", symbolId: "schematic.sensor" }),
    ]);
    const parsed = parseProject(serializeProject(project));

    expect(SCHEMA_VERSION).toBe(33);
    expect(parsed.schemaVersion).toBe(SCHEMA_VERSION);
    expect(findItem(parsed, "item_custom").fillColor).toBe("#1f6fb2");
    expect(schematicSymbolColor(findItem(parsed, "item_custom"))).toBe("#1f6fb2");
    expect(findItem(parsed, "item_legacy").fillColor).toBeUndefined();
    expect(schematicSymbolColor(findItem(parsed, "item_legacy"))).toBe("#111111");
  });

  it("colours schematic symbols only, skipping signs and locked items", () => {
    const project = makeProject([
      symbolItem({ id: "item_a", symbolId: "schematic.sensor" }),
      symbolItem({ id: "item_b", symbolId: "schematic.fan" }),
      symbolItem({ id: "item_sign", symbolId: "fire.extinguisher", color: "#d3202a" }),
      symbolItem({ id: "item_locked", symbolId: "schematic.sensor", locked: true }),
    ]);
    const refs = ["item_a", "item_b", "item_sign", "item_locked"].map((id) => ref(project, id));

    const result = setItemsSchematicSymbolColor(project, refs, "#c0392b");

    expect(result.changed).toBe(2);
    expect(result.skippedLocked).toBe(1);
    expect(findItem(project, "item_a").fillColor).toBe("#c0392b");
    expect(findItem(project, "item_b").fillColor).toBe("#c0392b");
    expect(findItem(project, "item_sign").fillColor).toBeUndefined();
    expect(findItem(project, "item_locked").fillColor).toBeUndefined();
  });

  it("skips schematic symbols on a locked layer, including below a locked parent", () => {
    const project = makeProject([symbolItem({ id: "item_a", symbolId: "schematic.sensor" })]);
    const lockedLayer = makeDrawLayer("layer_locked", true, [
      symbolItem({ id: "item_layer_locked", symbolId: "schematic.sensor" }),
    ]);
    const parent = makeDrawLayer("layer_parent", true, []);
    const child = makeDrawLayer("layer_child", false, [
      symbolItem({ id: "item_inherited_locked", symbolId: "schematic.fan" }),
    ]);
    child.parentId = parent.id;
    project.layers.push(lockedLayer, parent, child);
    const refs = ["item_a", "item_layer_locked", "item_inherited_locked"].map((id) =>
      ref(project, id),
    );

    const result = setItemsSchematicSymbolColor(project, refs, "#c0392b");

    expect(result.changed).toBe(1);
    expect(result.skippedLocked).toBe(2);
    expect(findItem(project, "item_a").fillColor).toBe("#c0392b");
    expect(findItem(project, "item_layer_locked").fillColor).toBeUndefined();
    expect(findItem(project, "item_inherited_locked").fillColor).toBeUndefined();
  });

  it("rejects an invalid colour without touching items", () => {
    const project = makeProject([symbolItem({ id: "item_a", symbolId: "schematic.sensor" })]);

    const result = setItemsSchematicSymbolColor(project, [ref(project, "item_a")], "not-a-color");

    expect(result.changed).toBe(0);
    expect(findItem(project, "item_a").fillColor).toBeUndefined();
  });
});
