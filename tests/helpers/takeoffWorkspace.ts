import {
  attachTakeoffWorkspace,
  type TakeoffWorkspaceController,
  type TakeoffWorkspaceHostActions,
} from "../../src/features/takeoffWorkspace";
import { addItem, createProject, defaultDocument, layersForKind } from "../../src/model/layers";
import type { MarkupItem, Project, ScheduleDefinition } from "../../src/model/types";
import { pageIdFor, withTestPageIds } from "./pages";

export const NOW = "2026-01-01T00:00:00.000Z";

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
