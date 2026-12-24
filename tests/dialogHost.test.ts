// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  clampDialogPosition,
  DialogStack,
  DIALOG_MARGIN,
  DIALOG_Z_BASE,
  openDlg,
  WORKSPACE_DIALOG_MAX_HEIGHT,
  WORKSPACE_DIALOG_MAX_WIDTH,
  workspaceDialogSize,
} from "../src/features/dialogHost";
import {
  closeActiveModal,
  closeAllDialogs,
  confirmDialog,
  dialogCount,
  setDialogTitle,
  showModal,
  topDialogId,
} from "../src/ui/dialogs";
import { el } from "../src/ui/dom";

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function tick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function dialogs(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(".modal")];
}

function layers(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(".dialog-layer")];
}

function dialog(selector = ".modal"): HTMLElement | null {
  return document.querySelector<HTMLElement>(selector);
}

function footerButton(label: string, root: ParentNode = document): HTMLButtonElement | undefined {
  return [
    ...root.querySelectorAll<HTMLButtonElement>(".dlg-foot button, .modal-footer button"),
  ].find((entry) => entry.textContent === label);
}

function pointer(target: Element, type: string, init: { clientX: number; clientY: number }): void {
  target.dispatchEvent(
    new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      button: 0,
      clientX: init.clientX,
      clientY: init.clientY,
    }),
  );
}

function escape(): void {
  const target = document.activeElement ?? document.body;
  target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
}

function simpleBody(text = "Body"): HTMLElement {
  const body = el("div");
  body.append(el("p", "", text));
  return body;
}

afterEach(() => {
  closeAllDialogs();
  layers().forEach((node) => node.remove());
  document.body.replaceChildren();
});

describe("dialog window model", () => {
  it("clamps a window to the viewport and keeps the header reachable", () => {
    const size = { width: 400, height: 300 };
    const viewport = { width: 1000, height: 800 };
    expect(clampDialogPosition({ x: -500, y: -500 }, size, viewport)).toEqual({
      x: DIALOG_MARGIN,
      y: DIALOG_MARGIN,
    });
    expect(clampDialogPosition({ x: 5000, y: 5000 }, size, viewport)).toEqual({
      x: 1000 - 400 - DIALOG_MARGIN,
      y: 800 - 300 - DIALOG_MARGIN,
    });
    // A window larger than the viewport keeps its top-left at the margin.
    expect(
      clampDialogPosition({ x: 900, y: 900 }, { width: 2000, height: 2000 }, viewport),
    ).toEqual({ x: DIALOG_MARGIN, y: DIALOG_MARGIN });
  });

  it("stacks focus-to-front with a monotonic z-index", () => {
    const stack = new DialogStack();
    const first = stack.open("first");
    const second = stack.open("second");
    expect(first).toBe(DIALOG_Z_BASE + 1);
    expect(second).toBeGreaterThan(first);
    expect(stack.top()).toBe("second");
    const raised = stack.raise("first");
    expect(raised).toBeGreaterThan(second);
    expect(stack.top()).toBe("first");
    expect(stack.ids()).toEqual(["second", "first"]);
    stack.close("first");
    expect(stack.top()).toBe("second");
  });
});

