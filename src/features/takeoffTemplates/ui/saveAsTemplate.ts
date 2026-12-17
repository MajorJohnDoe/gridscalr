import { t } from "../../../i18n";
import { makeId } from "../../../model/ids";
import { appendTemplateRefTool } from "../../../model/toolChest";
import type { TakeoffTemplate } from "../../../model/types";
import { saveTextFile } from "../../../io/platform";
import {
  loadTakeoffTemplateLibrary,
  serializeTakeoffTemplate,
  upsertTakeoffTemplateLibrary,
} from "../../../io/takeoffTemplateLibrary";
import {
  loadLocalToolSets,
  saveLocalToolSets,
  TOOL_CHEST_LIBRARY_LIMIT,
} from "../../../io/toolChestLibrary";
import { store } from "../../../state/store";
import { el } from "../../../ui/dom";
import { toast } from "../../../ui/toast";
import { confirmDialog, openDialog } from "../../dialogHost";
import {
  createTakeoffTemplate,
  planSaveAsTemplate,
  storeTemplateInProject,
  toolTemplateRefForTarget,
  type TakeoffTemplateDestination,
} from "../model";
import { createSaveAsToolChestSection } from "./saveAsToolChestSection";

/**
 * “Spara som mall…”: snapshot the project's current takeoff definitions
 * under a free name into the project, the app library, or both. The optional
 * “Also add as a tool in Tool Chest” writes a template-reference tile into a
 * compatible user set; a project template and its project-set reference are
 * one store mutation (one undo step), while local library/set writes are
 * app-local and outside project history. A same-name entry in a destination
 * is replaced only after an explicit confirmation; nothing is overwritten
 * silently.
 */

function allDefinitionsSelection(project: NonNullable<typeof store.project>) {
  return {
    categoryIds: project.categories.map((entry) => entry.id),
    countTypeIds: project.countTypes.map((entry) => entry.id),
    fieldDefinitionIds: project.fieldDefinitions.map((entry) => entry.id),
    fieldSetIds: project.fieldSets.map((entry) => entry.id),
    scheduleIds: project.schedules.map((entry) => entry.id),
  };
}

function freshTemplate(project: NonNullable<typeof store.project>, name: string): TakeoffTemplate {
  return createTakeoffTemplate(project, name, allDefinitionsSelection(project), {
    createId: (prefix) => makeId(prefix),
  });
}

function fileNameFor(name: string): string {
  const slug =
    name
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "template";
  return `${slug}.gridscalr-template.json`;
}

