// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installToolChestDrop, removeToolChestDrop } from "../src/canvas/pointer/dropToolChest";
import type { PointerHost } from "../src/canvas/pointer/PointerHost";
import {
  armTool,
  createSetForHome,
  disarmTool,
  dropToolChestTool,
  getArmedTool,
  getToolChestState,
  insertToolForHome,
  openToolChestPanel,
  placeToolChestCopy,
  toggleToolChestPanel,
  toolChestGhost,
} from "../src/features/toolChest";
import { isSpaceLinkFlowActive } from "../src/features/spaceLinkFlow";
import { t } from "../src/i18n";
import type { ToolChestTool } from "../src/model/types";
import { store } from "../src/state/store";
import {
  cancelFlow,
  cleanupFlowTest,
  clickFlowCandidate,
  confirmFlow,
  flowFixture,
  flowPanel,
  flowRowAction,
  mountFlowSpaces,
} from "./helpers/spaceLinkFlow";

const NOW = "2026-01-01T00:00:00.000Z";

function boxTool(): ToolChestTool {
  return {
    id: "tool_box",
    name: "Box",
    type: "shape",
    mode: "copy",
    payload: {
      color: "#e30613",
      strokeWidth: 2,
      itemTemplate: {
        kind: "rect",
        points: [
          { x: 0, y: 0 },
          { x: 50, y: 30 },
        ],
        color: "#e30613",
        strokeWidth: 2,
      },
    },
    tags: [],
    favorite: false,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function chestDom() {
  const rail = document.createElement("aside");
  rail.className = "tool-rail";
  const button = document.createElement("button");
  button.className = "tool-btn toolchest-rail-btn";
  button.type = "button";
  button.dataset.toolchestBtn = "";
  rail.append(button);
  const panel = document.createElement("div");
  panel.className = "toolchest-panel";
  const tile = document.createElement("button");
  tile.className = "toolchest-tile";
  tile.type = "button";
  tile.dataset.toolId = "tool_box";
  const input = document.createElement("input");
  input.className = "toolchest-search-input";
  panel.append(tile, input);
  document.body.append(rail, panel);
  return { button, panel, tile, input };
}

function setupToolChest(project: ReturnType<typeof flowFixture>["project"]) {
  mountFlowSpaces(project);
  const set = createSetForHome("project", { name: "Flow tools" })!;
  insertToolForHome("project", set.id, boxTool());
  getToolChestState().sources = { project: true, local: false };
  getToolChestState().selection = { kind: "favourites" };
  return set;
}

function stateSnapshot() {
  return {
    revision: store.revision,
    canUndo: store.canUndo,
    json: JSON.stringify(store.project),
    selection: JSON.stringify(store.ui.selection),
    items: store.project!.layers.flatMap((layer) => layer.items).length,
  };
}

beforeEach(() => {
  localStorage.clear();
  disarmTool();
  store.closeProject();
  getToolChestState().sources = { project: true, local: true };
  getToolChestState().selection = { kind: "favourites" };
  getToolChestState().recent = [];
  document.body.replaceChildren();
});

afterEach(() => {
  disarmTool();
  cleanupFlowTest();
  localStorage.clear();
});

describe("Tool Chest lock during the space link/unlink flow", () => {
  it("locks the button and panel, rejects arming/entry/drop with a notice and works after cancel or confirm", async () => {
    const { project, kitchen, slab } = flowFixture("project_flow_toolchest");
    const set = setupToolChest(project);
    const { button, panel, tile, input } = chestDom();
    expect(await armTool("project", set.id, "tool_box")).toBe(true);
    expect(getArmedTool()).not.toBeNull();
    const staleArmed = getArmedTool()!;
    const before = stateSnapshot();
    const leftTabBefore = store.ui.leftTab;

    flowRowAction(kitchen.id, "link").click();
    expect(isSpaceLinkFlowActive()).toBe(true);
    expect(getArmedTool()).toBeNull();
    expect(store.ui.activeTool).toBe("select");
    expect(stateSnapshot()).toEqual(before);
    getToolChestState().armed = staleArmed;
    expect(toolChestGhost({ x: 0, y: 0 })).toBeNull();
    expect(placeToolChestCopy({ x: 0, y: 0 })).toBe(false);
    expect(flowPanel().querySelector(".space-link-flow-live")?.textContent).toBe(
      t("spaceLinkFlow.notice.toolChestLocked"),
    );
    expect(stateSnapshot()).toEqual(before);
    getToolChestState().armed = null;
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(panel.getAttribute("aria-disabled")).toBe("true");

    const buttonClick = vi.fn();
    const tileClick = vi.fn();
    button.addEventListener("click", buttonClick);
    tile.addEventListener("click", tileClick);
    const down = new PointerEvent("pointerdown", { bubbles: true, cancelable: true });
    tile.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    expect(buttonClick).not.toHaveBeenCalled();
    expect(tileClick).not.toHaveBeenCalled();
    expect(flowPanel().querySelector(".space-link-flow-live")?.textContent).toBe(
      t("spaceLinkFlow.notice.toolChestLocked"),
    );
    button.click();
    tile.click();
    expect(buttonClick).not.toHaveBeenCalled();
    expect(tileClick).not.toHaveBeenCalled();
    input.focus();
    input.dispatchEvent(new FocusEvent("focusin", { bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(flowPanel());
    expect(flowPanel().querySelector(".space-link-flow-live")?.textContent).toBe(
      t("spaceLinkFlow.notice.toolChestLocked"),
    );

    toggleToolChestPanel();
    openToolChestPanel();
    expect(store.ui.leftTab).toBe(leftTabBefore);
    expect(await armTool("project", set.id, "tool_box")).toBe(false);
    expect(getArmedTool()).toBeNull();
    expect(toolChestGhost({ x: 0, y: 0 })).toBeNull();
    expect(
      await dropToolChestTool(
        { source: "project", setId: set.id, toolId: "tool_box" },
        { x: 10, y: 20 },
      ),
    ).toBe(false);
    expect(flowPanel().querySelector(".space-link-flow-live")?.textContent).toBe(
      t("spaceLinkFlow.notice.toolChestLocked"),
    );
    expect(stateSnapshot()).toEqual(before);

    cancelFlow();
    expect(isSpaceLinkFlowActive()).toBe(false);
    expect(button.hasAttribute("aria-disabled")).toBe(false);
    expect(panel.hasAttribute("aria-disabled")).toBe(false);
    button.click();
    expect(buttonClick).toHaveBeenCalledTimes(1);
    tile.click();
    expect(tileClick).toHaveBeenCalledTimes(1);
    expect(await armTool("project", set.id, "tool_box")).toBe(true);
    expect(toolChestGhost({ x: 0, y: 0 })).not.toBeNull();
    expect(toolChestGhost({ x: 0, y: 0 })?.kind).toBe("toolChest");
    disarmTool();

    flowRowAction(kitchen.id, "link").click();
    clickFlowCandidate(slab.id);
    confirmFlow();
    expect(isSpaceLinkFlowActive()).toBe(false);
    expect(getArmedTool()).toBeNull();
    expect(await armTool("project", set.id, "tool_box")).toBe(true);
    expect(placeToolChestCopy({ x: 20, y: 20 })).toBe(true);
    expect(getArmedTool()).not.toBeNull();
  });

  it("rejects a Tool Chest tile drag/drop on the canvas while active and accepts it after cancel", async () => {
    const { project, kitchen } = flowFixture("project_flow_toolchest_drop");
    setupToolChest(project);
    flowRowAction(kitchen.id, "link").click();
    const element = document.createElement("canvas");
    const drop = vi.fn(() => true);
    const host = {
      isViewOnly: () => false,
      snapPoint: (point: { x: number; y: number }) => point,
      toPage: (point: { x: number; y: number }) => point,
      drawInteraction: vi.fn(),
      dropToolChest: drop,
    } as unknown as PointerHost;
    installToolChestDrop(element, host);
    const over = new Event("dragover", { bubbles: true, cancelable: true }) as DragEvent;
    const transfer = {
      types: ["application/x-gridscalr-tool"],
      getData: () => JSON.stringify({ source: "project", setId: "set_x", toolId: "tool_box" }),
      dropEffect: "",
    };
    Object.defineProperty(over, "dataTransfer", { value: transfer });
    element.dispatchEvent(over);
    expect(over.defaultPrevented).toBe(false);
    expect(transfer.dropEffect).toBe("none");
    const dropped = new Event("drop", { bubbles: true, cancelable: true }) as DragEvent;
    Object.defineProperty(dropped, "clientX", { value: 40 });
    Object.defineProperty(dropped, "clientY", { value: 60 });
    Object.defineProperty(dropped, "dataTransfer", { value: transfer });
    element.dispatchEvent(dropped);
    expect(dropped.defaultPrevented).toBe(true);
    expect(drop).not.toHaveBeenCalled();
    expect(flowPanel().querySelector(".space-link-flow-live")?.textContent).toBe(
      t("spaceLinkFlow.notice.toolChestLocked"),
    );

    cancelFlow();
    const accepted = new Event("dragover", { bubbles: true, cancelable: true }) as DragEvent;
    Object.defineProperty(accepted, "dataTransfer", { value: transfer });
    element.dispatchEvent(accepted);
    expect(accepted.defaultPrevented).toBe(true);
    expect(transfer.dropEffect).toBe("copy");
    element.dispatchEvent(dropped);
    expect(drop).toHaveBeenCalledTimes(1);
    removeToolChestDrop(element);
  });
});
