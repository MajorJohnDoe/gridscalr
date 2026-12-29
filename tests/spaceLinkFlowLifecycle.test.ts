// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { isSpaceLinkFlowActive } from "../src/features/spaceLinkFlow";
import { t } from "../src/i18n";
import { removeItem } from "../src/model/layers";
import { store } from "../src/state/store";
import { pageIdFor } from "./helpers/pages";
import {
  cancelFlow,
  cleanupFlowTest,
  clickFlowCandidate,
  confirmFlow,
  flowCandidate,
  flowFixture,
  flowPanel,
  flowRowAction,
  mountFlowSpaces,
} from "./helpers/spaceLinkFlow";
import { area, makeWorkspaceProject, toasts } from "./helpers/takeoffWorkspace";

afterEach(() => {
  cleanupFlowTest();
});

describe("space link/unlink flow lifecycle", () => {
  it("revalidates selected stable IDs on confirm, skips stale measurements and unlinks from the row minus", () => {
    const { project, kitchen, slab, second } = flowFixture();
    mountFlowSpaces(project);
    flowRowAction(kitchen.id, "link").click();
    clickFlowCandidate(slab.id);
    clickFlowCandidate(second.id);
    store.mutate((current) => {
      const layer = current.layers.find((entry) => entry.kind === "measure")!;
      removeItem(current, layer.id, second.id);
    }, "change");
    const revisionAfterRemove = store.revision;
    expect(flowPanel().querySelector(".space-link-flow-skip-hint")?.textContent).toBe(
      t("spaceLinkFlow.skippedHint", { count: 1 }),
    );
    const selectedText =
      flowPanel().querySelector(".space-link-flow-selected-list")?.textContent ?? "";
    expect(selectedText).toContain(t("spaces.problem.measurementNotFound"));
    confirmFlow();
    expect(store.revision).toBe(revisionAfterRemove + 1);
    expect(
      store.project!.layers.flatMap((l) => l.items).find((entry) => entry.id === slab.id)?.spaceId,
    ).toBe(kitchen.id);
    expect(toasts().map((node) => node.textContent)).toContain(
      t("spaceLinkFlow.skipped", { count: 1 }),
    );

    const unlinkStart = store.revision;
    flowRowAction(kitchen.id, "unlink").click();
    expect(flowPanel().dataset.mode).toBe("unlink");
    expect(flowPanel().querySelector("#space-link-flow-title")?.textContent).toBe(
      t("spaceLinkFlow.titleUnlink", { name: "Kitchen" }),
    );
    expect(flowCandidate(second.id)).toBeNull();
    clickFlowCandidate(slab.id);
    confirmFlow();
    expect(store.revision).toBe(unlinkStart + 1);
    expect(
      store.project!.layers.flatMap((l) => l.items).find((entry) => entry.id === slab.id)?.spaceId,
    ).toBeUndefined();
    expect(toasts().map((node) => node.textContent)).toContain(
      t("spaceLinkFlow.doneUnlink", { count: 1, name: "Kitchen" }),
    );
    store.undo();
    expect(
      store.project!.layers.flatMap((l) => l.items).find((entry) => entry.id === slab.id)?.spaceId,
    ).toBe(kitchen.id);
  });

  it("keeps the flow in sync across page changes, undo/redo, space deletion and project replacement", () => {
    const { project, kitchen, slab, hall } = flowFixture();
    const pageTwo = area(project, "item_page2", {
      label: "Page two",
      pageId: pageIdFor(2),
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
        { x: 0, y: 100 },
      ],
    });
    const { host } = mountFlowSpaces(project);
    flowRowAction(kitchen.id, "link").click();
    clickFlowCandidate(slab.id);
    store.setPage(2);
    expect(
      flowPanel().querySelector(".space-link-flow-candidates .space-link-flow-section-title")
        ?.textContent,
    ).toBe(t("spaceLinkFlow.candidatesTitle", { page: 2 }));
    expect(flowCandidate(slab.id)).toBeNull();
    expect(flowPanel().querySelector(".space-link-flow-selected-list")?.textContent).toContain(
      "Slab",
    );
    clickFlowCandidate(pageTwo.id);
    store.setPage(1);
    expect(flowCandidate(pageTwo.id)).toBeNull();
    expect(flowPanel().querySelectorAll(".space-link-flow-selected-row")).toHaveLength(2);

    store.mutate((current) => {
      for (const item of current.layers.flatMap((layer) => layer.items)) {
        if (item.id === slab.id || item.id === pageTwo.id) item.locked = true;
      }
    }, "change");
    expect(flowPanel().querySelector(".space-link-flow-confirm")!.hasAttribute("disabled")).toBe(
      true,
    );
    expect(flowPanel().querySelector("#space-link-flow-confirm-reason")?.textContent).toBe(
      t("spaceLinkFlow.reason.ineligibleSelection"),
    );
    store.undo();
    expect(flowPanel().querySelector(".space-link-flow-confirm")!.hasAttribute("disabled")).toBe(
      false,
    );

    store.mutate((current) => {
      current.spaces = current.spaces.filter((space) => space.id !== kitchen.id);
    }, "change");
    expect(flowPanel().querySelector("#space-link-flow-title")?.textContent).toBe(
      t("spaceLinkFlow.titleSpaceMissing"),
    );
    expect(flowPanel().querySelector(".space-link-flow-confirm")!.hasAttribute("disabled")).toBe(
      true,
    );
    expect(flowPanel().querySelector("#space-link-flow-confirm-reason")?.textContent).toBe(
      t("spaceLinkFlow.reason.spaceMissing"),
    );
    cancelFlow();
    expect(host.hidden).toBe(false);
    expect(document.querySelector(".space-link-flow-panel")).toBeNull();
    expect(store.project!.spaces.some((space) => space.id === hall.id)).toBe(true);
    expect(store.project!.spaces.some((space) => space.id === kitchen.id)).toBe(false);

    flowRowAction(hall.id, "link").click();
    expect(flowPanel()).toBeTruthy();
    store.setProject(makeWorkspaceProject("project_flow_replaced"), null);
    expect(document.querySelector(".space-link-flow-panel")).toBeNull();
    expect(isSpaceLinkFlowActive()).toBe(false);
    expect(host.hidden).toBe(true);
    expect(document.body.classList.contains("space-link-flow-active")).toBe(false);
  });
});
