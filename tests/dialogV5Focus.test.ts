// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { closeAllDialogs, dialogCount, openDlg, type DlgSection } from "../src/features/dialogHost";
import { el } from "../src/ui/dom";

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function escape(): void {
  const target = document.activeElement ?? document.body;
  target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
}

afterEach(() => {
  closeAllDialogs();
  document.body.replaceChildren();
});

describe("V5 dialog initial focus", () => {
  it("skips hidden sections and hidden autofocus markers to enter the dialog", async () => {
    const active = el("div");
    const hiddenMarker = el("input");
    hiddenMarker.dataset.dialogAutofocus = "true";
    hiddenMarker.hidden = true;
    active.append(hiddenMarker);

    const closed = el("div");
    const closedInput = el("input");
    const closedMarker = el("input");
    closedMarker.dataset.dialogAutofocus = "true";
    closed.append(closedInput, closedMarker);

    const sections: DlgSection[] = [
      { id: "first", label: "First", panel: active },
      { id: "second", label: "Second", panel: closed },
    ];
    const pending = openDlg({
      title: "Hidden focus",
      sections,
      actions: [
        { label: "Cancel", value: "__cancel__", ghost: true },
        { label: "Save", value: "save", primary: true },
      ],
    });
    await nextFrame();

    const dialog = document.querySelector<HTMLElement>(".dlg")!;
    // The second panel is closed by the navigation controller.
    expect(closed.hidden).toBe(true);
    const save = dialog.querySelector<HTMLButtonElement>('[data-action="save"]')!;
    expect(document.activeElement).toBe(save);
    expect(document.activeElement).not.toBe(hiddenMarker);
    expect(document.activeElement).not.toBe(closedInput);
    expect(document.activeElement).not.toBe(closedMarker);
    expect(dialog.contains(document.activeElement)).toBe(true);

    escape();
    await expect(pending).resolves.toBeNull();
    expect(dialogCount()).toBe(0);
  });

  it("still focuses a visible marked autofocus control in the active section", async () => {
    const panel = el("div");
    const marked = el("input");
    marked.dataset.dialogAutofocus = "true";
    const later = el("input");
    panel.append(marked, later);
    const pending = openDlg({
      title: "Marked focus",
      sections: [{ id: "active", label: "Active", panel }],
      navMode: "side",
      actions: [
        { label: "Cancel", value: "__cancel__", ghost: true },
        { label: "Save", value: "save", primary: true },
      ],
    });
    await nextFrame();
    expect(document.activeElement).toBe(marked);
    escape();
    await expect(pending).resolves.toBeNull();
  });
});
