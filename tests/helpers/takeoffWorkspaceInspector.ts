import type { Project } from "../../src/model/types";
import { store } from "../../src/state/store";
import { closeActiveModal } from "../../src/ui/dialogs";
import { clearScheduleCache } from "../../src/features/schedules";
import { renderSchedulesInspector } from "../../src/features/takeoffWorkspace/ui/schedulesInspector";
import { calibrateAll, panel, readinessProject } from "./takeoffWorkspace";
import type { MountedWorkspace } from "./takeoffWorkspace";

export const MEASUREMENT_COLUMNS = [
  { id: "c1", field: "label", visible: true },
  { id: "c2", field: "value", visible: true },
  { id: "c3", field: "unit", visible: true },
  { id: "c4", field: "category", visible: true },
];

export const SPACE_COLUMNS = [
  { id: "c1", field: "name", visible: true },
  { id: "c2", field: "area", visible: true },
  { id: "c3", field: "number", visible: true },
];

export function measurementProject(id: string): Project {
  const project = readinessProject(id, 2);
  calibrateAll(project);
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

export function spaceProject(id: string): Project {
  const project = readinessProject(id, 2);
  project.pages.forEach((page) => {
    page.state.calibration = {
      id: `cal_${page.id}`,
      source: "manual",
      ratio: 1,
      pointsPerMeter: 100,
      createdAt: "2026-01-01T00:00:00.000Z",
    };
  });
  return project;
}

export function scheduleView(mounted: MountedWorkspace): HTMLElement {
  return panel(mounted.host, "schedules");
}

export function inspectorElement(mounted: MountedWorkspace): HTMLElement {
  return scheduleView(mounted).querySelector<HTMLElement>(
    '[data-tws-mount="schedules-inspector"]',
  )!;
}

export function inspectorQuery<T extends HTMLElement>(
  mounted: MountedWorkspace,
  selector: string,
): T | null {
  return inspectorElement(mounted).querySelector<T>(selector);
}

export function inspectorQueryAll<T extends HTMLElement>(
  mounted: MountedWorkspace,
  selector: string,
): T[] {
  return [...inspectorElement(mounted).querySelectorAll<T>(selector)];
}

export function scheduleRow(mounted: MountedWorkspace, rowId: string): HTMLElement | null {
  return scheduleView(mounted).querySelector<HTMLElement>(`.schedules-row[data-row-id="${rowId}"]`);
}

export function kvMap(mounted: MountedWorkspace): Map<string, string> {
  const map = new Map<string, string>();
  const dl = inspectorQuery(mounted, ".kv");
  if (!dl) return map;
  const children = [...dl.children];
  for (let index = 0; index + 1 < children.length; index += 2) {
    map.set(children[index].textContent ?? "", children[index + 1].textContent ?? "");
  }
  return map;
}

export function setInput(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

export function directInspector(
  state: Parameters<typeof renderSchedulesInspector>[1],
): HTMLElement {
  const host = document.createElement("aside");
  host.className = "tws-inspector tws-sched-inspector";
  document.body.append(host);
  renderSchedulesInspector(host, state);
  return host;
}

export function cleanupInspectorTest(mounted: MountedWorkspace | null): void {
  closeActiveModal();
  mounted?.controller.dispose();
  store.setReadOnly(false);
  store.closeProject();
  document.querySelectorAll(".dialog-layer, .popover").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  clearScheduleCache();
}
