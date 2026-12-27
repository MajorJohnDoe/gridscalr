import { describe, expect, it } from "vitest";
import { cardObjectFocusId, wasteEntriesForRows } from "../src/features/takeoffDialog";
import { addItem, createProject, defaultDocument, layersForKind } from "../src/model/layers";
import type { MarkupItem, Project } from "../src/model/types";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const NOW = "2026-01-01T00:00:00.000Z";

function makeProject(): Project {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
  project.settings.lengthUnit = "m";
  project.settings.areaUnit = "m2";
  project.fieldDefinitions.push({
    id: "field_fire",
    key: "fireClass",
    label: "Fire class",
    type: "text",
    scope: "measurement",
    order: 0,
  });
  return project;
}

function lengthItem(project: Project, overrides: Partial<MarkupItem> = {}): MarkupItem {
  const wall = project.categories.find((entry) => entry.name === "Wall")!;
  return {
    id: "item_wall",
    pageId: pageIdFor(1),
    kind: "length",
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ],
    color: "#e30613",
    strokeWidth: 2,
    scale: { pointsPerMeter: 100, sourceUnit: "m" },
    createdAt: NOW,
    updatedAt: NOW,
    categoryId: wall.id,
    ...overrides,
  };
}

function seededProject(): Project {
  const project = makeProject();
  const layer = layersForKind(project, "measure")[0];
  addItem(project, layer.id, lengthItem(project));
  return project;
}

describe("takeoff dialog model", () => {
  it("focuses the feeding object, falling back to the first of its kind", () => {
    const project = makeProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    expect(cardObjectFocusId(project, "wallLength")).toBe(project.categories[0].id);
    wall.summaryRole = "wall";
    expect(cardObjectFocusId(project, "wallLength")).toBe(wall.id);
    expect(cardObjectFocusId(project, "doors")).toBe("door");
    expect(cardObjectFocusId(project, "rooms")).toBeUndefined();
  });

  it("deduplicates order rows to one waste entry per category", () => {
    const project = seededProject();
    const entries = wasteEntriesForRows([
      {
        categoryId: "cat_wall",
        categoryName: "Wall",
        room: "",
        type: "length",
        unit: "m",
        gross: 1,
        deduction: 0,
        net: 1,
        wastePercent: 5,
        wasteQuantity: 0,
        roundingStep: 0,
        orderQuantity: 1,
        items: 1,
        clamped: false,
      },
      {
        categoryId: "cat_wall",
        categoryName: "Wall",
        room: "Kitchen",
        type: "area",
        unit: "m2",
        gross: 1,
        deduction: 0,
        net: 1,
        wastePercent: 5,
        wasteQuantity: 0,
        roundingStep: 0,
        orderQuantity: 1,
        items: 1,
        clamped: false,
      },
    ]);
    expect(entries).toEqual([
      { categoryId: "cat_wall", categoryName: "Wall", wastePercent: 5, roundingStep: 0 },
    ]);
    expect(project.pages.length).toBeGreaterThan(0);
  });
});
