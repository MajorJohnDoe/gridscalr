// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  closeAllDialogs,
  closeTopDialog,
  defaultDlgNavMode,
  dialogCount,
  dlgShellClass,
  nextDlgNavIndex,
  openDlg,
  openDialog,
  setDialogTitle,
  type DlgNavigation,
  type DlgSection,
} from "../src/features/dialogHost";
import { el } from "../src/ui/dom";

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function keydown(target: Element, key: string): void {
  target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
}

function escape(): void {
  const target = document.activeElement ?? document.body;
  target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
}

function sections(count: number, prefix = "Section"): DlgSection[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `s${index + 1}`,
    label: `${prefix} ${index + 1}`,
    panel: el("div", "", `Panel ${index + 1}`),
  }));
}

afterEach(() => {
  closeAllDialogs();
  document.body.replaceChildren();
});

describe("V5 dialog model", () => {
  it("maps archetypes, height modifiers and tab/rail rules", () => {
    expect(dlgShellClass()).toBe("dlg a-std");
    expect(dlgShellClass("prompt")).toBe("dlg a-prompt");
    expect(dlgShellClass("form")).toBe("dlg a-form");
    expect(dlgShellClass("wide")).toBe("dlg a-std-wide");
    expect(dlgShellClass("settings", "settings")).toBe("dlg a-settings h-settings");
    expect(dlgShellClass("workspace", "workspace")).toBe("dlg a-workspace h-workspace");
    expect(dlgShellClass("takeoff", "workspace")).toBe("dlg a-workspace a-1080 h-workspace");
    expect(defaultDlgNavMode(2)).toBe("tabs");
    expect(defaultDlgNavMode(4)).toBe("tabs");
    expect(defaultDlgNavMode(5)).toBe("side");
  });

  it("moves roving focus horizontally and vertically with wrapping", () => {
    expect(nextDlgNavIndex(0, 3, "ArrowRight", "horizontal")).toBe(1);
    expect(nextDlgNavIndex(2, 3, "ArrowRight", "horizontal")).toBe(0);
    expect(nextDlgNavIndex(0, 3, "ArrowLeft", "horizontal")).toBe(2);
    expect(nextDlgNavIndex(1, 3, "ArrowDown", "vertical")).toBe(2);
    expect(nextDlgNavIndex(0, 3, "ArrowUp", "vertical")).toBe(2);
    expect(nextDlgNavIndex(2, 3, "Home", "horizontal")).toBe(0);
    expect(nextDlgNavIndex(0, 3, "End", "vertical")).toBe(2);
    expect(nextDlgNavIndex(0, 3, "ArrowRight", "vertical")).toBeNull();
    expect(nextDlgNavIndex(0, 0, "Home", "horizontal")).toBeNull();
  });
});

