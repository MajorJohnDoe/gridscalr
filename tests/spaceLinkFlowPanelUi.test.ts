// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  configureSpaceLinkFlowHost,
  disposeSpaceLinkFlow,
  isSpaceLinkFlowActive,
  spaceLinkFlowCanvasClick,
  startSpaceLinkFlow,
} from "../src/features/spaceLinkFlow";
import {
  openTakeoffWorkspace,
  type TakeoffWorkspaceController,
} from "../src/features/takeoffWorkspace";
import { currentLocale, setLanguagePreference, t } from "../src/i18n";
import type { Project } from "../src/model/types";
import { store } from "../src/state/store";
import {
  area,
  makeWorkspaceProject,
  mountWorkspace,
  room,
  toasts,
} from "./helpers/takeoffWorkspace";

let mounted: TakeoffWorkspaceController | null = null;
let host: HTMLElement | null = null;

function fixture(id = "project_flow_ui") {
  const project = makeWorkspaceProject(id);
  project.spaces = [];
  project.layers.forEach((layer) => {
    layer.items = [];
  });
  const kitchen = room(project, "space_kitchen", "Kitchen");
  return { project, kitchen };
}

function square(offset: number) {
  return [
    { x: offset, y: 0 },
    { x: offset + 100, y: 0 },
    { x: offset + 100, y: 100 },
    { x: offset, y: 100 },
  ];
}

function mountSpaces(project: Project) {
  store.setProject(project, null);
  const workspace = mountWorkspace();
  host = workspace.host;
  mounted = workspace.controller;
  expect(openTakeoffWorkspace({ view: "spaces" })).toBe(true);
}

function panel(): HTMLElement {
  const node = document.querySelector<HTMLElement>(".space-link-flow-panel");
  if (!node) throw new Error("flow panel is not open");
  return node;
}

function candidate(id: string): HTMLButtonElement {
  return panel().querySelector<HTMLButtonElement>(`[data-space-link-candidate="${id}"]`)!;
}

function rowLink(spaceId: string, mode: "link" | "unlink" = "link"): HTMLButtonElement {
  return document.querySelector<HTMLButtonElement>(
    `[data-space-id="${spaceId}"] ${mode === "link" ? ".space-link-action" : ".space-unlink-action"}`,
  )!;
}

afterEach(async () => {
  disposeSpaceLinkFlow();
  configureSpaceLinkFlowHost({});
  mounted?.dispose();
  mounted = null;
  host = null;
  store.closeProject();
  document.body.classList.remove("space-link-flow-active");
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  if (currentLocale() !== "en") await setLanguagePreference("en");
});

