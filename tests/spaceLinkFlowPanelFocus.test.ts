// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { t } from "../src/i18n";
import { removeItem } from "../src/model/layers";
import { store } from "../src/state/store";
import {
  cleanupFlowTest,
  clickFlowCandidate,
  flowCandidate,
  flowFixture,
  flowPanel,
  flowRowAction,
  flowSquare,
  mountFlowSpaces,
} from "./helpers/spaceLinkFlow";
import { area } from "./helpers/takeoffWorkspace";

afterEach(() => {
  cleanupFlowTest();
});

function removeLabel(label: string): HTMLButtonElement {
  return flowPanel().querySelector<HTMLButtonElement>(
    `[aria-label="${t("spaceLinkFlow.removeAria", { label })}"]`,
  )!;
}

describe("space link/unlink flow focus after removing selected rows", () => {
  it("moves focus to the surviving next/previous remove, then matching candidate toggle without scrolling", () => {
    const { project, kitchen, slab, second } = flowFixture("project_flow_focus");
    const third = area(project, "item_third", { label: "Third", points: flowSquare(300) });
    mountFlowSpaces(project);
    flowRowAction(kitchen.id, "link").click();
    const descriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollIntoView");
    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      writable: true,
      value: scrollIntoView,
    });
    try {
      clickFlowCandidate(slab.id);
      clickFlowCandidate(second.id);
      clickFlowCandidate(third.id);
      const root = flowPanel();
      const scroll = root.querySelector<HTMLElement>(".space-link-flow-scroll")!;
      scroll.scrollTop = 120;
      removeLabel("Second").focus();
      removeLabel("Second").click();
      expect(flowPanel().querySelectorAll(".space-link-flow-selected-row")).toHaveLength(2);
      expect(scroll.scrollTop).toBe(120);
      expect(document.activeElement).toBe(removeLabel("Third"));

      removeLabel("Third").click();
      expect(flowPanel().querySelectorAll(".space-link-flow-selected-row")).toHaveLength(1);
      expect(scroll.scrollTop).toBe(120);
      expect(document.activeElement).toBe(removeLabel("Slab"));

      removeLabel("Slab").click();
      expect(flowPanel().querySelectorAll(".space-link-flow-selected-row")).toHaveLength(0);
      expect(scroll.scrollTop).toBe(120);
      expect(document.activeElement).toBe(flowCandidate(slab.id));
      expect(flowCandidate(slab.id)!.getAttribute("aria-pressed")).toBe("false");
      expect(flowCandidate(second.id)!.getAttribute("aria-pressed")).toBe("false");
      expect(scrollIntoView).toHaveBeenCalled();
    } finally {
      if (descriptor) Object.defineProperty(HTMLElement.prototype, "scrollIntoView", descriptor);
      else delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
    }
  });

  it("falls back to the close button when a stale selected row has no toggle or confirm", () => {
    const { project, kitchen, slab } = flowFixture("project_flow_focus_stale");
    mountFlowSpaces(project);
    flowRowAction(kitchen.id, "link").click();
    clickFlowCandidate(slab.id);
    store.mutate((current) => {
      const layer = current.layers.find((entry) => entry.kind === "measure")!;
      removeItem(current, layer.id, slab.id);
    }, "change");
    const remove = flowPanel().querySelector<HTMLButtonElement>(
      `[aria-label="${t("spaceLinkFlow.removeAria", { label: slab.id })}"]`,
    )!;
    remove.focus();
    remove.click();
    expect(flowPanel().querySelector(".space-link-flow-confirm")!.hasAttribute("disabled")).toBe(
      true,
    );
    expect(document.activeElement).toBe(flowPanel().querySelector(".space-link-flow-close"));
  });
});
