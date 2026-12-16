import { t } from "../../../i18n";
import { makeId } from "../../../model/ids";
import type { TakeoffTemplate } from "../../../model/types";
import { saveTextFile } from "../../../io/platform";
import {
  loadTakeoffTemplateLibrary,
  serializeTakeoffTemplate,
  upsertTakeoffTemplateLibrary,
} from "../../../io/takeoffTemplateLibrary";
import { store } from "../../../state/store";
import { el } from "../../../ui/dom";
import { toast } from "../../../ui/toast";
import { confirmDialog, openDialog } from "../../dialogHost";
import {
  createTakeoffTemplate,
  planSaveAsTemplate,
  storeTemplateInProject,
  type TakeoffTemplateDestination,
} from "../model";

/**
 * “Spara som mall…”: snapshot the project's current takeoff definitions
 * under a free name into the project, the app library, or both. A same-name
 * entry in a destination is replaced only after an explicit confirmation;
 * nothing is ever overwritten silently.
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
  for (const value of ["project", "library", "both"] as const) {
    const radio = el("input");
    radio.type = "radio";
    radio.name = "takeoff-template-destination";
    radio.value = value;
    radio.checked = value === destination;
    radio.dataset.saveTemplateDestination = value;
    radio.addEventListener("change", () => {
      destination = value;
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
    exportButton,
  );

  const result = await openDialog({
    title: t("takeoffTemplates.saveAs.title"),
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("takeoffTemplates.saveAs.save"), value: "save", primary: true },
    ],
    onValidate: (value) =>
      value === "save" && !nameInput.value.trim() ? t("dialogs.textRequired") : null,
  });

  if (result !== "save") return;
  const current = store.project;
  const name = nameInput.value.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!current || !name) return;

  const library = loadTakeoffTemplateLibrary();
  const plan = planSaveAsTemplate(current, library, name, destination);
  let template = freshTemplate(current, name);
  let replaced = false;
  let wroteProject = false;
  let librarySaved: boolean | null = null;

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
    store.mutate((next) => {
      storeTemplateInProject(next, template, replaceId);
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
      return;
    }
  }

  if (wroteProject || librarySaved) {
    toast(
      t(replaced ? "takeoffTemplates.saveAs.replaced" : "takeoffTemplates.saveAs.saved"),
      "success",
    );
  }
}
