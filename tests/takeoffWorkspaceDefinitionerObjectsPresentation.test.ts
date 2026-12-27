// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { closeAllDialogs } from "../src/features/dialogHost";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { t } from "../src/i18n";
import type { Project } from "../src/model/types";
import { store } from "../src/state/store";
import {
  makeWorkspaceProject,
  mountWorkspace,
  tws,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

let mounted: MountedWorkspace | null = null;
afterEach(() => {
  closeAllDialogs();
  mounted?.controller.dispose();
  mounted = null;
  store.setReadOnly(false);
  store.closeProject();
  document.querySelectorAll(".dialog-layer, .popover").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
});

function mountObjects(project: Project): HTMLElement {
  store.setProject(project, null);
  mounted = mountWorkspace();
  openTakeoffWorkspace({ view: "definitions", section: "objects" });
  const objects = tws(mounted.host).querySelector<HTMLElement>(".takeoff-objects");
  if (!objects) throw new Error("Objects section did not mount");
  return objects;
}

describe("takeoff workspace Definitioner Objekt presentation", () => {
  it("renders grouped subheads with live row counts and the shared V5 table classes", () => {
    const project = makeWorkspaceProject();
    const objects = mountObjects(project);
    expect(
      [...objects.querySelectorAll(".takeoff-object-group-label")].map((node) => node.textContent),
    ).toEqual([
      t("takeoffSettings.objects.groupMeasured"),
      t("takeoffSettings.objects.groupCounted"),
    ]);
    expect(
      [...objects.querySelectorAll(".takeoff-object-group-cell .dlg-count")].map(
        (node) => node.textContent,
      ),
    ).toEqual([String(project.categories.length), String(project.countTypes.length)]);
    expect(objects.querySelector(".takeoff-object-table.d-table")).toBeTruthy();
    expect(objects.querySelector(".takeoff-object-table-wrap.d-table-wrap")).toBeTruthy();
    expect(objects.querySelector(".takeoff-object-table tbody .status-chip")).toBeNull();
    expect(objects.querySelector(".takeoff-object-counted .status-chip")).toBeNull();
  });

  it("renders applies-to as plain text, built-in counted metadata and the live delete note", () => {
    const project = makeWorkspaceProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    project.fieldDefinitions[0]!.appliesTo = { categoryIds: [wall.id] };
    const objects = mountObjects(project);
    const wallRow = objects.querySelector<HTMLElement>(`tr[data-object-id="${wall.id}"]`)!;
    const applies = wallRow.querySelector(".takeoff-object-name .takeoff-object-applies")!;
    expect(applies.textContent).toBe("Fire class");
    expect(applies.querySelector(".status-chip")).toBeNull();
    expect(wallRow.querySelector(".takeoff-object-type")?.textContent).toBe(
      t("takeoffSettings.objects.categoryKind"),
    );

    const doorRow = objects.querySelector<HTMLElement>('tr[data-object-id="door"]')!;
    expect(doorRow.querySelector(".takeoff-object-type")?.textContent).toBe(
      t("takeoffSettings.objects.countTypeKind"),
    );
    expect(
      [...doorRow.querySelectorAll(".takeoff-object-name .takeoff-object-meta")].map(
        (node) => node.textContent,
      ),
    ).toEqual([t("countTypeUi.builtIn"), t("takeoffSettings.objects.appliesAll")]);

    const note = objects.querySelector(".takeoff-object-note")?.textContent ?? "";
    expect(note).toContain(
      "Category deletes update the default category and saved markup views; both delete kinds update schedule filters.",
    );
    expect(note).not.toContain("counts to Other; quantities are kept");
  });
});