/** Opens the save-as-template dialog. Refused without a writable project. */
export async function openSaveAsTemplateDialog(): Promise<void> {
  const project = store.project;
  if (!project) return;
  if (store.readOnly) {
    toast(t("viewOnly.disabled"), "warning");
    return;
  }

  const body = el("div", "form-stack takeoff-save-template");
  const nameField = el("label", "field");
  const nameInput = el("input", "input");
  nameInput.type = "text";
  nameInput.dataset.saveTemplateName = "";
  nameInput.maxLength = 120;
  nameInput.placeholder = t("takeoffTemplates.saveAs.name");
  nameField.append(el("span", "field-label", t("takeoffTemplates.saveAs.name")), nameInput);

  const destinations = el("fieldset", "takeoff-save-template-destinations");
  destinations.append(el("legend", "", t("takeoffTemplates.saveAs.destination")));
  // Default target is the project (the shared home); the computer library
  // and both remain one click away in the same dialog (ADR 0018 decision 5).
  let destination: TakeoffTemplateDestination = "project";
  const toolSection = createSaveAsToolChestSection();
  for (const value of ["project", "library", "both"] as const) {
    const radio = el("input");
    radio.type = "radio";
    radio.name = "takeoff-template-destination";
    radio.value = value;
    radio.checked = value === destination;
    radio.dataset.saveTemplateDestination = value;
    radio.addEventListener("change", () => {
      destination = value;
      toolSection.updateDestination(value);
    });
    const labelText = t(
      value === "project"
        ? "takeoffTemplates.saveAs.destProject"
        : value === "library"
          ? "takeoffTemplates.saveAs.destLibrary"
          : "takeoffTemplates.saveAs.destBoth",
    );
    const optionLabel = el("label", "takeoff-wizard-conflict-option");
    optionLabel.append(radio, el("span", "", labelText));
    destinations.append(optionLabel);
  }
  toolSection.updateDestination(destination);

  const exportButton = el(
    "button",
    "btn btn-small btn-ghost",
    t("takeoffTemplates.saveAs.exportJson"),
  );
  exportButton.type = "button";
  exportButton.dataset.action = "export-template-json";
  exportButton.addEventListener("click", () => void exportJson());

  async function exportJson(): Promise<void> {
    const current = store.project;
    const name = nameInput.value.trim();
    if (!current || !name) {
      toast(t("dialogs.textRequired"), "warning");
      return;
    }
    const template = freshTemplate(current, name);
    try {
      const path = await saveTextFile(serializeTakeoffTemplate(template), fileNameFor(name), [
        { name: t("takeoffTemplates.export.filter"), extensions: ["json"] },
      ]);
      if (path) toast(t("takeoffTemplates.wizard.exported"), "success");
    } catch {
      toast(t("takeoffTemplates.wizard.exportFailed"), "warning");
    }
  }

  body.append(
    el("p", "modal-message", t("takeoffTemplates.saveAs.subtitle")),
    nameField,
    destinations,
    toolSection.element,
    exportButton,
  );

  const result = await openDialog({
    title: t("takeoffTemplates.saveAs.title"),
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("takeoffTemplates.saveAs.save"), value: "save", primary: true },
    ],
    onValidate: (value) => {
      if (value !== "save") return null;
      if (!nameInput.value.trim()) return t("dialogs.textRequired");
      if (!toolSection.isValid()) return t("takeoffTemplates.saveAs.toolSetRequired");
      return null;
    },
  });

  if (result !== "save") return;
  const current = store.project;
  const name = nameInput.value.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!current || !name) return;

  const target = toolSection.currentTarget();
  const library = loadTakeoffTemplateLibrary();
  const plan = planSaveAsTemplate(current, library, name, destination);
  let template = freshTemplate(current, name);
  let replaced = false;
  let wroteProject = false;
  let librarySaved: boolean | null = null;
  let addedSetName: string | null = null;
  const now = new Date().toISOString();
  const announceAdded = () => {
    if (addedSetName) {
      toast(t("takeoffTemplates.saveAs.toolAdded", { set: addedSetName }), "success");
    }
  };

  if (plan.project.action !== "none") {
    let replaceId: string | undefined;
    if (plan.project.action === "replace") {
      const confirmed = await confirmDialog(
        t("takeoffTemplates.saveAs.replaceTitle"),
        t("takeoffTemplates.saveAs.replaceProject", { name }),
        t("takeoffTemplates.saveAs.replace"),
      );
      if (!confirmed) return;
      replaceId = plan.project.templateId;
      replaced = true;
    }
    const projectTemplateId = replaceId ?? template.id;
    store.mutate((next) => {
      storeTemplateInProject(next, template, replaceId);
      if (target?.source === "project") {
        const set = next.toolChest?.sets.find((entry) => entry.id === target.setId);
        if (set) {
          appendTemplateRefTool(
            set,
            toolTemplateRefForTarget(target, projectTemplateId),
            name,
            makeId("tool"),
            now,
          );
          addedSetName = target.setName;
        }
      }
    }, "change");
    wroteProject = true;
  }

  if (plan.library.action !== "none") {
    let replaceId: string | undefined;
    if (plan.library.action === "replace") {
      const confirmed = await confirmDialog(
        t("takeoffTemplates.saveAs.replaceTitle"),
        t("takeoffTemplates.saveAs.replaceLibrary", { name }),
        t("takeoffTemplates.saveAs.replace"),
      );
      if (!confirmed) {
        if (wroteProject) toast(t("takeoffTemplates.saveAs.saved"), "success");
        announceAdded();
        return;
      }
      replaceId = plan.library.templateId;
      replaced = true;
    }
    if (replaceId) template = { ...template, id: replaceId };
    const upserted = upsertTakeoffTemplateLibrary(template);
    librarySaved = upserted.saved;
    if (!upserted.saved) {
      toast(
        t(
          wroteProject
            ? "takeoffTemplates.saveAs.libraryFailed"
            : "takeoffTemplates.saveAs.libraryFailedOnly",
        ),
        "warning",
      );
      announceAdded();
      return;
    }
    if (target?.source === "local") {
      const sets = loadLocalToolSets();
      const set = sets.find((entry) => entry.id === target.setId);
      if (set) {
        appendTemplateRefTool(
          set,
          toolTemplateRefForTarget(target, template.id),
          name,
          makeId("tool"),
          now,
        );
        const saved = saveLocalToolSets(sets);
        if (!saved.ok) {
          toast(
            t(saved.reason === "limit" ? "toolChest.localLimit" : "toolChest.localStorageFailed", {
              limit: TOOL_CHEST_LIBRARY_LIMIT,
            }),
            "warning",
          );
        } else {
          addedSetName = target.setName;
        }
      }
    }
  }

  if (wroteProject || librarySaved) {
    toast(
      t(replaced ? "takeoffTemplates.saveAs.replaced" : "takeoffTemplates.saveAs.saved"),
      "success",
    );
  }
  announceAdded();
}
