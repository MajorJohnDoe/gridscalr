// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { closeHelpTip, helpTip, isHelpTipOpen, placeHelpTip } from "../src/features/helpTip";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { closeActiveModal } from "../src/ui/dialogs";
import { store } from "../src/state/store";
import { createProject, defaultDocument } from "../src/model/layers";
import type { Project } from "../src/model/types";
import { withTestPageIds } from "./helpers/pages";
import {
  mountWorkspace,
  sectionButton,
  tws,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";
import en from "../src/i18n/locales/en.json";
import sv from "../src/i18n/locales/sv.json";

const root = resolve(__dirname, "..");

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

function triggerIn(container: HTMLElement, ariaLabel: string): HTMLButtonElement {
  const node = [...container.querySelectorAll<HTMLButtonElement>(".help-tip-trigger")].find(
    (entry) => entry.getAttribute("aria-label") === ariaLabel,
  );
  if (!node) throw new Error(`missing help tip ${ariaLabel}`);
  return node;
}

function openPopup(): HTMLElement {
  const node = document.querySelector<HTMLElement>("body > .help-tip-popup");
  if (!node) throw new Error("no help-tip popup is open");
  return node;
}

function nextTick(): Promise<void> {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, 0));
}

let mounted: MountedWorkspace | null = null;

afterEach(() => {
  closeHelpTip();
  closeActiveModal();
  mounted?.controller.dispose();
  mounted = null;
  store.setReadOnly(false);
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  store.closeProject();
});

describe("help tip placement", () => {
  const trigger = { left: 100, top: 100, right: 124, bottom: 124, width: 24, height: 24 };

  it("sits below the trigger when the space fits", () => {
    expect(placeHelpTip(trigger, { width: 200, height: 80 }, { width: 800, height: 600 })).toEqual({
      left: 100,
      top: 130,
      placement: "below",
    });
  });

  it("flips above when below would leave the viewport", () => {
    const nearBottom = { ...trigger, top: 560, bottom: 584 };
    expect(
      placeHelpTip(nearBottom, { width: 200, height: 80 }, { width: 800, height: 600 }),
    ).toEqual({
      left: 100,
      top: 474,
      placement: "above",
    });
  });

  it("clamps both axes inside the viewport at the right and bottom edges", () => {
    const corner = { left: 790, top: 340, right: 814, bottom: 364, width: 24, height: 24 };
    const placed = placeHelpTip(corner, { width: 200, height: 300 }, { width: 800, height: 400 });
    expect(placed.left).toBe(800 - 200 - 8);
    expect(placed.top).toBeGreaterThanOrEqual(8);
    expect(placed.top + 300).toBeLessThanOrEqual(400 - 8);
  });

  it("keeps the top-left at the margin when the popup is larger than the viewport", () => {
    const placed = placeHelpTip(trigger, { width: 900, height: 900 }, { width: 320, height: 240 });
    expect(placed.left).toBe(8);
    expect(placed.top).toBe(8);
  });
});

describe("help tip control", () => {
  it("opens on hover and keyboard focus, closes on leave and blur, portalled to the body", () => {
    const host = document.createElement("div");
    host.append(helpTip("Waste (%)", "Adds a percentage to the net quantity."));
    document.body.append(host);
    const trigger = triggerIn(host, "Help: Waste (%)");

    expect(trigger.type).toBe("button");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(isHelpTipOpen()).toBe(false);

    trigger.dispatchEvent(new Event("mouseenter"));
    const popup = openPopup();
    expect(popup.getAttribute("role")).toBe("tooltip");
    expect(popup.textContent).toBe("Adds a percentage to the net quantity.");
    // Portalled: a dialog scroll region can never clip it.
    expect(popup.parentElement).toBe(document.body);
    expect(host.contains(popup)).toBe(false);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(trigger.getAttribute("aria-describedby")).toBe(popup.id);

    trigger.dispatchEvent(new Event("mouseleave"));
    expect(isHelpTipOpen()).toBe(false);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.hasAttribute("aria-describedby")).toBe(false);

    trigger.focus();
    expect(isHelpTipOpen()).toBe(true);
    trigger.blur();
    expect(isHelpTipOpen()).toBe(false);
  });

  it("pins on click/tap, survives leave and blur, toggles off on the next click", () => {
    const host = document.createElement("div");
    host.append(helpTip("Round up", "Rounded up to a multiple of this step."));
    document.body.append(host);
    const trigger = triggerIn(host, "Help: Round up");

    trigger.focus();
    trigger.click();
    expect(isHelpTipOpen()).toBe(true);
    trigger.dispatchEvent(new Event("mouseleave"));
    trigger.blur();
    expect(isHelpTipOpen()).toBe(true);

    trigger.click();
    expect(isHelpTipOpen()).toBe(false);
  });

  it("keeps only one popup open at a time", () => {
    const host = document.createElement("div");
    host.append(helpTip("One", "First explanation."), helpTip("Two", "Second explanation."));
    document.body.append(host);
    const [first, second] = [...host.querySelectorAll<HTMLButtonElement>(".help-tip-trigger")];

    first.dispatchEvent(new Event("mouseenter"));
    expect(openPopup().textContent).toBe("First explanation.");
    second.dispatchEvent(new Event("mouseenter"));
    expect(document.querySelectorAll(".help-tip-popup")).toHaveLength(1);
    expect(openPopup().textContent).toBe("Second explanation.");
    expect(first.getAttribute("aria-expanded")).toBe("false");
  });

  it("dismisses with Escape through the transient registry and returns focus", () => {
    const host = document.createElement("div");
    host.append(helpTip("Fed by", "Only ticked objects count."));
    document.body.append(host);
    const trigger = triggerIn(host, "Help: Fed by");

    trigger.focus();
    expect(isHelpTipOpen()).toBe(true);
    trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(isHelpTipOpen()).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });

  it("closes a hover-opened unfocused tip on the first Escape without stealing focus", () => {
    const host = document.createElement("div");
    const elsewhere = document.createElement("input");
    host.append(helpTip("Waste (%)", "Adds a percentage to the net quantity."), elsewhere);
    document.body.append(host);
    const trigger = triggerIn(host, "Help: Waste (%)");

    elsewhere.focus();
    trigger.dispatchEvent(new Event("mouseenter"));
    expect(isHelpTipOpen()).toBe(true);
    expect(document.activeElement).toBe(elsewhere);

    elsewhere.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(isHelpTipOpen()).toBe(false);
    // No focus steal to the hovered trigger, and no reopen from any
    // synthetic focus: the first Escape fully closes the tip.
    expect(document.activeElement).toBe(elsewhere);
    expect(document.querySelector(".help-tip-popup")).toBeNull();
  });

  it("closes when its trigger leaves the document (lens rebuild)", async () => {
    const host = document.createElement("div");
    host.append(helpTip("Source", "The category or count type counted."));
    document.body.append(host);
    const trigger = triggerIn(host, "Help: Source");

    trigger.dispatchEvent(new Event("mouseenter"));
    expect(isHelpTipOpen()).toBe(true);
    host.remove();
    await nextTick();
    expect(isHelpTipOpen()).toBe(false);
    expect(document.querySelector(".help-tip-popup")).toBeNull();
  });

  it("keeps a 24 px trigger and a fixed popup in CSS", () => {
    const css = readFileSync(resolve(root, "src/styles/helpTip.css"), "utf8");
    const triggerBlock = /\.help-tip-trigger\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(triggerBlock).toContain("min-width: 24px");
    expect(triggerBlock).toContain("min-height: 24px");
    const popupBlock = /\.help-tip-popup\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(popupBlock).toContain("position: fixed");
    expect(popupBlock).toContain("max-width: min(280px");
  });
});

