import { expect } from "vitest";
import { closeAllDialogs } from "../../src/features/dialogHost";

/** Two animation frames let a mounted dialog settle its synchronous/async paint. */
export function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

export function pressEscape(): void {
  document.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
  );
}

const LEGACY_SELECTOR = [
  ".modal",
  ".modal-header",
  ".modal-body",
  ".modal-footer",
  ".modal-close",
  ".modal-titles",
  ".modal-subtitle",
  ".form-stack",
  ".form-error",
  ".form-warning",
  ".field",
  ".field-label",
  ".check-row",
  ".check-group",
  ".btn",
  ".btn-primary",
  ".btn-danger",
  ".btn-ghost",
  ".btn-small",
  ".icon-btn",
  ".segmented-btn",
  ".settings-note",
  ".modal-message",
].join(", ");

export function expectNoLegacyDom(root: HTMLElement): void {
  expect(root.querySelectorAll(LEGACY_SELECTOR)).toHaveLength(0);
}

export function expectL3Shell(
  root: HTMLElement | null,
  options: {
    className: string;
    archetype?:
      "a-std" | "a-form" | "a-prompt" | "a-std-wide" | "a-settings" | "a-workspace" | "a-takeoff";
    footer?: number;
  },
): HTMLElement {
  expect(root, `missing V5 dialog .${options.className}`).not.toBeNull();
  const dialog = root!;
  expect(dialog.classList.contains("dlg")).toBe(true);
  expect(dialog.classList.contains(options.className)).toBe(true);
  if (options.archetype) expect(dialog.classList.contains(options.archetype)).toBe(true);
  expect(dialog.getAttribute("role")).toBe("dialog");
  expect(dialog.getAttribute("aria-modal")).toBe("false");
  expectNoLegacyDom(dialog);
  expect(dialog.querySelector(".dlg-head")).not.toBeNull();
  expect(dialog.querySelector(".dlg-titles h2")?.textContent).toBeTruthy();
  expect(dialog.querySelector(".dlg-close")?.getAttribute("aria-label")).toBeTruthy();
  expect(dialog.querySelector(".dlg-body")).not.toBeNull();
  const footer = dialog.querySelector(".dlg-foot");
  expect(footer).not.toBeNull();
  expect(footer!.querySelectorAll("button:not(.d-btn)")).toHaveLength(0);
  if (options.footer !== undefined) {
    expect(footer!.querySelectorAll("button")).toHaveLength(options.footer);
  }
  return dialog;
}

export function button(root: ParentNode, label: string): HTMLButtonElement | undefined {
  return [...root.querySelectorAll<HTMLButtonElement>("button")].find(
    (node) =>
      node.textContent?.trim() === label ||
      node.getAttribute("aria-label") === label ||
      node.title === label,
  );
}

export function control<T extends HTMLElement = HTMLInputElement>(
  root: ParentNode,
  label: string,
): T | null {
  return root.querySelector<T>(`[aria-label="${label}"]`);
}

export function cleanupL3(): void {
  closeAllDialogs();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  document.body.replaceChildren();
}
