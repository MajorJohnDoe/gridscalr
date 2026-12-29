import {
  attachTakeoffWorkspace,
  type TakeoffWorkspaceController,
  type TakeoffWorkspaceHostActions,
} from "../../src/features/takeoffWorkspace";
import { configureSpaceLinkFlowHost } from "../../src/features/spaceLinkFlow";
import { addItem, createProject, defaultDocument, layersForKind } from "../../src/model/layers";
import type { MarkupItem, Project, ScheduleDefinition, Space } from "../../src/model/types";
import { store } from "../../src/state/store";
import { pageIdFor, withTestPageIds } from "./pages";

export const NOW = "2026-01-01T00:00:00.000Z";
const SCALE = { pointsPerMeter: 100, sourceUnit: "m" as const };

export function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

function schedule(project: Project): void {
  const entry: ScheduleDefinition = {
    id: "sched_hub",
    name: "Wall table",
    source: "measurements",
    rowMode: "items",
    columns: [
      { id: "c1", field: "label", visible: true },
      { id: "c2", field: "value", visible: true, format: "unit" },
    ],
    filters: {},
    createdAt: NOW,
    updatedAt: NOW,
  };
  project.schedules.push(entry);
}

function lengthItem(project: Project): MarkupItem {
  const wall = project.categories.find((entry) => entry.name === "Wall") ?? project.categories[0];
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
  };
}

export function makeWorkspaceProject(id = "project_a"): Project {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 2)));
  project.id = id;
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
  project.fieldSets.push({
    id: "fset_fire",
    name: "Fire data",
    scope: "measurement",
    fieldIds: ["field_fire"],
  });
  project.spaces.push({
    id: "space_room",
    kind: "room",
    name: "Room 101",
    areaMode: "measured",
    createdAt: NOW,
    updatedAt: NOW,
  });
  schedule(project);
  const layer = layersForKind(project, "measure")[0];
  addItem(project, layer.id, lengthItem(project));
  return project;
}

export interface MountedWorkspace {
  host: HTMLElement;
  toggles: boolean[];
  controller: TakeoffWorkspaceController;
}

export function mountWorkspace(hostActions: TakeoffWorkspaceHostActions = {}): MountedWorkspace {
  const host = document.createElement("div");
  document.body.append(host);
  const toggles: boolean[] = [];
  const controller = attachTakeoffWorkspace({
    host,
    onOpenChange: (open) => {
      toggles.push(open);
      host.classList.toggle("is-open", open);
    },
    ...hostActions,
  });
  configureSpaceLinkFlowHost({
    suspendWorkspace: () => controller.close(),
    restoreWorkspace: (outcome) => {
      if (!outcome.cancelled) {
        controller.open({ view: "spaces", focusId: outcome.spaceId, pulse: true });
        return;
      }
      if (!controller.open()) return;
      const findRow = () =>
        [...host.querySelectorAll<HTMLElement>("[data-space-id]")].find(
          (node) => node.dataset.spaceId === outcome.spaceId,
        );
      let row = findRow();
      if (row && row.getAttribute("aria-selected") !== "true") {
        if (!controller.open({ view: "spaces", focusId: outcome.spaceId })) return;
        row = findRow();
      }
      const action = row?.querySelector<HTMLButtonElement>(
        outcome.mode === "link" ? ".space-link-action" : ".space-unlink-action",
      );
      const target =
        (action && !action.disabled ? action : null) ??
        row?.querySelector<HTMLButtonElement>(".space-edit-btn") ??
        row ??
        host.querySelector<HTMLElement>("[data-tws-view-heading='spaces']");
      target?.focus({ preventScroll: true });
    },
  });
  return { host, toggles, controller };
}

export function tws(host: HTMLElement): HTMLElement {
  const node = host.querySelector<HTMLElement>(".tws");
  if (!node) throw new Error("workspace shell did not mount");
  return node;
}