describe("V5 dialog shell", () => {
  it("opens the additive .dlg shell with V5 header, buttons and focus return", async () => {
    const trigger = el("button", "", "Open");
    document.body.append(trigger);
    trigger.focus();
    const body = el("div");
    const input = el("input");
    body.append(input);
    const pending = openDlg({
      title: "Settings",
      subtitle: "General preferences",
      icon: "settings",
      archetype: "settings",
      height: "settings",
      body,
      actions: [
        { label: "Close", value: "close", ghost: true },
        { label: "Save", value: "save", primary: true },
      ],
    });
    await nextFrame();

    const dialog = document.querySelector<HTMLElement>(".dlg")!;
    expect(dialog).toBeTruthy();
    expect(document.querySelector(".modal")).toBeNull();
    expect(dialog.classList.contains("a-settings")).toBe(true);
    expect(dialog.classList.contains("h-settings")).toBe(true);
    expect(dialog.getAttribute("role")).toBe("dialog");
    expect(dialog.getAttribute("aria-modal")).toBe("false");
    const labelledBy = dialog.getAttribute("aria-labelledby")!;
    expect(document.getElementById(labelledBy)?.textContent).toBe("Settings");
    expect(dialog.querySelector(".dlg-head")).toBeTruthy();
    expect(dialog.querySelector(".dlg-icon svg")).toBeTruthy();
    expect(dialog.querySelector(".dlg-sub")?.textContent).toBe("General preferences");
    expect(dialog.querySelector(".dlg-close")?.getAttribute("aria-label")).toBeTruthy();
    expect(document.querySelector(".modal-backdrop")).toBeNull();
    expect(document.body.textContent ?? "").not.toMatch(/flyttbar/i);
    expect(document.activeElement).toBe(input);

    const footerButtons = [...dialog.querySelectorAll<HTMLButtonElement>(".dlg-foot button")];
    expect(footerButtons.map((button) => button.dataset.action)).toEqual(["close", "save"]);
    expect(footerButtons[0].classList.contains("d-btn")).toBe(true);
    expect(footerButtons[0].classList.contains("is-ghost")).toBe(true);
    expect(footerButtons[1].classList.contains("is-primary")).toBe(true);
    expect(dialog.querySelector(".btn-primary")).toBeNull();

    setDialogTitle(dialog, "Renamed");
    expect(dialog.querySelector(".dlg-titles h2")?.textContent).toBe("Renamed");

    dialog.querySelector<HTMLButtonElement>(".dlg-close")!.click();
    await expect(pending).resolves.toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(document.querySelector(".dlg")).toBeNull();
  });

  it("maps destructive actions to the final-confirm solid-danger style and skips them for focus", async () => {
    const pending = openDlg({
      title: "Delete layer?",
      body: el("p", "", "The layer and its items will be removed."),
      actions: [
        { label: "Cancel", value: "__cancel__", ghost: true },
        { label: "Delete", value: "delete", primary: true, danger: true },
      ],
    });
    await nextFrame();
    const dialog = document.querySelector<HTMLElement>(".dlg")!;
    const danger = dialog.querySelector<HTMLButtonElement>('[data-action="delete"]')!;
    const cancel = dialog.querySelector<HTMLButtonElement>('[data-action="__cancel__"]')!;
    expect(danger.classList.contains("is-solid-danger")).toBe(true);
    expect(danger.classList.contains("is-primary")).toBe(false);
    expect(document.activeElement).toBe(cancel);
    expect(dialogCount()).toBe(1);
    danger.click();
    await expect(pending).resolves.toBe("delete");
    expect(dialogCount()).toBe(0);

    void openDialog({
      title: "Legacy default",
      body: el("div", "", "Still legacy"),
      actions: [{ label: "OK", value: "ok", primary: true }],
    });
    await nextFrame();
    expect(document.querySelector(".modal .btn-primary")).toBeTruthy();
    expect(document.querySelector(".dlg")).toBeNull();
    closeTopDialog();
    expect(dialogCount()).toBe(0);
  });

  it("closes the V5 window with Escape through the ADR 0017 controller", async () => {
    const pending = openDlg({
      title: "Escape check",
      body: el("div", "", "Body"),
      actions: [{ label: "Close", value: "close" }],
    });
    await nextFrame();
    escape();
    await expect(pending).resolves.toBeNull();
    expect(document.querySelector(".dlg")).toBeNull();
  });
});

