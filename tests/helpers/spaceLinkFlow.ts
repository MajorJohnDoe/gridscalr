import { expect } from "vitest";
import { configureSpaceLinkFlowHost, disposeSpaceLinkFlow } from "../../src/features/spaceLinkFlow";
import {
  openTakeoffWorkspace,
  type TakeoffWorkspaceController,
} from "../../src/features/takeoffWorkspace";
import type { MarkupItem, Project, Space } from "../../src/model/types";
import { store } from "../../src/state/store";
import { area, key, makeWorkspaceProject, mountWorkspace, room } from "./takeoffWorkspace";

export interface FlowFixture {
  project: Project;
  kitchen: Space;
  hall: Space;
  slab: MarkupItem;
  second: MarkupItem;
}

export function flowSquare(x: number) {
  return [
    { x, y: 0 },
    { x: x + 100, y: 0 },
    { x: x + 100, y: 100 },
    { x, y: 100 },
  ];
}

export function flowFixture(id = "project_flow"): FlowFixture {
  const project = makeWorkspaceProject(id);
  project.spaces = [];
  project.layers.forEach((layer) => {
    layer.items = [];
  });
  const kitchen = room(project, "space_kitchen", "Kitchen");
  const hall = room(project, "space_hall", "Hall");
  const slab = area(project, "item_slab", { label: "Slab" });
  const second = area(project, "item_second", {
    label: "Second",
    points: flowSquare(150),
  });
  return { project, kitchen, hall, slab, second };
}

export interface FlowTestMount {
  controller: TakeoffWorkspaceController;
  host: HTMLElement;
}

let currentMount: FlowTestMount | null = null;

export function mountFlowSpaces(project: Project, focusId?: string): FlowTestMount {
  store.setProject(project, null);
  const workspace = mountWorkspace();
  currentMount = { controller: workspace.controller, host: workspace.host };
  expect(openTakeoffWorkspace({ view: "spaces", ...(focusId ? { focusId } : {}) })).toBe(true);
  return currentMount;
}

export function cleanupFlowTest(): void {
  disposeSpaceLinkFlow();
  configureSpaceLinkFlowHost({});
  currentMount?.controller.dispose();
  currentMount = null;
  store.setReadOnly(false);
  store.closeProject();
  document.body.classList.remove("space-link-flow-active");
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
}

export function flowPanel(): HTMLElement {
  const node = document.querySelector<HTMLElement>(".space-link-flow-panel");
  if (!node) throw new Error("flow panel is not open");
  return node;
}

export function flowPanelOrNull(): HTMLElement | null {
  return document.querySelector<HTMLElement>(".space-link-flow-panel");
}

export function flowCandidate(id: string): HTMLButtonElement | null {
  return flowPanel().querySelector<HTMLButtonElement>(`[data-space-link-candidate="${id}"]`);
}

export function clickFlowCandidate(id: string): void {
  const button = flowCandidate(id);
  if (!button) throw new Error(`missing flow candidate ${id}`);
  button.focus();
  button.click();
}

export function confirmFlow(): void {
  flowPanel().querySelector<HTMLButtonElement>(".space-link-flow-confirm")!.click();
}

export function cancelFlow(): void {
  flowPanel().querySelector<HTMLButtonElement>(".space-link-flow-cancel")!.click();
}

export function flowRowAction(
  spaceId: string,
  mode: "link" | "unlink",
  root: ParentNode = document,
): HTMLButtonElement {
  const selector = mode === "link" ? ".space-link-action" : ".space-unlink-action";
  return root.querySelector<HTMLButtonElement>(`[data-space-id="${spaceId}"] ${selector}`)!;
}

export function pressFlowKey(target: EventTarget, init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

export { key };
