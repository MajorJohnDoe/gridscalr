// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { transientOverlayCount } from "../src/features/transientOverlay";
import { currentLocale, setLanguagePreference, t } from "../src/i18n";
import { store } from "../src/state/store";
import {
  makeWorkspaceProject,
  mountWorkspace,
  nextFrame,
  sectionButton,
  tab,
  tws,
  type MountedWorkspace,
} from "./helpers/takeoffWorkspace";
class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

let mounted: MountedWorkspace | null = null;
afterEach(async () => {
  mounted?.controller.dispose();
  mounted = null;
  store.setReadOnly(false);
  store.closeProject();
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  if (currentLocale() !== "en") await setLanguagePreference("en");
});
describe("takeoff workspace shell polish", () => {
  it("opens help as a transient dialog, closes on Escape/outside/link and writes nothing", () => {
    const project = makeWorkspaceProject();
    store.setProject(project, null);
    const revision = store.revision;
    mounted = mountWorkspace();
    openTakeoffWorkspace();
    const root = tws(mounted.host);
    const helpButton = root.querySelector<HTMLButtonElement>(".tws-help-btn")!;
    const popover = root.querySelector<HTMLElement>("#tws-help-popover")!;
    expect(helpButton.getAttribute("aria-controls")).toBe("tws-help-popover");
    expect(helpButton.getAttribute("aria-expanded")).toBe("false");
    expect(popover.hidden).toBe(true);
    helpButton.click();
    expect(popover.hidden).toBe(false);
    expect(helpButton.getAttribute("aria-expanded")).toBe("true");
    expect(transientOverlayCount()).toBeGreaterThan(0);
    expect(popover.querySelectorAll(".tws-help-item")).toHaveLength(5);
    expect(popover.textContent).toContain(t("takeoffWorkspace.help.schedules"));
    expect(popover.textContent).toContain(t("takeoffWorkspace.help.order"));
    expect(popover.textContent).toContain(t("takeoffWorkspace.help.spaces"));
    expect(popover.textContent).toContain(t("takeoffWorkspace.help.definitions"));
    expect(popover.textContent).toContain(t("takeoffWorkspace.help.rowTraceText"));
    const link = popover.querySelector<HTMLButtonElement>(".tws-help-link")!;
    expect(document.activeElement).toBe(link);
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
    expect(popover.hidden).toBe(true);
    expect(document.activeElement).toBe(helpButton);
    expect(transientOverlayCount()).toBe(0);
    helpButton.click();
    link.click();
    expect(popover.hidden).toBe(true);
    expect(tab(mounted.host, "definitions").getAttribute("aria-selected")).toBe("true");
    expect(sectionButton(mounted.host, "objects").getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(root.querySelector<HTMLElement>(".takeoff-objects h3"));
    helpButton.click();
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true, cancelable: true }));
    expect(popover.hidden).toBe(true);
    expect(store.revision).toBe(revision);
    helpButton.click();
    mounted.controller.dispose();
    mounted = null;
    expect(transientOverlayCount()).toBe(0);
  });
  it("applies deep-link row/control focus, pulse and heading fallback", async () => {
    const project = makeWorkspaceProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({
      view: "definitions",
      section: "objects",
      focusId: wall.id,
      pulse: true,
    });
    const root = tws(mounted.host);
    await nextFrame();
    expect(root.querySelector<HTMLElement>(`[data-edit-for="${wall.id}"]`)?.hidden).toBe(false);
    expect((document.activeElement as HTMLElement).dataset.objectControl).toBe("name");
    const row = () => root.querySelector<HTMLElement>(`[data-object-id="${wall.id}"]`);
    expect(row()?.classList.contains("defs-attention")).toBe(true);
    openTakeoffWorkspace({
      view: "definitions",
      section: "objects",
      focusId: wall.id,
      focusControl: "row",
    });
    await nextFrame();
    expect(document.activeElement).toBe(row());
    expect(root.querySelector<HTMLElement>(`[data-edit-for="${wall.id}"]`)?.hidden ?? true).toBe(
      true,
    );
    expect(row()?.classList.contains("defs-attention")).toBe(false);
    openTakeoffWorkspace({ view: "definitions", section: "cards", focusId: "doors", pulse: true });
    await nextFrame();
    expect((document.activeElement as HTMLElement).dataset.cardId).toBe("doors");
    openTakeoffWorkspace({
      view: "definitions",
      section: "fields",
      focusControl: "manageFields",
      pulse: true,
    });
    const manage = root.querySelector<HTMLButtonElement>(".takeoff-fields .d-btn.is-primary")!;
    expect(document.activeElement).toBe(manage);
    expect(manage.classList.contains("defs-attention")).toBe(true);
    openTakeoffWorkspace({ view: "definitions", section: "fields", focusControl: "customFields" });
    expect(document.activeElement).toBe(root.querySelector<HTMLElement>(".takeoff-fields h3"));
    openTakeoffWorkspace({ view: "order", focusId: "missing", pulse: true });
    const heading = root.querySelector<HTMLElement>('[data-tws-view-heading="order"]')!;
    expect(document.activeElement).toBe(heading);
    expect(heading.classList.contains("defs-attention")).toBe(true);
    store.setReadOnly(true);
    openTakeoffWorkspace({
      view: "definitions",
      section: "fields",
      focusControl: "manageFields",
      pulse: true,
    });
    const fieldsHeading = root.querySelector<HTMLElement>(".takeoff-fields h3")!;
    expect(document.activeElement).toBe(fieldsHeading);
    expect(fieldsHeading.classList.contains("defs-attention")).toBe(true);
    mounted.controller.dispose();
    mounted = null;
    expect(fieldsHeading.classList.contains("defs-attention")).toBe(false);
  });
  it("shows the view-only note under the tabs and live-repaints when read-only changes", () => {
    const project = makeWorkspaceProject();
    store.setProject(project, null);
    store.setReadOnly(true);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "definitions", section: "objects" });
    const root = tws(mounted.host);
    const host = root.querySelector<HTMLElement>(".tws-viewonly")!;
    const note = host.querySelector<HTMLElement>(".view-only-note")!;
    expect(root.querySelector(".tws-tabs")?.nextElementSibling).toBe(host);
    expect(note.id).toBeTruthy();
    expect(note.textContent).toBe(t("viewOnly.panelNote"));
    expect(document.querySelectorAll(".toast-stack *")).toHaveLength(0);
    expect(root.querySelector<HTMLButtonElement>(".tws-back")!.disabled).toBe(false);
    store.setReadOnly(false);
    expect(host.hidden).toBe(true);
    store.setReadOnly(true);
    expect(host.hidden).toBe(false);
  });
});
