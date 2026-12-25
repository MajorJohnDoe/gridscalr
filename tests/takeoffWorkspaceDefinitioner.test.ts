// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { openTakeoffWorkspace } from "../src/features/takeoffWorkspace";
import { currentLocale, setLanguagePreference, t } from "../src/i18n";
import { store } from "../src/state/store";
import { closeActiveModal } from "../src/ui/dialogs";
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
  closeActiveModal();
  mounted?.controller.dispose();
  mounted = null;
  store.setReadOnly(false);
  store.closeProject();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  if (currentLocale() !== "en") await setLanguagePreference("en");
});
describe("takeoff workspace Definitioner view", () => {
  it("mounts shared Objekt/Fält/Nyckeltal builders with no Schema, six columns and derived counts", () => {
    const project = makeWorkspaceProject();
    store.setProject(project, null);
    const before = { revision: store.revision, dirty: store.dirty };
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "definitions", section: "objects" });
    const root = tws(mounted.host);
    const rail = root.querySelector<HTMLElement>(".tws-defs-rail")!;
    expect(
      [...rail.querySelectorAll<HTMLElement>("[data-defs-section]")].map(
        (n) => n.dataset.defsSection,
      ),
    ).toEqual(["objects", "fields", "cards"]);
    expect([...rail.querySelectorAll(".defs-nav-title")].map((n) => n.textContent)).toEqual([
      t("takeoffSettings.tab.objects"),
      t("takeoffSettings.tab.fields"),
      t("takeoffSettings.tab.cards"),
    ]);
    expect(rail.querySelector('[data-defs-section="tables"]')).toBeNull();
    expect(
      ["objects", "fields", "cards"].map(
        (s) => rail.querySelector(`[data-defs-section="${s}"] .defs-nav-meta`)?.textContent,
      ),
    ).toEqual([
      t("takeoffWorkspace.definitions.objectsMeta", {
        objects: project.categories.length + project.countTypes.length,
        measured: project.categories.length,
        counted: project.countTypes.length,
      }),
      t("takeoffWorkspace.definitions.fieldsMeta", { fields: 1, sets: 1 }),
      t("takeoffWorkspace.definitions.cardsMeta", {
        builtIn: project.settings.summary.cards.length,
        custom: 0,
      }),
    ]);
    const table = root.querySelector<HTMLElement>(".takeoff-objects .takeoff-object-table")!;
    expect([...table.querySelectorAll("thead th")].map((n) => n.textContent)).toEqual([
      t("takeoffSettings.objects.nameColumn"),
      t("takeoffSettings.objects.kindColumn"),
      t("takeoffSettings.objects.unitColumn"),
      t("takeoffSettings.objects.standardColumn"),
      t("takeoffSettings.objects.usageColumn"),
      t("takeoffSettings.objects.actionsColumn"),
    ]);
    sectionButton(mounted.host, "fields").click();
    expect(root.querySelector(".takeoff-fields")).toBeTruthy();
    expect(root.textContent).toContain("Fire class");
    sectionButton(mounted.host, "cards").click();
    expect(root.querySelector(".takeoff-cards")).toBeTruthy();
    expect(root.textContent).toContain(t("takeoffSettings.customCards.title"));
    expect(store.revision).toBe(before.revision);
    expect(store.dirty).toBe(before.dirty);
  });
  it("relabels Definitioner and restores focus to the active section button", async () => {
    store.setProject(makeWorkspaceProject(), null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "definitions", section: "objects" });
    sectionButton(mounted.host, "fields").click();
    sectionButton(mounted.host, "fields").focus();
    await setLanguagePreference("sv");
    const root = tws(mounted.host);
    expect(sectionButton(mounted.host, "fields").getAttribute("aria-pressed")).toBe("true");
    expect(root.querySelector(".takeoff-fields")).toBeTruthy();
    expect(document.activeElement).toBe(sectionButton(mounted.host, "fields"));
    expect(root.querySelector(".tws-help-btn")?.getAttribute("aria-label")).toBe("Hjälp");
    expect([...root.querySelectorAll(".defs-nav-title")].map((n) => n.textContent)).toEqual([
      "Objekt",
      "Fält",
      "Nyckeltal",
    ]);
  });
  it("edits through shared builders and returns from the nested fields editor to Manage fields", async () => {
    const project = makeWorkspaceProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    store.setProject(project, null);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "definitions", section: "objects", focusId: wall.id });
    await nextFrame();
    const root = tws(mounted.host);
    const nameInput = root.querySelector<HTMLInputElement>(
      `[data-edit-for="${wall.id}"] [data-object-control="name"]`,
    )!;
    expect(document.activeElement).toBe(nameInput);
    nameInput.value = "Wall renamed";
    nameInput.dispatchEvent(new Event("change", { bubbles: true }));
    expect(store.project?.categories.find((entry) => entry.id === wall.id)?.name).toBe(
      "Wall renamed",
    );
    openTakeoffWorkspace({ view: "definitions", section: "fields" });
    const before = root.querySelector(".takeoff-fields");
    const manage = root.querySelector<HTMLButtonElement>(".takeoff-fields .d-btn.is-primary")!;
    manage.click();
    await nextFrame();
    expect(document.querySelector<HTMLButtonElement>(".fields-dialog .dlg-close")).toBeTruthy();
    document.querySelector<HTMLButtonElement>(".fields-dialog .dlg-close")!.click();
    await nextFrame();
    expect(root.querySelector(".takeoff-fields")).not.toBe(before);
    expect(document.activeElement).toBe(root.querySelector(".takeoff-fields .d-btn.is-primary"));
  });
  it("opens read-only with disabled editors, active search/navigation and live repaint", () => {
    const project = makeWorkspaceProject();
    const wall = project.categories.find((entry) => entry.name === "Wall")!;
    store.setProject(project, null);
    store.setReadOnly(true);
    mounted = mountWorkspace();
    openTakeoffWorkspace({ view: "definitions", section: "objects" });
    const root = tws(mounted.host);
    const note = root.querySelector<HTMLElement>(".tws-viewonly .view-only-note")!;
    expect(note.textContent).toBe(t("viewOnly.panelNote"));
    expect(document.querySelectorAll(".toast-stack *")).toHaveLength(0);
    const search = root.querySelector<HTMLInputElement>(".takeoff-object-search input")!;
    expect(search.disabled).toBe(false);
    expect(root.querySelector<HTMLButtonElement>(".takeoff-object-segment button")?.disabled).toBe(
      false,
    );
    expect(root.querySelector<HTMLButtonElement>(".help-tip-trigger")?.disabled).toBe(false);
    const add = root.querySelector<HTMLButtonElement>(".takeoff-object-new")!;
    const edit = root.querySelector<HTMLButtonElement>(
      `[data-object-id="${wall.id}"] [data-object-control="edit"]`,
    )!;
    expect(add.disabled).toBe(true);
    expect(add.title).toBe(t("viewOnly.disabled"));
    expect(add.getAttribute("aria-describedby")).toBe(note.id);
    expect(edit.disabled).toBe(true);
    expect(edit.getAttribute("aria-describedby")).toBe(note.id);
    sectionButton(mounted.host, "fields").click();
    expect(
      root.querySelector<HTMLButtonElement>(".takeoff-fields .d-btn.is-primary")!.disabled,
    ).toBe(true);
    tab(mounted.host, "schedules").click();
    expect(tab(mounted.host, "schedules").getAttribute("aria-selected")).toBe("true");
    store.setReadOnly(false);
    expect(root.querySelector<HTMLElement>(".tws-viewonly")!.hidden).toBe(true);
    tab(mounted.host, "definitions").click();
    const liveManage = root.querySelector<HTMLButtonElement>(".takeoff-fields .d-btn.is-primary")!;
    expect(sectionButton(mounted.host, "fields").getAttribute("aria-pressed")).toBe("true");
    expect(liveManage.disabled).toBe(false);
    store.setReadOnly(true);
    expect(root.querySelector<HTMLElement>(".tws-viewonly")!.hidden).toBe(false);
    expect(
      root.querySelector<HTMLButtonElement>(".takeoff-fields .d-btn.is-primary")!.disabled,
    ).toBe(true);
  });
});