export function tab(host: HTMLElement, view: string): HTMLButtonElement {
  const node = host.querySelector<HTMLButtonElement>(`[data-tws-tab="${view}"]`);
  if (!node) throw new Error(`missing tab ${view}`);
  return node;
}

export function panel(host: HTMLElement, view: string): HTMLElement {
  const node = host.querySelector<HTMLElement>(`[data-tws-view="${view}"]`);
  if (!node) throw new Error(`missing panel ${view}`);
  return node;
}

export function sectionButton(host: HTMLElement, section: string): HTMLButtonElement {
  const node = host.querySelector<HTMLButtonElement>(`[data-defs-section="${section}"]`);
  if (!node) throw new Error(`missing definitions section ${section}`);
  return node;
}

export function key(target: HTMLElement, keyName: string): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key: keyName,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event;
}

export function readinessProject(id = "project_readiness", pages = 2): Project {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", pages)));
  project.id = id;
  project.settings.lengthUnit = "m";
  project.settings.areaUnit = "m2";
  project.spaces = [];
  project.schedules = [];
  return project;
}
export function room(
  project: Project,
  id: string,
  name: string,
  extra: Partial<Space> = {},
): Space {
  const space: Space = {
    id,
    kind: "room",
    name,
    areaMode: "measured",
    createdAt: NOW,
    updatedAt: NOW,
    ...extra,
  };
  project.spaces.push(space);
  return space;
}
export function calibrate(project: Project, pageIndex: number): void {
  project.pages[pageIndex].state.calibration = {
    id: `cal_${pageIndex}`,
    source: "manual",
    ratio: 1,
    pointsPerMeter: 100,
    createdAt: NOW,
  };
}
export function calibrateAll(project: Project): void {
  project.pages.forEach((_, index) => calibrate(project, index));
}
export function measureLayerId(project: Project): string {
  return layersForKind(project, "measure")[0].id;
}
export function area(
  project: Project,
  id: string,
  overrides: Partial<MarkupItem> = {},
  layerId = measureLayerId(project),
): MarkupItem {
  const item: MarkupItem = {
    id,
    pageId: pageIdFor(1),
    kind: "area",
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ],
    color: "#4cc9f0",
    strokeWidth: 2,
    scale: { ...SCALE },
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
  addItem(project, layerId, item);
  return item;
}
export function length(
  project: Project,
  id: string,
  overrides: Partial<MarkupItem> = {},
): MarkupItem {
  const item: MarkupItem = {
    id,
    pageId: pageIdFor(1),
    kind: "length",
    points: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ],
    color: "#e30613",
    strokeWidth: 2,
    scale: { ...SCALE },
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
  addItem(project, measureLayerId(project), item);
  return item;
}
export function addScheduleEntry(
  project: Project,
  id: string,
  name: string,
  source: ScheduleDefinition["source"] = "measurements",
  extra: Partial<ScheduleDefinition> = {},
): ScheduleDefinition {
  const entry: ScheduleDefinition = {
    id,
    name,
    source,
    rowMode: "items",
    columns:
      source === "spaces"
        ? [{ id: `${id}_c1`, field: "name", visible: true }]
        : [
            { id: `${id}_c1`, field: "label", visible: true },
            { id: `${id}_c2`, field: "value", visible: true },
          ],
    filters: {},
    createdAt: NOW,
    updatedAt: NOW,
    ...extra,
  };
  project.schedules.push(entry);
  return entry;
}
export function snapshot() {
  return {
    revision: store.revision,
    dirty: store.dirty,
    json: JSON.stringify(store.project),
    canUndo: store.canUndo,
  };
}
export function pill(host: HTMLElement, readiness: string): HTMLButtonElement {
  const node = host.querySelector<HTMLButtonElement>(`.tws [data-readiness="${readiness}"]`);
  if (!node) throw new Error(`missing readiness pill ${readiness}`);
  return node;
}
export function toasts(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(".toast")];
}
export function lastToast(): HTMLElement {
  const list = toasts();
  return list[list.length - 1];
}
