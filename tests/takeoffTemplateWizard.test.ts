// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  createTakeoffTemplate,
  executeTakeoffTemplate,
  factoryTakeoffTemplates,
  openSaveAsTemplateDialog,
  openTakeoffTemplateWizard,
  planSaveAsTemplate,
  removeTakeoffTemplate,
} from "../src/features/takeoffTemplates";
import { applyTemplateRef } from "../src/features/toolChest";
import {
  loadTakeoffTemplateLibrary,
  parseTakeoffTemplateJson,
  saveTakeoffTemplateLibrary,
  serializeTakeoffTemplate,
  TAKEOFF_TEMPLATE_LIBRARY_KEY,
  upsertTakeoffTemplateLibrary,
} from "../src/io/takeoffTemplateLibrary";
import { setLanguagePreference } from "../src/i18n";
import { normalizeCategories } from "../src/io/projectFile/categories";
import { createProject, defaultDocument } from "../src/model/layers";
import { validateSchema29 } from "../src/model/schema29Integrity";
import type { Project } from "../src/model/types";
import { store } from "../src/state/store";
import { closeAllDialogs } from "../src/ui/dialogs";
import { withTestPageIds } from "./helpers/pages";

function makeProject(): Project {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
  project.settings.lengthUnit = "m";
  project.settings.areaUnit = "m2";
  return project;
}

function doorsFactory() {
  return factoryTakeoffTemplates().find((entry) => entry.id === "factory_doors_floor")!;
}

function sequentialIds() {
  let next = 0;
  return (prefix: string) => `${prefix}_new${++next}`;
}

function counts(project: Project) {
  return {
    categories: project.categories.length,
    countTypes: project.countTypes.length,
    fieldDefinitions: project.fieldDefinitions.length,
    fieldSets: project.fieldSets.length,
    schedules: project.schedules.length,
    takeoffTemplates: project.takeoffTemplates?.length ?? 0,
  };
}

function executeDoors(project: Project, extra = {}) {
  return executeTakeoffTemplate(project, doorsFactory().template, {
    createId: sequentialIds(),
    mainCategoryWastePercent: 5,
    mainCategoryRoundingStep: 2.5,
    tableWidthMm: 180,
    ...extra,
  });
}