describe("help tip copy", () => {
  const helpKeys = [
    "helpTip.triggerAria",
    "takeoffDialog.help.defaultCategory",
    "takeoffDialog.help.waste",
    "takeoffDialog.help.roundUp",
    "takeoffDialog.help.objects",
    "takeoffDialog.help.measuredGroup",
    "takeoffDialog.help.countedGroup",
    "takeoffDialog.help.visible",
    "takeoffDialog.help.fedBy",
    "takeoffDialog.help.customName",
    "takeoffDialog.help.customKind",
    "takeoffDialog.help.customSource",
    "takeoffDialog.help.trace",
    "takeoffDialog.help.gross",
    "takeoffDialog.help.deduct",
    "takeoffDialog.help.wasteColumn",
    "takeoffDialog.help.orderColumn",
  ] as const;

  it("exists complete and localized in both catalogs", () => {
    for (const key of helpKeys) {
      expect(en[key as keyof typeof en], `en ${key}`).toBeTruthy();
      expect(sv[key as keyof typeof sv], `sv ${key}`).toBeTruthy();
      expect(sv[key as keyof typeof sv]).not.toBe(en[key as keyof typeof en]);
    }
    expect(en["helpTip.triggerAria"]).toContain("{topic}");
    expect(sv["helpTip.triggerAria"]).toContain("{topic}");
    // The Objects help tip states what can be reordered/deleted without
    // promising that every row can be reordered or that built-ins can go.
    expect(en["takeoffDialog.help.objects"]).not.toContain("Each row can be");
    expect(en["takeoffDialog.help.objects"]).toContain("built-in count types cannot");
    expect(sv["takeoffDialog.help.objects"]).not.toContain("Varje rad kan");
    expect(sv["takeoffDialog.help.objects"]).toContain("inbyggda antalstyper kan inte");
  });
});

describe("help tips in workspace Definitioner", () => {
  it("renders on the essential Objects and Nyckeltal controls and opens there", async () => {
    const project = makeProject();
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "definitions", section: "objects" });
    const root = tws(mounted.host);
    const objects = root.querySelector<HTMLElement>(".takeoff-objects");
    if (!objects) throw new Error("Objects section did not mount");

    triggerIn(objects, "Help: Objects");
    triggerIn(objects, "Help: Default category");
    const waste = triggerIn(objects, "Help: Waste (%)");
    triggerIn(objects, "Help: Round up");
    triggerIn(objects, "Help: Measured objects");
    triggerIn(objects, "Help: Counted objects");

    waste.focus();
    expect(openPopup().textContent).toContain("Adds a percentage to the net quantity");
    closeHelpTip();

    sectionButton(mounted.host, "cards").click();
    const cards = tws(mounted.host).querySelector<HTMLElement>(".takeoff-cards");
    if (!cards) throw new Error("Nyckeltal section did not mount");
    triggerIn(cards, "Help: Show key figure");
    triggerIn(cards, "Help: Fed by");
    triggerIn(cards, "Help: Name");
    triggerIn(cards, "Help: Kind");
    triggerIn(cards, "Help: Source");
    await nextTick();
  });
});