describe("non-modal dialog window", () => {
  it("is a named, non-modal dialog with no dimming backdrop", async () => {
    void showModal({ title: "Rename layer", body: simpleBody(), actions: [] });
    await nextFrame();
    const modal = dialog()!;
    expect(modal.getAttribute("role")).toBe("dialog");
    expect(modal.getAttribute("aria-modal")).toBe("false");
    const labelledBy = modal.getAttribute("aria-labelledby")!;
    expect(document.getElementById(labelledBy)?.textContent).toBe("Rename layer");
    expect(document.querySelector(".modal-backdrop")).toBeNull();
    expect(layers()).toHaveLength(1);
    expect(layers()[0].classList.contains("dialog-layer")).toBe(true);
  });

  it("keeps initial focus inside but does not trap Tab", async () => {
    const outside = el("button", "", "Outside");
    document.body.append(outside);
    const input = el("input");
    const body = el("div");
    body.append(input);
    void showModal({
      title: "Rename",
      body,
      actions: [{ label: "Cancel", value: "__cancel__" }],
    });
    await nextFrame();
    expect(document.activeElement).toBe(input);

    // Tab is not intercepted: the browser is free to move focus out, and
    // focus can re-enter the window.
    const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    input.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(false);
    outside.focus();
    expect(document.activeElement).toBe(outside);
    expect(dialogCount()).toBe(1);
    input.focus();
    expect(document.activeElement).toBe(input);
  });

  it("returns focus to the opener when it closes", async () => {
    const trigger = el("button", "", "Open");
    document.body.append(trigger);
    trigger.focus();
    const result = showModal({
      title: "Prompt",
      body: simpleBody(),
      actions: [{ label: "Close", value: "close" }],
    });
    await nextFrame();
    expect(document.activeElement).not.toBe(trigger);
    footerButton("Close")!.click();
    await expect(result).resolves.toBe("close");
    expect(document.activeElement).toBe(trigger);
  });

  it("Escape closes only the topmost dialog and leaves the other open", async () => {
    const first = showModal({
      title: "First",
      body: simpleBody("first"),
      actions: [{ label: "Close first", value: "close" }],
    });
    await nextFrame();
    const second = showModal({
      title: "Second",
      body: simpleBody("second"),
      actions: [{ label: "Close second", value: "close" }],
    });
    await nextFrame();
    expect(dialogCount()).toBe(2);
    const top = topDialogId();

    escape();
    await expect(second).resolves.toBeNull();
    expect(dialogCount()).toBe(1);
    expect(topDialogId()).not.toBe(top);
    expect(dialog()?.textContent).toContain("First");

    escape();
    await expect(first).resolves.toBeNull();
    expect(dialogCount()).toBe(0);
  });

  it("stacks deterministically and raises the dialog that receives focus", async () => {
    void showModal({ title: "First", body: simpleBody(), actions: [] });
    await nextFrame();
    void showModal({ title: "Second", body: simpleBody(), actions: [] });
    await nextFrame();

    const [newest, oldest] = layers();
    expect(Number(newest.dataset.dialogLevel)).toBeGreaterThan(Number(oldest.dataset.dialogLevel));
    expect(newest.classList.contains("is-top")).toBe(true);

    oldest.querySelector<HTMLElement>(".modal-body")!.tabIndex = -1;
    oldest.querySelector<HTMLElement>(".modal-body")!.focus();
    expect(Number(oldest.dataset.dialogLevel)).toBeGreaterThan(Number(newest.dataset.dialogLevel));
    expect(oldest.classList.contains("is-top")).toBe(true);
  });

  it("paints the newest or most recently used window on top by z-index", async () => {
    void showModal({ title: "First", body: simpleBody(), actions: [] });
    await nextFrame();
    void showModal({ title: "Second", body: simpleBody(), actions: [] });
    await nextFrame();

    // The newest layer is inserted first in the document, so document order
    // alone would paint the older window on top. The stack level must decide.
    const [newest, oldest] = layers();
    expect(layers().indexOf(newest)).toBeLessThan(layers().indexOf(oldest));
    const newestZ = Number(newest.style.zIndex);
    const oldestZ = Number(oldest.style.zIndex);
    expect(newestZ).toBe(Number(newest.dataset.dialogLevel));
    expect(oldestZ).toBe(Number(oldest.dataset.dialogLevel));
    expect(newest.classList.contains("is-top")).toBe(true);
    expect(newestZ).toBeGreaterThan(oldestZ);
    expect(newestZ).toBeGreaterThan(DIALOG_Z_BASE);
    expect(oldestZ).toBeGreaterThan(DIALOG_Z_BASE);

    // A pointer press on the covered window raises it above the newer one.
    pointer(oldest, "pointerdown", { clientX: 10, clientY: 10 });
    expect(Number(oldest.style.zIndex)).toBeGreaterThan(Number(newest.style.zIndex));
    expect(oldest.classList.contains("is-top")).toBe(true);
    expect(newest.classList.contains("is-top")).toBe(false);
    // Raising keeps every layer inside the dialog band.
    expect(Number(oldest.style.zIndex)).toBeGreaterThan(DIALOG_Z_BASE);
    expect(Number(oldest.style.zIndex)).toBeLessThan(DIALOG_Z_BASE + 100);
  });

  it("moves by the header, clamps to the viewport and keeps two windows independent", async () => {
    void showModal({ title: "First", body: simpleBody(), actions: [] });
    await nextFrame();
    void showModal({ title: "Second", body: simpleBody(), actions: [] });
    await nextFrame();

    const [second, first] = dialogs();
    for (const modal of [first, second]) {
      modal.style.width = "400px";
      modal.style.height = "300px";
    }
    const secondHeader = second.querySelector<HTMLElement>(".modal-header")!;
    pointer(secondHeader, "pointerdown", { clientX: 100, clientY: 100 });
    pointer(secondHeader, "pointermove", { clientX: 5000, clientY: 5000 });
    pointer(secondHeader, "pointerup", { clientX: 5000, clientY: 5000 });

    expect(second.style.left).toBe(`${window.innerWidth - 400 - DIALOG_MARGIN}px`);
    expect(second.style.top).toBe(`${window.innerHeight - 300 - DIALOG_MARGIN}px`);
    expect(first.style.left).not.toBe(second.style.left);

    const firstLeft = first.style.left;
    const firstHeader = first.querySelector<HTMLElement>(".modal-header")!;
    pointer(firstHeader, "pointerdown", { clientX: 100, clientY: 100 });
    pointer(firstHeader, "pointermove", { clientX: 140, clientY: 160 });
    pointer(firstHeader, "pointerup", { clientX: 140, clientY: 160 });
    expect(first.style.left).not.toBe(firstLeft);
    expect(second.style.left).toBe(`${window.innerWidth - 400 - DIALOG_MARGIN}px`);
  });

  it("does not drag from the body or from a control in the header", async () => {
    void showModal({ title: "Fixed", body: simpleBody(), actions: [] });
    await nextFrame();
    const modal = dialog()!;
    modal.style.width = "400px";
    modal.style.height = "300px";
    const before = { left: modal.style.left, top: modal.style.top };

    const body = modal.querySelector<HTMLElement>(".modal-body")!;
    pointer(body, "pointerdown", { clientX: 50, clientY: 50 });
    pointer(body, "pointermove", { clientX: 400, clientY: 400 });
    pointer(body, "pointerup", { clientX: 400, clientY: 400 });
    expect(modal.style.left).toBe(before.left);
    expect(modal.style.top).toBe(before.top);

    const close = modal.querySelector<HTMLElement>(".modal-close")!;
    pointer(close, "pointerdown", { clientX: 50, clientY: 50 });
    pointer(close, "pointermove", { clientX: 400, clientY: 400 });
    expect(modal.style.left).toBe(before.left);
    expect(modal.style.top).toBe(before.top);
  });

  it("exposes a reusable header action surface beside the close control", async () => {
    const reload = el("button", "icon-btn", "Reload");
    void showModal({
      title: "Table editor",
      body: simpleBody(),
      actions: [],
      headerActions: [reload],
    });
    await nextFrame();
    const header = dialog(".modal-header")!;
    const actions = header.querySelector<HTMLElement>(".modal-header-actions")!;
    expect(actions.contains(reload)).toBe(true);
    expect(header.lastElementChild?.classList.contains("modal-close")).toBe(true);
    expect(
      actions.compareDocumentPosition(header.lastElementChild!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("renders a ghost footer action beside a primary with unchanged handlers (#523)", async () => {
    const result = showModal({
      title: "Prompt",
      body: simpleBody(),
      actions: [
        { label: "Cancel", value: "__cancel__", ghost: true },
        { label: "Apply", value: "apply", primary: true },
      ],
    });
    await nextFrame();
    const cancel = footerButton("Cancel")!;
    const apply = footerButton("Apply")!;
    expect(cancel.classList.contains("btn-ghost")).toBe(true);
    expect(cancel.classList.contains("btn-primary")).toBe(false);
    expect(apply.classList.contains("btn-primary")).toBe(true);
    expect(apply.classList.contains("btn-ghost")).toBe(false);
    cancel.click();
    await expect(result).resolves.toBeNull();
  });

  it("gives the shared confirm prompt a ghost cancel and V5 solid danger (#523)", async () => {
    const result = confirmDialog("Delete layer", "Delete it?", "Delete", { danger: true });
    await nextFrame();
    const modal = dialog(".dlg.a-prompt")!;
    expect(modal).not.toBeNull();
    expect(footerButton("Cancel")!.classList.contains("is-ghost")).toBe(true);
    expect(footerButton("Delete")!.classList.contains("is-solid-danger")).toBe(true);
    expect(footerButton("Delete")!.classList.contains("is-primary")).toBe(false);
    footerButton("Cancel")!.click();
    await expect(result).resolves.toBe(false);
  });

  it("retitles an open window in place", async () => {
    void showModal({ title: "New takeoff table", body: simpleBody(), actions: [] });
    await nextFrame();
    const modal = dialog()!;
    setDialogTitle(modal, "Edit takeoff table");
    expect(modal.querySelector(".modal-titles h2")?.textContent).toBe("Edit takeoff table");
    // The window is the same one, not a second copy.
    expect(dialogs()).toHaveLength(1);
  });

  it("offers a wider size without changing the window rules", async () => {
    void showModal({ title: "Wider window", body: simpleBody(), actions: [], extraWide: true });
    await nextFrame();
    const modal = dialog()!;
    expect(modal.classList.contains("modal-extra-wide")).toBe(true);
    expect(modal.classList.contains("modal-wide")).toBe(false);
    expect(modal.getAttribute("aria-modal")).toBe("false");
  });
});

describe("destructive confirmation revalidation", () => {
  it("refuses and explains when the target no longer exists", async () => {
    let current: string | null = "layer-1";
    const result = confirmDialog("Delete layer", "Delete “Walls”?", "Delete", {
      danger: true,
      target: {
        kind: "layer",
        id: "layer-1",
        name: "Walls",
        resolve: () => current,
      },
    });
    await nextFrame();
    current = null;
    footerButton("Delete")!.click();
    await tick();

    const error = dialog(".d-error");
    expect(error?.textContent).toContain("Walls");
    expect(error?.textContent).toContain("no longer exists");
    expect(dialogCount()).toBe(1);
    footerButton("Cancel")!.click();
    await expect(result).resolves.toBe(false);
  });

  it("refuses when the same stable id resolves to another object", async () => {
    let current = "layer-1";
    const result = confirmDialog("Delete layer", "Delete “Walls”?", "Delete", {
      danger: true,
      target: {
        kind: "layer",
        id: "layer-1",
        name: "Walls",
        resolve: () => current,
      },
    });
    await nextFrame();
    current = "layer-2";
    footerButton("Delete")!.click();
    await tick();
    expect(dialog(".d-error")?.textContent).toContain("changed");
    footerButton("Cancel")!.click();
    await expect(result).resolves.toBe(false);
  });

  it("confirms when the target is unchanged", async () => {
    const seen: string[] = [];
    const result = confirmDialog("Delete layer", "Delete “Walls”?", "Delete", {
      danger: true,
      target: {
        kind: "layer",
        id: "layer-1",
        name: "Walls",
        resolve: () => {
          seen.push("checked");
          return "layer-1";
        },
      },
    });
    await nextFrame();
    footerButton("Delete")!.click();
    await expect(result).resolves.toBe(true);
    expect(seen).toEqual(["checked"]);
  });
});

describe("dialog cleanup", () => {
  it("closes the topmost dialog only", async () => {
    void showModal({ title: "First", body: simpleBody(), actions: [] });
    await nextFrame();
    const top = topDialogId();
    void showModal({ title: "Second", body: simpleBody(), actions: [] });
    await nextFrame();
    closeActiveModal();
    expect(dialogCount()).toBe(1);
    expect(topDialogId()).toBe(top);
  });
});

describe("shared workspace dialog shell", () => {
  it("clamps the workspace size to the viewport without changing dialog clamping rules", () => {
    expect(workspaceDialogSize({ width: 1920, height: 1080 })).toEqual({
      width: WORKSPACE_DIALOG_MAX_WIDTH,
      height: WORKSPACE_DIALOG_MAX_HEIGHT,
    });
    expect(workspaceDialogSize({ width: 1024, height: 700 })).toEqual({
      width: 992,
      height: 636,
    });
    expect(workspaceDialogSize({ width: 500, height: 400 })).toEqual({
      width: 468,
      height: 368,
    });
    expect(workspaceDialogSize({ width: 320, height: 300 })).toEqual({
      width: 288,
      height: 268,
    });
  });

  it("renders the icon tile, title, subtitle, tabs, close control and footer actions in one shell", async () => {
    const tabs = el("nav", "mgr-tabs");
    tabs.append(el("button", "", "Library"));
    void showModal({
      title: "Manage Tool Chest",
      subtitle: "Sets, subgroups and copies",
      workspace: true,
      icon: "toolbox",
      tabs,
      body: simpleBody("Workspace"),
      actions: [
        { label: "Import set…", value: "import" },
        { label: "Close", value: "close", primary: true },
      ],
    });
    await nextFrame();
    const modal = dialog()!;
    expect(modal.classList.contains("modal-workspace")).toBe(true);
    const header = modal.querySelector<HTMLElement>(".modal-header")!;
    expect(header.querySelector(".modal-title-icon svg")).not.toBeNull();
    expect(header.querySelector(".modal-titles h2")?.textContent).toBe("Manage Tool Chest");
    expect(header.querySelector(".modal-subtitle")?.textContent).toBe("Sets, subgroups and copies");
    expect(header.lastElementChild?.classList.contains("modal-close")).toBe(true);
    expect(modal.textContent).not.toMatch(/movable|flyttbar/i);
    expect(modal.children[0].classList.contains("modal-header")).toBe(true);
    expect(modal.children[1]).toBe(tabs);
    expect(modal.children[2].classList.contains("modal-body")).toBe(true);
    expect(modal.children[3].classList.contains("modal-footer")).toBe(true);
    // ADR 0017 behaviour is unchanged: the header is the drag handle, while
    // controls inside it and the body do not move the window.
    modal.style.width = "400px";
    modal.style.height = "300px";
    pointer(header, "pointerdown", { clientX: 100, clientY: 100 });
    pointer(header, "pointermove", { clientX: 200, clientY: 160 });
    pointer(header, "pointerup", { clientX: 200, clientY: 160 });
    const moved = { left: modal.style.left, top: modal.style.top };
    expect(Number.parseFloat(moved.left)).toBeGreaterThan(0);
    const tabsPoint = modal.querySelector<HTMLElement>(".modal-body")!;
    pointer(tabsPoint, "pointerdown", { clientX: 100, clientY: 100 });
    pointer(tabsPoint, "pointermove", { clientX: 400, clientY: 400 });
    expect({ left: modal.style.left, top: modal.style.top }).toEqual(moved);
  });

  it("renders the V5 workspace archetype with tabs, flush body, drag and focus return", async () => {
    const trigger = el("button", "", "Open manager");
    document.body.append(trigger);
    trigger.focus();
    const tabs = el("nav", "dlg-tabs");
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", "Manage Tool Chest");
    tabs.append(el("button", "dlg-tab is-active", "Library"));
    const result = openDlg({
      title: "Manage Tool Chest",
      subtitle: "Sets, subgroups and copies",
      icon: "toolbox",
      archetype: "workspace",
      height: "workspace",
      className: "toolchest-manager-dialog",
      tabs,
      body: simpleBody("Workspace"),
      actions: [
        { label: "Import set…", value: "import", ghost: true },
        { label: "Close", value: "close" },
      ],
      onAction: (value) => (value === "import" ? false : true),
      onMount: (modal) => {
        modal.querySelector(".dlg-body")?.classList.add("flush");
      },
    });
    await nextFrame();
    const modal = dialog(".dlg.a-workspace")!;
    expect(modal).not.toBeNull();
    expect(modal.classList.contains("h-workspace")).toBe(true);
    expect(modal.classList.contains("toolchest-manager-dialog")).toBe(true);
    expect(modal.getAttribute("role")).toBe("dialog");
    expect(modal.getAttribute("aria-modal")).toBe("false");
    const header = modal.querySelector<HTMLElement>(".dlg-head")!;
    expect(header.querySelector(".dlg-icon svg")).not.toBeNull();
    expect(header.querySelector(".dlg-titles h2")?.textContent).toBe("Manage Tool Chest");
    expect(header.querySelector(".dlg-sub")?.textContent).toBe("Sets, subgroups and copies");
    expect(header.lastElementChild?.classList.contains("dlg-close")).toBe(true);
    expect(modal.textContent).not.toMatch(/movable|flyttbar/i);
    expect(modal.children[0]).toBe(header);
    expect(modal.children[1]).toBe(tabs);
    expect(modal.children[2].classList.contains("dlg-body")).toBe(true);
    expect(modal.children[2].classList.contains("flush")).toBe(true);
    expect(modal.children[3].classList.contains("dlg-foot")).toBe(true);
    const footerButtons = [...modal.querySelectorAll<HTMLButtonElement>(".dlg-foot button")];
    expect(footerButtons.map((button) => button.textContent)).toEqual(["Import set…", "Close"]);
    expect(footerButtons.every((button) => button.classList.contains("d-btn"))).toBe(true);
    expect(footerButtons[0].classList.contains("is-ghost")).toBe(true);
    expect(footerButtons[1].classList.contains("is-primary")).toBe(false);
    // A footer action that returns false keeps the window open.
    footerButtons[0].click();
    await tick();
    expect(dialogCount()).toBe(1);
    // ADR 0017 behaviour is unchanged on the V5 workspace shell.
    modal.style.width = "400px";
    modal.style.height = "300px";
    pointer(header, "pointerdown", { clientX: 100, clientY: 100 });
    pointer(header, "pointermove", { clientX: 200, clientY: 160 });
    pointer(header, "pointerup", { clientX: 200, clientY: 160 });
    const moved = { left: modal.style.left, top: modal.style.top };
    expect(Number.parseFloat(moved.left)).toBeGreaterThan(0);
    const body = modal.querySelector<HTMLElement>(".dlg-body")!;
    pointer(body, "pointerdown", { clientX: 100, clientY: 100 });
    pointer(body, "pointermove", { clientX: 400, clientY: 400 });
    expect({ left: modal.style.left, top: modal.style.top }).toEqual(moved);
    // Escape closes the manager and returns focus to the opener.
    document.activeElement?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await expect(result).resolves.toBeNull();
    expect(document.querySelector(".dlg.a-workspace")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("lets a footer action run its own flow without closing the dialog", async () => {
    let imported = 0;
    let closed = false;
    const result = showModal({
      title: "Workspace",
      workspace: true,
      body: simpleBody("Body"),
      actions: [
        { label: "Import set…", value: "import" },
        { label: "Close", value: "close", primary: true },
      ],
      onAction: (value) => {
        if (value === "import") {
          imported += 1;
          return false;
        }
        return true;
      },
      onClose: () => {
        closed = true;
      },
    });
    await nextFrame();
    footerButton("Import set…")!.click();
    await tick();
    expect(imported).toBe(1);
    expect(closed).toBe(false);
    expect(dialogCount()).toBe(1);
    footerButton("Close")!.click();
    await expect(result).resolves.toBe("close");
    expect(closed).toBe(true);
  });

  it("keeps the workspace CSS token-only and the shared tab/panel rules present", async () => {
    const { readFile } = await import("node:fs/promises");
    const { join } = await import("node:path");
    const workspace = await readFile(join(process.cwd(), "src/styles/dialogWorkspace.css"), "utf8");
    expect(workspace).toContain("border: 1px solid var(--dialog-border-strong);");
    expect(workspace).toContain("border-radius: 16px;");
    expect(workspace).toContain("text-transform: none;");
    expect(workspace).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(\s*[0-9]/);
    const tokensCss = await readFile(join(process.cwd(), "src/styles/tokens.css"), "utf8");
    expect(tokensCss).toContain("--dialog-width-workspace: 1320px;");
    expect(tokensCss).toContain("--dialog-height-workspace: 700px;");
    const shellCss = await readFile(join(process.cwd(), "src/styles/dialogPrimitives.css"), "utf8");
    expect(shellCss).toContain(".dlg.a-workspace {");
    expect(shellCss).toContain("width: min(var(--dialog-width-workspace), calc(100vw - 16px));");
    expect(shellCss).toContain("height: min(var(--dialog-height-workspace), calc(100vh - 32px));");
    expect(shellCss).toContain("border-bottom-color: var(--dialog-accent);");
    expect(shellCss).toContain(".dlg-body.flush {");
    const files = [
      "toolChestManager.css",
      "toolChestManagerTree.css",
      "toolChestManagerHero.css",
      "toolChestManagerGallery.css",
      "toolChestManagerCards.css",
      "toolChestManagerTable.css",
      "toolChestManagerInspector.css",
      "toolChestManagerBulk.css",
      "toolChestManagerStates.css",
      "toolChestManagerPanels.css",
      "toolChestManagerPackage.css",
      "toolChestManagerForms.css",
      "toolChestManagerHelp.css",
    ];
    for (const file of files) {
      const css = await readFile(join(process.cwd(), "src/styles", file), "utf8");
      expect(css, file).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(\s*[0-9]/);
    }
  });
});