describe("space link/unlink flow panel UI", () => {
  it("uses standard dialog hierarchy, fixed footer, distinct close label and valid row markup", () => {
    const { project, kitchen } = fixture();
    const locked = area(project, "item_locked", {
      label: "Locked area",
      locked: true,
      points: square(300),
    });
    area(project, "item_slab", { label: "Slab", points: square(0) });
    mountSpaces(project);
    rowLink(kitchen.id).click();
    const root = panel();
    const header = root.querySelector<HTMLElement>(".space-link-flow-header")!;
    expect(header.querySelector(".space-link-flow-grip")).toBeNull();
    expect(header.querySelector(".space-link-flow-mode")).toBeNull();
    expect(root.querySelector(".space-link-flow-top .space-link-flow-mode")).toBeTruthy();
    const close = root.querySelector<HTMLButtonElement>(".space-link-flow-close")!;
    const cancel = root.querySelector<HTMLButtonElement>(".space-link-flow-cancel")!;
    expect(close.getAttribute("aria-label")).toBe(t("spaceLinkFlow.closeAria"));
    expect(close.title).toBe(t("spaceLinkFlow.closeAria"));
    expect(close.getAttribute("aria-label")).not.toBe(cancel.textContent);
    expect(cancel.textContent).toBe(t("common.cancel"));

    const scroll = root.querySelector<HTMLElement>(".space-link-flow-scroll")!;
    const footer = root.querySelector<HTMLElement>(".space-link-flow-actions")!;
    const actionRow = footer.querySelector<HTMLElement>(".space-link-flow-action-row")!;
    expect(scroll.contains(footer)).toBe(false);
    expect(footer.parentElement).toBe(root.querySelector(".space-link-flow-body"));
    const buttons = [...actionRow.querySelectorAll<HTMLButtonElement>("button")];
    expect(buttons.map((button) => button.className)).toEqual([
      "d-btn is-ghost space-link-flow-cancel",
      "d-btn space-link-flow-confirm is-primary",
    ]);
    expect(buttons[1].disabled).toBe(true);
    expect(footer.querySelector("#space-link-flow-confirm-reason")?.textContent).toBe(
      t("spaceLinkFlow.reason.select"),
    );
    expect(buttons[1].getAttribute("aria-describedby")).toBe("space-link-flow-confirm-reason");

    const candidates = [...root.querySelectorAll<HTMLButtonElement>(".space-link-flow-candidate")];
    expect(candidates.map((button) => button.dataset.spaceLinkCandidate)).toEqual([
      "item_slab",
      "item_locked",
    ]);
    expect(root.querySelector(".space-link-flow-group-title")?.textContent).toBe(
      t("spaceLinkFlow.unavailableTitle", { count: 1 }),
    );
    expect(candidate(locked.id).disabled).toBe(true);
    for (const button of candidates) {
      expect(button.querySelector("div, p, ul, ol, li, section")).toBeNull();
      for (const child of button.querySelectorAll("*")) {
        expect([
          "SPAN",
          "SVG",
          "PATH",
          "CIRCLE",
          "LINE",
          "RECT",
          "POLYGON",
          "POLYLINE",
          "ELLIPSE",
          "G",
        ]).toContain(child.tagName.toUpperCase());
      }
    }
  });

  it("keeps the footer outside the scroll area and preserves scroll and focused row visibility", () => {
    const { project, kitchen } = fixture();
    for (let index = 0; index < 26; index += 1) {
      area(project, `item_many_${index}`, {
        label: `Many measurement ${index}`,
        points: square(index * 110),
      });
    }
    mountSpaces(project);
    rowLink(kitchen.id).click();
    const root = panel();
    const scroll = root.querySelector<HTMLElement>(".space-link-flow-scroll")!;
    const descriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollIntoView");
    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      writable: true,
      value: scrollIntoView,
    });
    try {
      scroll.scrollTop = 180;
      const last = candidate("item_many_25");
      last.focus();
      last.click();
      expect(scroll.scrollTop).toBe(180);
      expect(candidate("item_many_25")).not.toBe(last);
      expect(document.activeElement).toBe(candidate("item_many_25"));
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
      expect(root.querySelectorAll(".space-link-flow-selected-row")).toHaveLength(1);
      expect(root.querySelector(".space-link-flow-actions")).toBeTruthy();
      expect(root.querySelector(".space-link-flow-confirm")?.hasAttribute("disabled")).toBe(false);
    } finally {
      if (descriptor) Object.defineProperty(HTMLElement.prototype, "scrollIntoView", descriptor);
      else delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
    }
  });

  it("relabels persistent nodes and notices when the language changes while open", async () => {
    const { project, kitchen } = fixture();
    const locked = area(project, "item_locked", {
      label: "Locked area",
      locked: true,
      points: square(300),
    });
    area(project, "item_slab", { label: "Slab", points: square(0) });
    mountSpaces(project);
    rowLink(kitchen.id).click();
    const root = panel();
    const title = root.querySelector<HTMLElement>("#space-link-flow-title")!;
    const close = root.querySelector<HTMLButtonElement>(".space-link-flow-close")!;
    const live = root.querySelector<HTMLElement>(".space-link-flow-live")!;
    const confirm = root.querySelector<HTMLButtonElement>(".space-link-flow-confirm")!;
    const cancel = root.querySelector<HTMLButtonElement>(".space-link-flow-cancel")!;
    const instruction = root.querySelector<HTMLElement>(".space-link-flow-instruction")!;
    const hint = root.querySelector<HTMLElement>(".space-link-flow-hint")!;
    const lockedTextEn = candidate(locked.id).querySelector(
      ".space-link-flow-row-reason",
    )?.textContent;
    expect(lockedTextEn).toBe(t("spaceLinkFlow.reason.locked"));
    spaceLinkFlowCanvasClick({ x: 2000, y: 2000 });
    expect(live.textContent).toBe(t("spaceLinkFlow.notice.empty"));

    await setLanguagePreference("sv");
    expect(panel()).toBe(root);
    expect(title.textContent).toBe(t("spaceLinkFlow.titleLink", { name: "Kitchen" }));
    expect(close.getAttribute("aria-label")).toBe(t("spaceLinkFlow.closeAria"));
    expect(live.textContent).toBe(t("spaceLinkFlow.notice.empty"));
    expect(instruction.textContent).toBe(t("spaceLinkFlow.instructionLink"));
    expect(hint.textContent).toBe(t("spaceLinkFlow.keyboardHint"));
    expect(confirm.textContent).toBe(t("spaceLinkFlow.confirmLink"));
    expect(cancel.textContent).toBe(t("common.cancel"));
    expect(root.querySelector(".space-link-flow-mode")?.textContent).toBe(
      t("spaceLinkFlow.legendLink"),
    );
    const lockedTextSv = candidate(locked.id).querySelector(
      ".space-link-flow-row-reason",
    )?.textContent;
    expect(lockedTextSv).toBe(t("spaceLinkFlow.reason.locked"));
    expect(lockedTextSv).not.toBe(lockedTextEn);
  });

  it("explains the unlink no-eligible state and closes with X unchanged", () => {
    const { project, kitchen } = fixture();
    area(project, "item_slab", { label: "Slab", points: square(0) });
    mountSpaces(project);
    expect(startSpaceLinkFlow(kitchen.id, "unlink")).toBe(true);
    expect(panel().querySelector(".space-link-flow-no-eligible")?.textContent).toBe(
      t("spaceLinkFlow.noEligibleUnlink"),
    );
    expect(
      panel().querySelector(".space-link-flow-confirm")?.classList.contains("is-solid-danger"),
    ).toBe(true);
    expect(panel().querySelector(".space-link-flow-confirm-reason")?.textContent).toBe(
      t("spaceLinkFlow.reason.noEligibleUnlink"),
    );
    panel().querySelector<HTMLButtonElement>(".space-link-flow-close")!.click();
    expect(isSpaceLinkFlowActive()).toBe(false);
    expect(toasts()).toHaveLength(0);
    expect(host!.hidden).toBe(false);
    expect(
      document.querySelector(`[data-space-id="${kitchen.id}"]`)?.getAttribute("aria-selected"),
    ).toBe("true");
  });

  it("shows the unlink danger confirm and restores the previous tool from the X close", () => {
    const { project, kitchen } = fixture();
    const linked = area(project, "item_linked", { label: "Linked", points: square(0) });
    linked.spaceId = kitchen.id;
    mountSpaces(project);
    store.setTool("pan");
    const before = { revision: store.revision, json: JSON.stringify(store.project) };
    rowLink(kitchen.id, "unlink").click();
    expect(
      panel().querySelector(".space-link-flow-confirm")?.classList.contains("is-solid-danger"),
    ).toBe(true);
    expect(panel().querySelector(".space-link-flow-cancel")?.classList.contains("is-ghost")).toBe(
      true,
    );
    panel().querySelector<HTMLButtonElement>(".space-link-flow-close")!.click();
    expect(isSpaceLinkFlowActive()).toBe(false);
    expect(store.ui.activeTool).toBe("pan");
    expect({ revision: store.revision, json: JSON.stringify(store.project) }).toEqual(before);
    expect(toasts()).toHaveLength(0);
    expect(
      document.querySelector(`[data-space-id="${kitchen.id}"]`)?.getAttribute("aria-selected"),
    ).toBe("true");
    expect(document.activeElement).toBe(
      document.querySelector(`[data-space-id="${kitchen.id}"] .space-unlink-action`),
    );
  });
});