describe("factory templates", () => {
  it("pass the schema-29 integrity validator and plan cleanly on a fresh project", () => {
    for (const entry of factoryTakeoffTemplates()) {
      const project = makeProject();
      project.takeoffTemplates = [structuredClone(entry.template)];
      expect(validateSchema29(project)).toEqual([]);
      const result = executeDoors(makeProject(), {});
      expect(result.applied).toBe(true);
      const applied = executeTakeoffTemplate(makeProject(), entry.template, {
        createId: sequentialIds(),
      });
      expect(applied.plan.conflicts).toEqual([]);
      expect(applied.applied).toBe(true);
    }
  });

  it("applying Dörrar & golv reuses the default floor category and the door type", () => {
    const project = makeProject();
    const floor = project.categories.find((entry) => entry.key === "floor")!;
    const categoriesBefore = project.categories.length;
    const result = executeDoors(project);
    expect(result.applied).toBe(true);
    expect(project.categories).toHaveLength(categoriesBefore);
    expect(project.categories.filter((entry) => entry.key === "floor")).toHaveLength(1);
    expect(project.categories.find((entry) => entry.id === floor.id)?.wastePercent).toBe(5);
    expect(project.categories.find((entry) => entry.id === floor.id)?.summaryRole).toBe("floor");
    expect(project.countTypes.find((entry) => entry.id === "door")?.summaryRole).toBe("door");
    expect(project.fieldDefinitions.map((entry) => entry.key)).toEqual(
      expect.arrayContaining(["fire_class", "door_width_mm"]),
    );
    expect(project.fieldSets.map((entry) => entry.name)).toEqual(["Fire door"]);
    expect(project.schedules).toHaveLength(1);
    expect(project.settings.quantity.tableWidthMm).toBe(180);
    expect(project.takeoffTemplates).toHaveLength(1);
  });

  it("is idempotent: a second application creates no duplicates and changes nothing", () => {
    const project = makeProject();
    expect(executeDoors(project).changed).toBe(true);
    const afterFirst = counts(project);
    const second = executeDoors(project);
    expect(second.applied).toBe(true);
    expect(second.changed).toBe(false);
    expect(counts(project)).toEqual(afterFirst);
  });

  it("reuses a legacy keyless default floor category after load normalization", () => {
    // Pre-schema-29 projects stored no slot key (the demo fixture is one).
    // Load normalization backfills it for the unrenamed default, so the
    // template reuses that category instead of creating a localized twin.
    const project = makeProject();
    project.categories = normalizeCategories(
      project.categories.map(({ id, name }) => ({ id, name })),
    );
    const floor = project.categories.find((entry) => entry.name === "Floor")!;
    expect(floor.key).toBe("floor");
    const before = project.categories.length;
    executeDoors(project);
    expect(project.categories).toHaveLength(before);
    expect(project.categories.find((entry) => entry.id === floor.id)?.wastePercent).toBe(5);
  });

  it("matches the floor slot by key, never by the localized name", () => {
    const project = makeProject();
    const floor = project.categories.find((entry) => entry.key === "floor")!;
    floor.name = "Parquet";
    const before = project.categories.length;
    executeDoors(project);
    expect(project.categories).toHaveLength(before);
    const reused = project.categories.find((entry) => entry.id === floor.id)!;
    expect(reused.name).toBe("Parquet");
    expect(reused.wastePercent).toBe(5);
  });

  it("reports a same-label field conflict and honors both choices", () => {
    const withTwin = (): Project => {
      const project = makeProject();
      project.fieldDefinitions.push({
        id: "field_existing",
        key: "fire_class_old",
        label: "Fire class",
        type: "text",
        scope: "measurement",
        order: 0,
      });
      return project;
    };

    const existing = withTwin();
    const used = executeDoors(existing, {
      conflictChoices: { "fieldDefinition:factory_field_fire_class": "existing" },
    });
    expect(used.applied).toBe(true);
    // Only the door-width field is new; Fire class reuses the existing field.
    expect(existing.fieldDefinitions).toHaveLength(2);
    expect(existing.fieldDefinitions.some((entry) => entry.key === "fire_class")).toBe(false);
    expect(existing.fieldSets[0].fieldIds).toEqual([
      "field_existing",
      existing.fieldDefinitions.find((e) => e.key === "door_width_mm")!.id,
    ]);

    const created = withTwin();
    const made = executeDoors(created, {
      conflictChoices: { "fieldDefinition:factory_field_fire_class": "create" },
    });
    expect(made.applied).toBe(true);
    expect(created.fieldDefinitions).toHaveLength(3);
    const clone = created.fieldDefinitions.find((entry) => entry.id !== "field_existing")!;
    expect(clone.label).toBe("Fire class 2");
    expect(created.fieldSets[0].fieldIds).toContain(clone.id);
    expect(created.fieldSets[0].fieldIds).toHaveLength(2);
  });

  it("blocks execution while a conflict is unanswered and writes nothing", () => {
    const project = makeProject();
    project.fieldDefinitions.push({
      id: "field_existing",
      key: "fire_class_old",
      label: "Fire class",
      type: "text",
      scope: "measurement",
      order: 0,
    });
    const before = JSON.stringify(project);
    const result = executeDoors(project);
    expect(result.applied).toBe(false);
    expect(JSON.stringify(project)).toBe(before);
  });
});

