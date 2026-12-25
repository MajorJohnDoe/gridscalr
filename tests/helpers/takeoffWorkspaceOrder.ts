import { addItem, addLayer, layersForKind } from "../../src/model/layers";
import type { MarkupItem, PageId, Project } from "../../src/model/types";
import { pageIdFor } from "./pages";
import { makeWorkspaceProject } from "./takeoffWorkspace";

const NOW = "2026-01-01T00:00:00.000Z";

export function lengthItem(
  overrides: Partial<MarkupItem> & { id: string; pageId: PageId; categoryId: string },
): MarkupItem {
  return {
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
    ...overrides,
  };
}

export function areaItem(
  overrides: Partial<MarkupItem> & { id: string; pageId: PageId; categoryId: string },
): MarkupItem {
  return {
    kind: "area",
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ],
    color: "#4cc9f0",
    strokeWidth: 2,
    scale: { pointsPerMeter: 100, sourceUnit: "m" },
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

/** Two pages, two measurement layers, hidden/excluded/uncalibrated notices and rooms. */
export function makeOrderProject(id = "project_order"): Project {
  const project = makeWorkspaceProject(id);
  const first = layersForKind(project, "measure")[0];
  const second = addLayer(project, "measure", pageIdFor(1));
  const wall = project.categories.find((entry) => entry.name === "Wall")!;
  const floor = project.categories.find((entry) => entry.name === "Floor")!;
  first.items[0].room = "Kitchen"; // item_wall: 1 m on page 1
  addItem(
    project,
    first.id,
    areaItem({
      id: "item_floor_office",
      pageId: pageIdFor(1),
      categoryId: floor.id,
      room: "Office",
    }),
  );
  addItem(
    project,
    first.id,
    lengthItem({
      id: "item_hidden_wall",
      pageId: pageIdFor(1),
      categoryId: wall.id,
      room: "Kitchen",
      points: [
        { x: 0, y: 0 },
        { x: 50, y: 0 },
      ],
      visible: false,
    }),
  );
  addItem(
    project,
    first.id,
    lengthItem({
      id: "item_excluded_wall",
      pageId: pageIdFor(1),
      categoryId: wall.id,
      room: "Kitchen",
      points: [
        { x: 0, y: 0 },
        { x: 70, y: 0 },
      ],
      excludedFromTakeoff: true,
    }),
  );
  addItem(
    project,
    first.id,
    lengthItem({
      id: "item_uncalibrated",
      pageId: pageIdFor(1),
      categoryId: floor.id,
      room: "Attic",
      scale: null,
    }),
  );
  addItem(
    project,
    second.id,
    lengthItem({
      id: "item_wall_page_2",
      pageId: pageIdFor(2),
      categoryId: wall.id,
      room: "Kitchen",
      points: [
        { x: 0, y: 0 },
        { x: 200, y: 0 },
      ],
    }),
  );
  return project;
}
