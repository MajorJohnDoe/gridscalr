// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isSpaceLinkFlowActive,
  spaceLinkFlowCanvasClick,
  startSpaceLinkFlow,
} from "../src/features/spaceLinkFlow";
import { currentLocale, setLanguagePreference, t } from "../src/i18n";
import type { Project } from "../src/model/types";
import { store } from "../src/state/store";
import { toast } from "../src/ui/toast";
import {
  cleanupFlowTest,
  flowCandidate,
  flowPanel,
  flowRowAction,
  flowSquare,
  mountFlowSpaces,
} from "./helpers/spaceLinkFlow";
import { area, makeWorkspaceProject, room, toasts } from "./helpers/takeoffWorkspace";

function fixture(id = "project_flow_ui") {
  const project = makeWorkspaceProject(id);
  project.spaces = [];
  project.layers.forEach((layer) => {
    layer.items = [];
  });
  const kitchen = room(project, "space_kitchen", "Kitchen");
  return { project, kitchen };
}

function mountSpaces(project: Project) {
  return mountFlowSpaces(project);
}

afterEach(async () => {
  vi.restoreAllMocks();
  cleanupFlowTest();
  if (currentLocale() !== "en") await setLanguagePreference("en");
});

describe("space link/unlink flow panel UI", () => {
  it("uses standard dialog hierarchy, fixed footer, distinct close label and valid row markup", () => {
    const { project, kitchen } = fixture();
    const locked = area(project, "item_locked", {
      label: "Locked area",
      locked: true,
      points: flowSquare(300),
    });
    area(project, "item_slab", { label: "Slab", points: flowSquare(0) });
    mountSpaces(project);
    toast("Stale notice", "info");
    expect(document.querySelectorAll(".toast")).toHaveLength(1);
    flowRowAction(kitchen.id, "link").click();
    expect(document.querySelectorAll(".toast")).toHaveLength(0);
    const root = flowPanel();
    const heading = root.querySelector<HTMLElement>("#space-link-flow-title")!;
    expect(heading.tagName).toBe("H2");
    const sectionHeadings = [
      ...root.querySelectorAll<HTMLElement>(".space-link-flow-section-title"),
    ];
    expect(sectionHeadings.map((entry) => entry.tagName)).toEqual(["H3", "H3"]);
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
    const groupHeading = root.querySelector<HTMLElement>(".space-link-flow-group-title");
    expect(groupHeading?.tagName).toBe("H4");
    expect(groupHeading?.textContent).toBe(t("spaceLinkFlow.unavailableTitle", { count: 1 }));
    expect(flowCandidate(locked.id)!.disabled).toBe(true);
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
        points: flowSquare(index * 110),
      });
    }
    mountSpaces(project);
    flowRowAction(kitchen.id, "link").click();
    const root = flowPanel();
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
      const last = flowCandidate("item_many_25")!;
      last.focus();
      last.click();
      expect(scroll.scrollTop).toBe(180);
      expect(flowCandidate("item_many_25")).not.toBe(last);
      expect(document.activeElement).toBe(flowCandidate("item_many_25"));
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
      expect(root.querySelectorAll(".space-link-flow-selected-row")).toHaveLength(1);
      const remove = root.querySelector<HTMLButtonElement>(".space-link-flow-remove")!;
      expect(remove.getAttribute("aria-label")).toBe(
        t("spaceLinkFlow.removeAria", { label: "Many measurement 25" }),
      );
      expect(remove.title).toBe(remove.getAttribute("aria-label"));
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
      points: flowSquare(300),
    });
    area(project, "item_slab", { label: "Slab", points: flowSquare(0) });
    mountSpaces(project);
    flowRowAction(kitchen.id, "link").click();
    const root = flowPanel();
    const title = root.querySelector<HTMLElement>("#space-link-flow-title")!;
    const close = root.querySelector<HTMLButtonElement>(".space-link-flow-close")!;
    const live = root.querySelector<HTMLElement>(".space-link-flow-live")!;
    const confirm = root.querySelector<HTMLButtonElement>(".space-link-flow-confirm")!;
    const cancel = root.querySelector<HTMLButtonElement>(".space-link-flow-cancel")!;
    const instruction = root.querySelector<HTMLElement>(".space-link-flow-instruction")!;
    const hint = root.querySelector<HTMLElement>(".space-link-flow-hint")!;
    const lockedTextEn = flowCandidate(locked.id)!.querySelector(
      ".space-link-flow-row-reason",
    )?.textContent;
    expect(lockedTextEn).toBe(t("spaceLinkFlow.reason.locked"));
    spaceLinkFlowCanvasClick({ x: 2000, y: 2000 });
    expect(live.textContent).toBe(t("spaceLinkFlow.notice.empty"));

    await setLanguagePreference("sv");
    expect(flowPanel()).toBe(root);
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
    const lockedTextSv = flowCandidate(locked.id)!.querySelector(
      ".space-link-flow-row-reason",
    )?.textContent;
    expect(lockedTextSv).toBe(t("spaceLinkFlow.reason.locked"));
    expect(lockedTextSv).not.toBe(lockedTextEn);
  });

  it("switches between touch and desktop hints on coarse-pointer changes and language relabel", async () => {
    const { project, kitchen } = fixture();
    area(project, "item_slab", { label: "Slab", points: flowSquare(0) });
    mountSpaces(project);
    const original = Object.getOwnPropertyDescriptor(window, "matchMedia");
    let coarse = true;
    const listeners: Array<() => void> = [];
    const removeSpy = vi.fn();
    const fireChange = () => {
      for (const listener of listeners) listener();
    };
    const query = {
      get matches() {
        return coarse;
      },
      media: "(pointer: coarse)",
      addEventListener: (_type: string, callback: () => void) => {
        listeners.push(callback);
      },
      removeEventListener: removeSpy,
    } as unknown as MediaQueryList;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn(() => query),
    });
    try {
      flowRowAction(kitchen.id, "link").click();
      const hint = () => flowPanel().querySelector<HTMLElement>(".space-link-flow-hint")!;
      expect(hint().textContent).toBe(t("spaceLinkFlow.touchHint"));
      expect(hint().textContent).not.toBe(t("spaceLinkFlow.keyboardHint"));
      expect(hint().textContent).toMatch(/Tap measurements to select/);
      expect(hint().textContent).not.toMatch(/Esc|Ctrl\/Cmd/);
      coarse = false;
      fireChange();
      expect(hint().textContent).toBe(t("spaceLinkFlow.keyboardHint"));
      expect(hint().textContent).toMatch(/Esc/);
      expect(hint().textContent).toMatch(/Ctrl\/Cmd/);
      await setLanguagePreference("sv");
      expect(hint().textContent).toBe(t("spaceLinkFlow.keyboardHint"));
      coarse = true;
      fireChange();
      expect(hint().textContent).toBe(t("spaceLinkFlow.touchHint"));
      expect(hint().textContent).toMatch(/tvåfingersdrag/);
      expect(hint().textContent).not.toMatch(/Esc/);
      flowPanel().querySelector<HTMLButtonElement>(".space-link-flow-cancel")!.click();
      expect(removeSpy).toHaveBeenCalledWith("change", listeners[0]);
    } finally {
      if (original) Object.defineProperty(window, "matchMedia", original);
      else delete (window as Partial<Window>).matchMedia;
    }
  });

  it("uses plus for link candidates, minus for unlink candidates and check when selected", () => {
    const { project, kitchen } = fixture();
    const slab = area(project, "item_slab", { label: "Slab", points: flowSquare(0) });
    const linked = area(project, "item_linked", { label: "Linked", points: flowSquare(150) });
    linked.spaceId = kitchen.id;
    mountSpaces(project);
    flowRowAction(kitchen.id, "link").click();
    const rowIcon = (id: string) =>
      flowCandidate(id)!
        .querySelector<HTMLElement>(".space-link-flow-row-icon svg path")!
        .getAttribute("d");
    expect(rowIcon(slab.id)).toBe("M12 5v14M5 12h14");
    flowCandidate(slab.id)!.click();
    expect(rowIcon(slab.id)).toBe("m4 12 5 5L20 6");
    flowPanel().querySelector<HTMLButtonElement>(".space-link-flow-cancel")!.click();

    flowRowAction(kitchen.id, "unlink").click();
    expect(flowPanel().dataset.mode).toBe("unlink");
    for (const id of [linked.id, slab.id]) {
      expect(rowIcon(id)).toBe("M5 12h14");
    }
    flowCandidate(linked.id)!.click();
    expect(rowIcon(linked.id)).toBe("m4 12 5 5L20 6");
  });

  it("explains the unlink no-eligible state and closes with X unchanged", () => {
    const { project, kitchen } = fixture();
    area(project, "item_slab", { label: "Slab", points: flowSquare(0) });
    const { host } = mountSpaces(project);
    expect(startSpaceLinkFlow(kitchen.id, "unlink")).toBe(true);
    const root = flowPanel();
    const bodyReason = root.querySelector<HTMLElement>("#space-link-flow-body-reason");
    expect(bodyReason?.textContent).toBe(t("spaceLinkFlow.noEligibleUnlink"));
    expect(root.querySelector(".space-link-flow-no-eligible")).toBe(bodyReason);
    expect(root.querySelectorAll("#space-link-flow-body-reason")).toHaveLength(1);
    const footerReason = root.querySelector<HTMLElement>("#space-link-flow-confirm-reason");
    expect(footerReason?.hidden).toBe(true);
    expect(footerReason?.textContent).toBe("");
    const confirm = root.querySelector<HTMLButtonElement>(".space-link-flow-confirm")!;
    expect(confirm.classList.contains("is-solid-danger")).toBe(true);
    expect(confirm.disabled).toBe(true);
    expect(confirm.getAttribute("aria-describedby")).toBe("space-link-flow-body-reason");
    root.querySelector<HTMLButtonElement>(".space-link-flow-close")!.click();
    expect(isSpaceLinkFlowActive()).toBe(false);
    expect(toasts()).toHaveLength(0);
    expect(host.hidden).toBe(false);
    expect(
      document.querySelector(`[data-space-id="${kitchen.id}"]`)?.getAttribute("aria-selected"),
    ).toBe("true");
  });

  it("shows the unlink danger confirm and restores the previous tool from the X close", () => {
    const { project, kitchen } = fixture();
    const linked = area(project, "item_linked", { label: "Linked", points: flowSquare(0) });
    linked.spaceId = kitchen.id;
    mountSpaces(project);
    store.setTool("pan");
    const before = { revision: store.revision, json: JSON.stringify(store.project) };
    flowRowAction(kitchen.id, "unlink").click();
    expect(
      flowPanel().querySelector(".space-link-flow-confirm")?.classList.contains("is-solid-danger"),
    ).toBe(true);
    expect(
      flowPanel().querySelector(".space-link-flow-cancel")?.classList.contains("is-ghost"),
    ).toBe(true);
    flowPanel().querySelector<HTMLButtonElement>(".space-link-flow-close")!.click();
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
