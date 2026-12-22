// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setLanguagePreference } from "../src/i18n";
import {
  compatibleToolChestTargets,
  openSaveAsTemplateDialog,
  removeTakeoffTemplate,
} from "../src/features/takeoffTemplates";
import {
  copySetToHome,
  createSetForHome,
  getLocalToolSets,
  getProjectToolSets,
  renderToolChestPanel,
  selectToolChestSet,
  resetLocalLibraryForTests,
} from "../src/features/toolChest";
import { loadTakeoffTemplateLibrary } from "../src/io/takeoffTemplateLibrary";
import { validateProject } from "../src/model/integrity";
import { createProject, defaultDocument } from "../src/model/layers";
import type { Project, ToolSet } from "../src/model/types";
import { store } from "../src/state/store";
import { closeAllDialogs } from "../src/ui/dialogs";
import { withTestPageIds } from "./helpers/pages";

function makeProject(): Project {
  return withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

function modal(): HTMLElement {
  const node = document.querySelector<HTMLElement>(".dlg");
  if (!node) throw new Error("save-as-template modal did not open");
  return node;
}

function modalButton(text: string): HTMLButtonElement {
  const button = [...document.querySelectorAll<HTMLButtonElement>(".dialog-layer button")].find(
    (entry) => entry.textContent?.trim() === text,
  );
  if (!button) throw new Error(`missing dialog button ${text}`);
  return button;
}

function setNameField(value: string): void {
  const input = modal().querySelector<HTMLInputElement>("[data-save-template-name]")!;
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function chooseDestination(value: "project" | "library" | "both"): void {
  const radio = modal().querySelector<HTMLInputElement>(
    `input[name="takeoff-template-destination"][value="${value}"]`,
  )!;
  radio.checked = true;
  radio.dispatchEvent(new Event("change"));
}

function toolChestCheckbox(): HTMLInputElement {
  return modal().querySelector<HTMLInputElement>("[data-save-template-add-tool-chest]")!;
}

function toolSetSelect(): HTMLSelectElement {
  return modal().querySelector<HTMLSelectElement>("[data-save-template-tool-chest-set]")!;
}

beforeEach(async () => {
  localStorage.clear();
  resetLocalLibraryForTests();
  closeAllDialogs();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  document.body.replaceChildren();
  store.closeProject();
  await setLanguagePreference("en");
  store.setProject(makeProject(), null);
});

afterEach(() => {
  closeAllDialogs();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  localStorage.clear();
  resetLocalLibraryForTests();
  store.closeProject();
});

describe("save-as-template → Tool Chest tool reference", () => {
  it("filters compatible targets and owners by destination", () => {
    const projectSets = [{ id: "p", name: "Project set" } as ToolSet];
    const localSets = [{ id: "l", name: "Local set" } as ToolSet];
    expect(compatibleToolChestTargets("project", projectSets, localSets)).toEqual([
      { source: "project", setId: "p", setName: "Project set", owner: "project" },
    ]);
    expect(compatibleToolChestTargets("library", projectSets, localSets)).toEqual([
      { source: "local", setId: "l", setName: "Local set", owner: "local" },
    ]);
    expect(compatibleToolChestTargets("both", projectSets, localSets)).toEqual([
      { source: "project", setId: "p", setName: "Project set", owner: "project" },
      { source: "local", setId: "l", setName: "Local set", owner: "local" },
    ]);
  });

  it("saves a project template and adds a project-owner tile in one undo step", async () => {
    const set = createSetForHome("project", { name: "Site" })!;
    store.clearHistory();
    const pending = openSaveAsTemplateDialog();
    await nextFrame();
    const destinations = [
      ...document.querySelectorAll<HTMLElement>(".takeoff-save-template-destinations .d-choice"),
    ];
    expect(destinations).toHaveLength(3);
    expect(
      destinations.every((choice) =>
        choice.querySelector('.d-choice-icon svg[aria-hidden="true"]'),
      ),
    ).toBe(true);
    setNameField("Office set");
    expect(toolChestCheckbox().disabled).toBe(false);
    const select = toolSetSelect();
    expect([...select.options].map((option) => option.textContent)).toEqual(["Site"]);
    expect(select.value).toBe(`project:${set.id}`);
    toolChestCheckbox().checked = true;
    modalButton("Save template").click();
    await pending;

    const template = store.project!.takeoffTemplates![0];
    expect(template.name).toBe("Office set");
    const savedSet = getProjectToolSets().find((entry) => entry.id === set.id)!;
    expect(savedSet.tools).toHaveLength(1);
    const tool = savedSet.tools[0];
    expect(tool).toMatchObject({
      name: "Office set",
      type: "templateRef",
      mode: "apply",
      templateRef: { owner: "project", templateId: template.id },
    });
    expect(tool.payload).toBeUndefined();
    expect(validateProject(store.project!).map((issue) => issue.code)).not.toContain(
      "missingToolTemplateRef",
    );

    store.undo();
    expect(store.project!.takeoffTemplates ?? []).toHaveLength(0);
    expect(store.project!.toolChest!.sets.find((entry) => entry.id === set.id)!.tools).toHaveLength(
      0,
    );
    expect(store.project!.toolChest!.sets).toHaveLength(1);
    store.redo();
    expect(store.project!.takeoffTemplates).toHaveLength(1);
    expect(getProjectToolSets().find((entry) => entry.id === set.id)!.tools).toHaveLength(1);
  });

  it("saves to the library and adds only a local-owner reference to a local set", async () => {
    createSetForHome("project", { name: "Project set" });
    const localSet = createSetForHome("local", { name: "Local set" })!;
    store.clearHistory();
    const pending = openSaveAsTemplateDialog();
    await nextFrame();
    setNameField("Library set");
    chooseDestination("library");
    const select = toolSetSelect();
    expect([...select.options].map((option) => option.textContent)).toEqual(["Local set"]);
    expect(select.value).toBe(`local:${localSet.id}`);
    toolChestCheckbox().checked = true;
    modalButton("Save template").click();
    await pending;

    expect(store.project!.takeoffTemplates ?? []).toHaveLength(0);
    const library = loadTakeoffTemplateLibrary();
    expect(library.map((entry) => entry.name)).toEqual(["Library set"]);
    const saved = getLocalToolSets().find((entry) => entry.id === localSet.id)!;
    expect(saved.tools).toHaveLength(1);
    expect(saved.tools[0].templateRef).toEqual({ owner: "local", templateId: library[0].id });
    expect(saved.tools[0].payload).toBeUndefined();
    // Library-only writes are app-local and outside project undo history.
    expect(store.canUndo).toBe(false);
  });

  it("disables adding when the destination has no compatible set", async () => {
    createSetForHome("project", { name: "Project only" });
    const pending = openSaveAsTemplateDialog();
    await nextFrame();
    chooseDestination("library");
    const checkbox = toolChestCheckbox();
    const select = toolSetSelect();
    const hint = modal().querySelector<HTMLElement>(".takeoff-save-template-toolchest-hint")!;
    expect(checkbox.disabled).toBe(true);
    expect(checkbox.checked).toBe(false);
    expect(select.disabled).toBe(true);
    expect(hint.hidden).toBe(false);
    expect(hint.textContent).toContain("No compatible tool set");
    chooseDestination("project");
    expect(checkbox.disabled).toBe(false);
    expect(select.disabled).toBe(false);
    expect(hint.hidden).toBe(true);
    modalButton("Cancel").click();
    await pending;
    expect(store.project!.takeoffTemplates ?? []).toHaveLength(0);
  });

  it("keeps only the project part undoable when both targets a local set", async () => {
    createSetForHome("project", { name: "Proj" });
    const localSet = createSetForHome("local", { name: "Local" })!;
    store.clearHistory();
    const pending = openSaveAsTemplateDialog();
    await nextFrame();
    setNameField("Mixed");
    chooseDestination("both");
    const select = toolSetSelect();
    expect([...select.options].map((option) => option.textContent)).toEqual(["Proj", "Local"]);
    select.value = `local:${localSet.id}`;
    select.dispatchEvent(new Event("change"));
    toolChestCheckbox().checked = true;
    modalButton("Save template").click();
    await pending;

    expect(store.project!.takeoffTemplates).toHaveLength(1);
    expect(getProjectToolSets()[0].tools).toHaveLength(0);
    expect(loadTakeoffTemplateLibrary()).toHaveLength(1);
    const savedLocal = getLocalToolSets().find((entry) => entry.id === localSet.id)!;
    expect(savedLocal.tools).toHaveLength(1);
    expect(savedLocal.tools[0].templateRef).toEqual({
      owner: "local",
      templateId: loadTakeoffTemplateLibrary()[0].id,
    });
    const localBeforeUndo = JSON.stringify({
      sets: getLocalToolSets(),
      library: loadTakeoffTemplateLibrary(),
    });
    store.undo();
    expect(store.project!.takeoffTemplates ?? []).toHaveLength(0);
    expect(
      JSON.stringify({ sets: getLocalToolSets(), library: loadTakeoffTemplateLibrary() }),
    ).toBe(localBeforeUndo);
  });

  it("shows a missing-template badge and doctor warning after the template is deleted", async () => {
    const set = createSetForHome("project", { name: "Site" })!;
    const pending = openSaveAsTemplateDialog();
    await nextFrame();
    setNameField("Doomed");
    toolChestCheckbox().checked = true;
    modalButton("Save template").click();
    await pending;
    const templateId = store.project!.takeoffTemplates![0].id;
    store.mutate((current) => removeTakeoffTemplate(current, templateId));
    expect(
      validateProject(store.project!).some((issue) => issue.code === "missingToolTemplateRef"),
    ).toBe(true);
    selectToolChestSet({ kind: "set", source: "project", setId: set.id });
    const host = document.createElement("div");
    document.body.append(host);
    renderToolChestPanel(host);
    expect(host.querySelector(".toolchest-badge-missing")?.textContent).toBe(
      "Missing template reference",
    );
    expect(host.querySelector(".toolchest-tile-name")?.textContent).toBe("Doomed");
    const copied = copySetToHome({
      fromHome: "project",
      setId: set.id,
      toHome: "local",
      choice: "copy",
    })!;
    expect(copied.tools).toHaveLength(0);
  });
});
