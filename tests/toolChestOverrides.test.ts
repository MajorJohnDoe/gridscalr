// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  armTool,
  armedOverrideKeys,
  createSetForHome,
  disarmTool,
  getToolChestState,
  insertToolForHome,
  placeToolChestCopy,
  setToolChestSearch,
  resetLocalLibraryForTests,
} from "../src/features/toolChest";
import { createProject, defaultDocument } from "../src/model/layers";
import type { Project, ToolChestTool, ToolItemTemplate } from "../src/model/types";
import { store } from "../src/state/store";
import { withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

function createdSet(name: string) {
  const set = createSetForHome("local", { name });
  if (!set) throw new Error("set creation failed");
  return set;
}

function copyTool(
  id: string,
  template: ToolItemTemplate,
  payload: ToolChestTool["payload"] = {},
): ToolChestTool {
  return {
    id,
    name: id,
    type: "shape",
    mode: "copy",
    payload: { ...payload, itemTemplate: template },
    tags: [],
    favorite: false,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

const polylineTemplate: ToolItemTemplate = {
  kind: "polyline",
  points: [
    { x: 0, y: 0 },
    { x: 80, y: 0 },
  ],
  color: "#7a3b12",
  strokeWidth: 1.2,
  lineTypeId: "control",
  lineStyle: "dashed",
};

beforeEach(() => {
  localStorage.clear();
  resetLocalLibraryForTests();
  store.closeProject();
  getToolChestState().sources = { project: true, local: true };
  getToolChestState().selection = { kind: "favourites" };
  getToolChestState().recent = [];
  setToolChestSearch("");
  disarmTool();
  store.setProject(makeProject(), null);
  store.setLineType("supply");
});

afterEach(() => {
  disarmTool();
  localStorage.clear();
  resetLocalLibraryForTests();
  store.closeProject();
});

describe("temporary override application on copy placement", () => {
  it("does not clobber a copy tool's lineTypeId or template style on lineStyle-only overrides", async () => {
    const set = createdSet("Pipes");
    insertToolForHome(
      "local",
      set.id,
      copyTool("pipe", polylineTemplate, {
        color: "#7a3b12",
        strokeWidth: 1.2,
        lineTypeId: "control",
        lineStyle: "dashed",
      }),
    );
    expect(await armTool("local", set.id, "pipe")).toBe(true);
    expect(store.ui.lineTypeId).toBe("supply");
    store.setLineStyle({ widthPt: 3 });
    expect(armedOverrideKeys(getToolChestState().armed)).toContain("lineType");
    expect(placeToolChestCopy({ x: 10, y: 20 })).toBe(true);
    const placed = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
    expect(placed.lineTypeId).toBe("control");
    expect(placed.lineStyle).toBe("dashed");
    expect(placed.color).toBe("#7a3b12");
    expect(placed.strokeWidth).toBe(3);
    expect(store.ui.lineStyle.widthPt).toBe(2);

    store.setLineStyle({ color: "#00ff88" });
    expect(placeToolChestCopy({ x: 30, y: 40 })).toBe(true);
    const recoloured = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
    expect(recoloured.lineTypeId).toBe("control");
    expect(recoloured.lineStyle).toBe("dashed");
    expect(recoloured.color).toBe("#00ff88");
    expect(recoloured.strokeWidth).toBe(1.2);
  });

  it("updates fillColor with the colour override on filled rects, ellipses, stamps and deltas", async () => {
    const kinds = ["rect", "ellipse", "stamp", "delta"] as const;
    for (const kind of kinds) {
      store.setStyle({
        shapeFill: "filled",
        fillOpacity: 0.3,
        color: "#e30613",
        strokeWidth: 2,
        fontSize: 12,
      });
      const set = createdSet(`Set ${kind}`);
      const points =
        kind === "rect" || kind === "ellipse"
          ? [
              { x: 0, y: 0 },
              { x: 50, y: 30 },
            ]
          : [{ x: 0, y: 0 }];
      const template: ToolItemTemplate = {
        kind,
        points,
        color: "#e30613",
        fillColor: "#e30613",
        opacity: 0.3,
        strokeWidth: 2,
        ...(kind === "stamp" ? { text: "S" } : {}),
        ...(kind === "delta" ? { text: "A" } : {}),
      };
      insertToolForHome(
        "local",
        set.id,
        copyTool(`tool_${kind}`, template, { color: "#e30613", strokeWidth: 2 }),
      );
      expect(await armTool("local", set.id, `tool_${kind}`)).toBe(true);
      store.setStyle({ color: "#112233" });
      expect(armedOverrideKeys(getToolChestState().armed)).toContain("style");
      expect(placeToolChestCopy({ x: 15, y: 25 })).toBe(true);
      const placed = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
      expect(placed.kind).toBe(kind);
      expect(placed.color).toBe("#112233");
      expect(placed.fillColor).toBe("#112233");
      expect(placed.opacity).toBe(0.3);
      disarmTool();
    }
  });

  it("preserves a template fill when only a non-colour style key is overridden", async () => {
    store.setStyle({ shapeFill: "filled", fillOpacity: 0.3, color: "#e30613" });
    const set = createdSet("Boxes");
    insertToolForHome(
      "local",
      set.id,
      copyTool(
        "box",
        {
          kind: "rect",
          points: [
            { x: 0, y: 0 },
            { x: 40, y: 30 },
          ],
          color: "#e30613",
          fillColor: "#445566",
          opacity: 0.3,
          strokeWidth: 2,
        },
        { color: "#e30613", strokeWidth: 2 },
      ),
    );
    expect(await armTool("local", set.id, "box")).toBe(true);
    store.setStyle({ strokeWidth: 4 });
    expect(placeToolChestCopy({ x: 10, y: 20 })).toBe(true);
    const placed = store.project!.layers.flatMap((layer) => layer.items).at(-1)!;
    expect(placed.fillColor).toBe("#445566");
    expect(placed.opacity).toBe(0.3);
    expect(placed.strokeWidth).toBe(4);
  });
});