describe("V5 dialog navigation", () => {
  it("renders top tabs for 2–4 sections with ARIA wiring and keyboard switching", async () => {
    const items = sections(4);
    let navigation: DlgNavigation | undefined;
    const pending = openDlg({
      title: "Tabbed dialog",
      sections: items,
      actions: [{ label: "Close", value: "close" }],
      onMount: (_modal, _close, handle) => {
        navigation = handle;
      },
    });
    await nextFrame();
    const dialog = document.querySelector<HTMLElement>(".dlg")!;
    expect(dialog.querySelector(".d-cat-layout")).toBeNull();
    expect(dialog.querySelector(".dlg-body")?.classList.contains("flush")).toBe(false);
    const tablist = dialog.querySelector<HTMLElement>(".dlg-tabs")!;
    expect(tablist.getAttribute("role")).toBe("tablist");
    expect(tablist.getAttribute("aria-label")).toBe("Tabbed dialog");
    const tabs = [...tablist.querySelectorAll<HTMLButtonElement>('.dlg-tab[role="tab"]')];
    const panels = [...dialog.querySelectorAll<HTMLElement>('[role="tabpanel"]')];
    expect(tabs).toHaveLength(4);
    expect(panels).toHaveLength(4);
    expect(tabs.map((tab) => tab.getAttribute("aria-selected"))).toEqual([
      "true",
      "false",
      "false",
      "false",
    ]);
    expect(panels.map((panel) => panel.hidden)).toEqual([false, true, true, true]);
    expect(tabs[0].tabIndex).toBe(0);
    expect(tabs[1].tabIndex).toBe(-1);
    for (const [index, tab] of tabs.entries()) {
      expect(tab.getAttribute("aria-controls")).toBe(panels[index].id);
      expect(panels[index].getAttribute("aria-labelledby")).toBe(tab.id);
    }

    tabs[2].click();
    expect(tabs[2].getAttribute("aria-selected")).toBe("true");
    expect(panels[2].hidden).toBe(false);
    expect(panels[0].hidden).toBe(true);
    expect(navigation?.current()).toBe("s3");

    tabs[2].focus();
    keydown(tabs[2], "ArrowLeft");
    expect(document.activeElement).toBe(tabs[1]);
    expect(tabs[1].getAttribute("aria-selected")).toBe("true");
    keydown(tabs[1], "End");
    expect(document.activeElement).toBe(tabs[3]);
    expect(tabs[3].getAttribute("aria-selected")).toBe("true");
    keydown(tabs[3], "ArrowRight");
    expect(document.activeElement).toBe(tabs[0]);
    keydown(tabs[0], "Home");
    expect(document.activeElement).toBe(tabs[0]);

    navigation?.select("s4");
    expect(tabs[3].getAttribute("aria-selected")).toBe("true");
    expect(panels[3].hidden).toBe(false);

    escape();
    await expect(pending).resolves.toBeNull();
  });

  it("uses the side rail for 5+ sections and the Help chapter layout when requested", async () => {
    const sidePending = openDlg({
      title: "Categories",
      sections: sections(5, "Cat"),
      actions: [{ label: "Close", value: "close" }],
    });
    await nextFrame();
    const sideDialog = document.querySelector<HTMLElement>(".dlg")!;
    expect(sideDialog.querySelector(".dlg-tabs")).toBeNull();
    expect(sideDialog.querySelector(".d-cat-layout")).toBeTruthy();
    expect(sideDialog.querySelector(".dlg-body")?.classList.contains("flush")).toBe(true);
    const sideNav = sideDialog.querySelector<HTMLElement>(".d-side-nav")!;
    expect(sideNav.getAttribute("role")).toBe("tablist");
    expect(sideNav.getAttribute("aria-orientation")).toBe("vertical");
    const cats = [...sideNav.querySelectorAll<HTMLButtonElement>('.d-cat[role="tab"]')];
    expect(cats).toHaveLength(5);
    expect(sideDialog.querySelectorAll(".d-pane")).toHaveLength(5);
    cats[1].focus();
    keydown(cats[1], "ArrowDown");
    expect(document.activeElement).toBe(cats[2]);
    expect(cats[2].getAttribute("aria-selected")).toBe("true");
    escape();
    await expect(sidePending).resolves.toBeNull();

    const helpPending = openDlg({
      title: "Help",
      sections: sections(3, "Chapter"),
      navMode: "help",
      actions: [{ label: "Close", value: "close" }],
    });
    await nextFrame();
    const helpDialog = document.querySelector<HTMLElement>(".dlg")!;
    expect(helpDialog.querySelector(".d-help-layout")).toBeTruthy();
    const toc = helpDialog.querySelector<HTMLElement>(".d-help-toc")!;
    expect(toc.getAttribute("role")).toBe("tablist");
    expect(toc.getAttribute("aria-orientation")).toBe("vertical");
    expect(toc.querySelectorAll('[role="tab"]')).toHaveLength(3);
    expect(helpDialog.querySelector(".dlg-tabs")).toBeNull();
    escape();
    await expect(helpPending).resolves.toBeNull();
  });
});