describe("save-as-template model and library", () => {
  it("snapshots by value: later project edits never reach the stored template", () => {
    const project = makeProject();
    project.fieldDefinitions.push({
      id: "field_a",
      key: "note",
      label: "Note",
      type: "text",
      scope: "measurement",
      order: 0,
    });
    const template = createTakeoffTemplate(project, "Mine", {
      fieldDefinitionIds: ["field_a"],
    });
    project.fieldDefinitions[0].label = "Changed";
    expect(template.snapshot.fieldDefinitions[0].label).toBe("Note");
    expect(parseTakeoffTemplateJson(serializeTakeoffTemplate(template))).toEqual(template);
    expect(parseTakeoffTemplateJson("{broken")).toBeNull();
  });

  it("plans replace-by-name per destination and round-trips the library with stubbed storage", () => {
    const project = makeProject();
    project.takeoffTemplates = [
      {
        id: "t1",
        name: "Mine",
        snapshot: {
          version: 1,
          categories: [],
          countTypes: [],
          fieldDefinitions: [],
          fieldSets: [],
          schedules: [],
        },
      },
    ];
    const plan = planSaveAsTemplate(project, [], "mine", "both");
    expect(plan.project).toEqual({ action: "replace", templateId: "t1" });
    expect(plan.library).toEqual({ action: "create" });
    expect(planSaveAsTemplate(project, [], "Other", "project").library).toEqual({ action: "none" });

    const memory = new Map<string, string>();
    const storage = {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => void memory.set(key, value),
    };
    const template = project.takeoffTemplates[0];
    expect(upsertTakeoffTemplateLibrary(template, storage).saved).toBe(true);
    expect(loadTakeoffTemplateLibrary(storage)).toEqual([template]);

    const quotaStorage = {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(saveTakeoffTemplateLibrary([template], quotaStorage)).toBe(false);
    expect(loadTakeoffTemplateLibrary(storage)).toEqual([template]);

    memory.set(TAKEOFF_TEMPLATE_LIBRARY_KEY, "{corrupt");
    expect(loadTakeoffTemplateLibrary(storage)).toEqual([]);
  });
});

// --- DOM wizard -----------------------------------------------------------

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

function wizardModal(): HTMLElement {
  const node = document.querySelector<HTMLElement>(".takeoff-template-wizard-modal");
  if (!node) throw new Error("wizard modal did not open");
  return node;
}

function wizardButton(action: string): HTMLButtonElement {
  const node = wizardModal().querySelector<HTMLButtonElement>(`[data-action="${action}"]`);
  if (!node) throw new Error(`missing wizard button ${action}`);
  return node;
}

function setDomValue(control: HTMLElement, value: string, event = "input"): void {
  (control as HTMLInputElement).value = value;
  control.dispatchEvent(new Event(event));
}

afterEach(() => {
  closeAllDialogs();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  for (const child of [...document.body.children]) {
    if (child.classList.contains("toast-stack")) child.replaceChildren();
    else child.remove();
  }
  localStorage.clear();
  store.closeProject();
});

describe("template wizard", () => {
  it("names reused and built-in entities in the project and interface language", async () => {
    const project = makeProject();
    store.setProject(project, null);
    await setLanguagePreference("sv");
    try {
      void openTakeoffTemplateWizard();
      await nextFrame();
      wizardModal()
        .querySelector<HTMLButtonElement>(
          '[data-template-kind="factory"][data-template-id="factory_doors_floor"]',
        )!
        .click();
      wizardButton("next").click();
      const text = wizardModal().textContent ?? "";
      // The reused floor category keeps the project's own name, and the
      // built-in door type is named through the Swedish catalog.
      expect(text).toContain("Återanvända Floor");
      expect(text).toContain("Dörr");
      expect(text).not.toContain("Återanvända Door");
    } finally {
      await setLanguagePreference("en");
    }
  });

  it("preselects the specific template when opened from a Tool Chest reference or system tile", async () => {
    const project = makeProject();
    const template = createTakeoffTemplate(project, "Project recipe");
    project.takeoffTemplates = [template];
    upsertTakeoffTemplateLibrary({
      ...template,
      id: "takeoffTemplate_local",
      name: "Local recipe",
    });
    store.setProject(project, null);
    const factory = doorsFactory().template;
    void openTakeoffTemplateWizard({ template: factory, owner: "factory" });
    await nextFrame();
    const factoryCard = wizardModal().querySelector<HTMLButtonElement>(
      '[data-template-kind="factory"][data-template-id="factory_doors_floor"]',
    )!;
    expect(factoryCard.getAttribute("aria-pressed")).toBe("true");
    expect(wizardButton("next").disabled).toBe(false);
    closeAllDialogs();

    void applyTemplateRef({ owner: "project", templateId: template.id }, "project");
    await nextFrame();
    const row = wizardModal().querySelector<HTMLButtonElement>(
      `button[data-template-kind="project"][data-template-id="${template.id}"]`,
    )!;
    expect(row.getAttribute("aria-pressed")).toBe("true");
    const homePills = [
      ...wizardModal().querySelectorAll<HTMLElement>(
        ".takeoff-template-row .takeoff-template-home",
      ),
    ];
    expect(homePills).toHaveLength(2);
    expect(homePills.every((pill) => pill.querySelector('.icon[aria-hidden="true"]'))).toBe(true);
    expect(wizardButton("next").disabled).toBe(false);
  });

  it("Tom start closes the wizard and writes nothing", async () => {
    const project = makeProject();
    store.setProject(project, null);
    const before = JSON.stringify(store.project);
    void openTakeoffTemplateWizard();
    await nextFrame();
    wizardModal().querySelector<HTMLButtonElement>('[data-action="empty-start"]')!.click();
    expect(document.querySelector(".takeoff-template-wizard-modal")).toBeNull();
    expect(JSON.stringify(store.project)).toBe(before);
    expect(store.canUndo).toBe(false);
  });

  it("Cancel writes nothing; Starta applies everything as one undo step", async () => {
    const project = makeProject();
    store.setProject(project, null);
    const before = JSON.stringify(store.project);
    void openTakeoffTemplateWizard();
    await nextFrame();
    wizardModal()
      .querySelector<HTMLButtonElement>(
        '[data-template-kind="factory"][data-template-id="factory_doors_floor"]',
      )!
      .click();
    wizardButton("next").click();
    expect(wizardModal().textContent).toContain("Your things");
    const cancel = [...wizardModal().querySelectorAll<HTMLButtonElement>("button")].find(
      (entry) => entry.textContent?.trim() === "Cancel",
    )!;
    cancel.click();
    expect(JSON.stringify(store.project)).toBe(before);
    expect(store.canUndo).toBe(false);

    void openTakeoffTemplateWizard();
    await nextFrame();
    wizardModal()
      .querySelector<HTMLButtonElement>(
        '[data-template-kind="factory"][data-template-id="factory_doors_floor"]',
      )!
      .click();
    wizardButton("next").click();
    const revisionBefore = store.revision;
    wizardButton("start").click();
    expect(store.revision).toBe(revisionBefore + 1);
    expect(store.canUndo).toBe(true);
    expect(store.project!.fieldDefinitions.map((entry) => entry.key)).toContain("fire_class");
    expect(store.project!.settings.quantity.tableWidthMm).toBe(180);
    store.undo();
    expect(JSON.stringify(store.project)).toBe(before);
  });

  it("step 2 creates a custom field with type, choices and applies-to", async () => {
    store.setProject(makeProject(), null);
    void openTakeoffTemplateWizard();
    await nextFrame();
    wizardModal()
      .querySelector<HTMLButtonElement>(
        '[data-template-kind="factory"][data-template-id="factory_doors_floor"]',
      )!
      .click();
    wizardButton("next").click();
    const modal = wizardModal();
    setDomValue(modal.querySelector<HTMLElement>("[data-custom-field-name]")!, "Surface");
    setDomValue(modal.querySelector<HTMLElement>("[data-custom-field-type]")!, "enum", "change");
    setDomValue(modal.querySelector<HTMLElement>("[data-custom-field-choices]")!, "Matte, Gloss");
    setDomValue(
      modal.querySelector<HTMLElement>("[data-custom-applies-mode]")!,
      "countType",
      "change",
    );
    setDomValue(modal.querySelector<HTMLElement>("[data-custom-applies-id]")!, "door", "change");
    wizardButton("start").click();
    const field = store.project!.fieldDefinitions.find((entry) => entry.label === "Surface")!;
    expect(field.type).toBe("enum");
    expect(field.options?.map((entry) => entry.label)).toEqual(["Matte", "Gloss"]);
    expect(field.appliesTo?.countTypes).toEqual(["door"]);
    expect(field.key).toBe("surface");
  });

  it("offers the existing-field choice for a conflict and honors it", async () => {
    const project = makeProject();
    project.fieldDefinitions.push({
      id: "field_existing",
      key: "fire_class_old",
      label: "Fire class",
      type: "text",
      scope: "measurement",
      order: 0,
    });
    store.setProject(project, null);
    void openTakeoffTemplateWizard();
    await nextFrame();
    wizardModal()
      .querySelector<HTMLButtonElement>(
        '[data-template-kind="factory"][data-template-id="factory_doors_floor"]',
      )!
      .click();
    wizardButton("next").click();
    expect(wizardButton("start").disabled).toBe(true);
    const radio = wizardModal().querySelector<HTMLInputElement>(
      'input[name="conflict-fieldDefinition:factory_field_fire_class"][value="existing"]',
    )!;
    radio.checked = true;
    radio.dispatchEvent(new Event("change"));
    expect(wizardButton("start").disabled).toBe(false);
    wizardButton("start").click();
    expect(store.project!.fieldDefinitions).toHaveLength(2);
    expect(store.project!.fieldDefinitions.some((entry) => entry.key === "fire_class")).toBe(false);
    expect(store.project!.fieldSets[0].fieldIds[0]).toBe("field_existing");
  });

  it("saves a template snapshot to the project and the library; delete is one undo", async () => {
    const project = makeProject();
    project.fieldDefinitions.push({
      id: "field_a",
      key: "note",
      label: "Note",
      type: "text",
      scope: "measurement",
      order: 0,
    });
    store.setProject(project, null);
    void openSaveAsTemplateDialog();
    await nextFrame();
    const modal = document.querySelector<HTMLElement>(".dlg")!;
    setDomValue(modal.querySelector<HTMLElement>("[data-save-template-name]")!, "Office set");
    const both = modal.querySelector<HTMLInputElement>(
      'input[name="takeoff-template-destination"][value="both"]',
    )!;
    both.checked = true;
    both.dispatchEvent(new Event("change"));
    [...modal.querySelectorAll<HTMLButtonElement>("button")]
      .find((entry) => entry.textContent?.trim() === "Save template")!
      .click();
    await nextFrame();
    expect(store.project!.takeoffTemplates).toHaveLength(1);
    expect(store.project!.takeoffTemplates![0].name).toBe("Office set");
    expect(loadTakeoffTemplateLibrary()).toHaveLength(1);
    expect(loadTakeoffTemplateLibrary()[0].name).toBe("Office set");

    const storedId = store.project!.takeoffTemplates![0].id;
    store.mutate((current) => removeTakeoffTemplate(current, storedId));
    expect(store.project!.takeoffTemplates).toHaveLength(0);
    store.undo();
    expect(store.project!.takeoffTemplates).toHaveLength(1);
  });
});
