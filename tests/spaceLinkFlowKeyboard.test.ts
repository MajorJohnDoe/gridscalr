// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { mountDialog } from "../src/features/dialogHost";
import { isSpaceLinkFlowActive } from "../src/features/spaceLinkFlow";
import { registerTransientOverlay } from "../src/features/transientOverlay";
import { store } from "../src/state/store";
import {
  cleanupFlowTest,
  clickFlowCandidate,
  flowCandidate,
  flowFixture,
  flowPanel,
  flowPanelOrNull,
  flowRowAction,
  mountFlowSpaces,
  pressFlowKey,
} from "./helpers/spaceLinkFlow";

afterEach(() => {
  cleanupFlowTest();
});

describe("space link/unlink flow keyboard ownership", () => {
  it("yields to transient menus, dialogs, modals and editable targets before owning Escape", () => {
    const { project, kitchen } = flowFixture("project_flow_keys");
    const { host } = mountFlowSpaces(project);
    flowRowAction(kitchen.id, "link").click();

    const menuRoot = document.createElement("div");
    menuRoot.className = "menu-root";
    const menuItem = document.createElement("button");
    menuItem.type = "button";
    menuRoot.append(menuItem);
    document.body.append(menuRoot);
    menuItem.focus();
    let closedMenu = 0;
    const handle = registerTransientOverlay(menuRoot, () => {
      closedMenu += 1;
      handle.unregister();
      menuRoot.remove();
    });
    const arrow = pressFlowKey(menuItem, { key: "ArrowDown" });
    expect(arrow.defaultPrevented).toBe(false);
    const menuEscape = pressFlowKey(menuItem, { key: "Escape" });
    expect(menuEscape.defaultPrevented).toBe(true);
    expect(closedMenu).toBe(1);
    expect(document.querySelector(".menu-root")).toBeNull();
    expect(isSpaceLinkFlowActive()).toBe(true);
    expect(flowPanel()).toBeTruthy();

    const input = document.createElement("input");
    document.body.append(input);
    input.focus();
    const typed = pressFlowKey(input, { key: "a" });
    expect(typed.defaultPrevented).toBe(false);
    const inputEscape = pressFlowKey(input, { key: "Escape" });
    expect(inputEscape.defaultPrevented).toBe(false);
    expect(isSpaceLinkFlowActive()).toBe(true);
    input.remove();

    const composing = new KeyboardEvent("keydown", {
      key: "a",
      bubbles: true,
      cancelable: true,
      isComposing: true,
    });
    window.dispatchEvent(composing);
    expect(composing.defaultPrevented).toBe(false);
    expect(isSpaceLinkFlowActive()).toBe(true);

    const layer = document.createElement("div");
    layer.className = "dialog-layer";
    const dialog = document.createElement("div");
    dialog.className = "dlg";
    dialog.tabIndex = -1;
    const inside = document.createElement("button");
    inside.type = "button";
    dialog.append(inside);
    layer.append(dialog);
    document.body.append(layer);
    let closedDialog = 0;
    mountDialog({ layer, modal: dialog, dragHandle: dialog }, () => {
      closedDialog += 1;
    });
    inside.focus();
    pressFlowKey(inside, { key: "Escape" });
    expect(closedDialog).toBe(1);
    expect(isSpaceLinkFlowActive()).toBe(true);

    const layerOutside = document.createElement("div");
    layerOutside.className = "dialog-layer";
    const dialogOutside = document.createElement("div");
    dialogOutside.className = "dlg";
    dialogOutside.tabIndex = -1;
    const insideOutside = document.createElement("button");
    insideOutside.type = "button";
    dialogOutside.append(insideOutside);
    layerOutside.append(dialogOutside);
    document.body.append(layerOutside);
    let closedOutside = 0;
    mountDialog({ layer: layerOutside, modal: dialogOutside, dragHandle: dialogOutside }, () => {
      closedOutside += 1;
    });
    flowPanel().focus();
    pressFlowKey(flowPanel(), { key: "Escape" });
    expect(closedOutside).toBe(1);
    expect(isSpaceLinkFlowActive()).toBe(true);

    const modal = document.createElement("div");
    modal.setAttribute("aria-modal", "true");
    document.body.append(modal);
    const modalKey = pressFlowKey(window, { key: "a" });
    expect(modalKey.defaultPrevented).toBe(false);
    const modalEscape = pressFlowKey(window, { key: "Escape" });
    expect(modalEscape.defaultPrevented).toBe(false);
    expect(isSpaceLinkFlowActive()).toBe(true);
    modal.remove();

    pressFlowKey(window, { key: "Escape" });
    expect(isSpaceLinkFlowActive()).toBe(false);
    expect(flowPanelOrNull()).toBeNull();
    expect(host.hidden).toBe(false);
  });

  it("blocks app shortcuts inside the panel while keeping navigation, Tab and activation", () => {
    const { project, kitchen, slab } = flowFixture("project_flow_keys_shortcuts");
    const { host } = mountFlowSpaces(project);
    flowRowAction(kitchen.id, "link").click();
    const root = flowPanel();
    root.focus();
    const before = {
      revision: store.revision,
      json: JSON.stringify(store.project),
      selection: JSON.stringify(store.ui.selection),
    };
    const blocked: KeyboardEventInit[] = [
      { key: "n", ctrlKey: true, code: "KeyN" },
      { key: "o", ctrlKey: true, code: "KeyO" },
      { key: "x", ctrlKey: true, code: "KeyX" },
      { key: "d", ctrlKey: true, code: "KeyD" },
      { key: "e", ctrlKey: true, code: "KeyE" },
      { key: "w", ctrlKey: true, altKey: true, code: "KeyW" },
      { key: "f", ctrlKey: true, shiftKey: true, code: "KeyF" },
    ];
    for (const init of blocked) {
      const event = pressFlowKey(root, init);
      expect(event.defaultPrevented, `blocked ${init.key}`).toBe(true);
      expect(isSpaceLinkFlowActive()).toBe(true);
      expect(flowPanel()).toBe(root);
      expect(host.hidden).toBe(true);
      expect(store.ui.activeTool).toBe("select");
      expect(store.revision).toBe(before.revision);
      expect(JSON.stringify(store.project)).toBe(before.json);
      expect(JSON.stringify(store.ui.selection)).toBe(before.selection);
    }
    const allowed: KeyboardEventInit[] = [
      { key: "z", ctrlKey: true, code: "KeyZ" },
      { key: "z", ctrlKey: true, shiftKey: true, code: "KeyZ" },
      { key: "y", ctrlKey: true, code: "KeyY" },
      { key: "=", ctrlKey: true, code: "Equal" },
      { key: "-", ctrlKey: true, code: "Minus" },
      { key: "0", ctrlKey: true, code: "Digit0" },
      { key: "1", ctrlKey: true, code: "Digit1" },
      { key: "s", ctrlKey: true, code: "KeyS" },
    ];
    for (const init of allowed) {
      const event = pressFlowKey(root, init);
      expect(event.defaultPrevented, `allowed ${init.key}`).toBe(false);
      expect(isSpaceLinkFlowActive()).toBe(true);
    }
    const candidateButton = flowCandidate(slab.id)!;
    candidateButton.focus();
    for (const init of [
      { key: "Tab", code: "Tab" },
      { key: "Tab", code: "Tab", shiftKey: true },
      { key: "Enter", code: "Enter" },
      { key: " ", code: "Space" },
    ]) {
      expect(pressFlowKey(candidateButton, init).defaultPrevented).toBe(false);
    }
    expect(
      pressFlowKey(candidateButton, { key: "ArrowDown", code: "ArrowDown" }).defaultPrevented,
    ).toBe(true);
    expect(document.activeElement).toBe(flowCandidate("item_second"));
    flowCandidate(slab.id)!.focus();
    clickFlowCandidate(slab.id);
  });

  it("lets Space reach the app pan handler from the panel root but keeps button activation local", () => {
    const { project, kitchen, slab } = flowFixture("project_flow_keys_space");
    mountFlowSpaces(project);
    flowRowAction(kitchen.id, "link").click();
    const root = flowPanel();
    const seen: EventTarget[] = [];
    const receiver = (event: KeyboardEvent) => {
      if (event.code === "Space") seen.push(event.target as EventTarget);
    };
    window.addEventListener("keydown", receiver);
    try {
      root.focus();
      const rootSpace = pressFlowKey(root, { key: " ", code: "Space" });
      expect(rootSpace.defaultPrevented).toBe(false);
      expect(seen).toEqual([root]);
      const candidateButton = flowCandidate(slab.id)!;
      candidateButton.focus();
      const buttonSpace = pressFlowKey(candidateButton, { key: " ", code: "Space" });
      expect(buttonSpace.defaultPrevented).toBe(false);
      expect(seen).toEqual([root]);
      expect(isSpaceLinkFlowActive()).toBe(true);
    } finally {
      window.removeEventListener("keydown", receiver);
    }
  });
});
