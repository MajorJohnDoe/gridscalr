import { t } from "../../../i18n";
import { openDlg, v5ChoiceGroup } from "../../dialogHost";
import { el } from "../../../ui/dom";
import { BLANK_TEMPLATE_ID, SHEET_TEMPLATES, type PaperSize } from "../model/sheetTemplate";

export interface SheetSourceChoice {
  kind: "sheet";
  templateId: string;
  paper: PaperSize;
  name: string;
}

export type ProjectSourceChoice =
  { kind: "pdf" } | { kind: "excerpt" } | { kind: "empty" } | SheetSourceChoice;

export type SheetSourceMode = "new" | "add";

type SourceKind = "pdf" | "excerpt" | "sheet" | "blank" | "empty";

/**
 * Chooses between a PDF/TIF import, a page created from a selection, a template
 * sheet or a blank A3/A2 page. The same dialog serves both "New project" and
 * "Add page".
 */
export async function chooseProjectSource(
  mode: SheetSourceMode,
  flags: { emptyProject?: boolean } = {},
): Promise<ProjectSourceChoice | null> {
  let source: SourceKind = "pdf";
  let primary: HTMLButtonElement | null = null;

  const body = el("div", "d-stack");

  const sourceSection = el("div", "d-stack");
  sourceSection.append(el("span", "d-label", t("sheet.source.kind")));
  const options: { value: SourceKind; title: string; note: string; icon: string }[] = [
    { value: "pdf", title: t("sheet.source.pdf"), note: t("sheet.source.pdfNote"), icon: "file" },
    {
      value: "excerpt",
      title: t("sheet.source.excerpt"),
      note: t("sheet.source.excerptNote"),
      icon: "crop",
    },
    {
      value: "sheet",
      title: t("sheet.source.sheet"),
      note: t("sheet.source.sheetNote"),
      icon: "clipboard",
    },
    {
      value: "blank",
      title: t("sheet.source.blank"),
      note: t("sheet.source.blankNote"),
      icon: "layout",
    },
  ];
  if (mode === "new") {
    options.push({
      value: "empty",
      title: t("sheet.source.emptyProject"),
      note: t("sheet.source.emptyProjectNote"),
      icon: "folder",
    });
  }
  const sourceList = v5ChoiceGroup<SourceKind>(
    "sheet-source",
    options,
    source,
    (value) => {
      source = value;
      update();
    },
    { ariaLabel: t("sheet.source.kind"), className: "source-options d-choice-grid" },
  );
  sourceSection.append(sourceList.element);
  body.append(sourceSection);

  const fields = el("div", "d-card d-card-pad d-stack source-fields");
  fields.hidden = true;

  const templateField = el("div", "d-field");
  templateField.append(el("span", "d-label", t("sheet.source.template")));
  const templateSelect = el("select", "d-select");
  templateSelect.setAttribute("aria-label", t("sheet.source.template"));
  for (const template of SHEET_TEMPLATES) {
    const item = el("option");
    item.value = template.id;
    item.textContent = t(template.nameKey);
    templateSelect.append(item);
  }
  templateField.append(templateSelect);

  const paperField = el("div", "d-field");
  paperField.append(el("span", "d-label", t("sheet.source.paper")));
  const paperSelect = el("select", "d-select");
  paperSelect.setAttribute("aria-label", t("sheet.source.paper"));
  for (const paper of ["A3", "A2"] as const) {
    const item = el("option");
    item.value = paper;
    item.textContent = paper;
    paperSelect.append(item);
  }
  paperField.append(paperSelect);

  const nameLabel = el("span", "d-label", t("sheet.source.sheetName"));
  const nameField = el("label", "d-field");
  nameField.append(nameLabel);
  const nameInput = el("input", "d-input");
  nameInput.type = "text";
  nameInput.maxLength = 80;
  nameInput.value = t("sheet.untitled");
  nameInput.setAttribute("aria-label", t("sheet.source.sheetName"));
  nameField.append(nameInput);

  fields.append(templateField, paperField, nameField);
  body.append(fields);

  const note = el("p", "d-hint export-note");
  note.setAttribute("role", "status");
  body.append(note);

  const update = () => {
    fields.hidden = source === "pdf" || source === "excerpt" || source === "empty";
    templateField.hidden = source !== "sheet";
    nameLabel.textContent =
      mode === "new"
        ? t("sheet.source.name")
        : source === "blank"
          ? t("sheet.source.pageName")
          : t("sheet.source.sheetName");
    nameInput.setAttribute("aria-label", nameLabel.textContent);
    const excerptNeedsPicker = mode === "new" || flags.emptyProject === true;
    note.textContent =
      source === "pdf"
        ? t("sheet.source.notePdf")
        : source === "excerpt"
          ? t(excerptNeedsPicker ? "sheet.source.noteExcerptNew" : "sheet.source.noteExcerptAdd")
          : source === "empty"
            ? t("sheet.source.noteEmptyProject")
            : source === "blank"
              ? t("sheet.source.noteBlank")
              : t("sheet.source.noteSheet");
    if (primary) {
      primary.textContent =
        source === "pdf" || (source === "excerpt" && excerptNeedsPicker)
          ? t("sheet.source.chooseFile")
          : source === "excerpt"
            ? t("sheet.source.chooseArea")
            : source === "empty"
              ? t("sheet.source.createProject")
              : mode === "new"
                ? t("sheet.source.createProject")
                : source === "blank"
                  ? t("sheet.source.addBlank")
                  : t("sheet.source.addSheet");
    }
  };
  update();

  const result = await openDlg({
    title: t(mode === "new" ? "sheet.source.title.new" : "sheet.source.title.add"),
    subtitle: t(mode === "new" ? "sheet.source.subtitle.new" : "sheet.source.subtitle.add"),
    icon: "pages",
    archetype: "form",
    className: "sheet-source-window",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("sheet.source.continue"), value: "continue", primary: true },
    ],
    onValidate: () => {
      if (source !== "pdf" && source !== "excerpt" && !nameInput.value.trim()) {
        return t("sheet.source.nameRequired");
      }
      return null;
    },
    onMount: (modal) => {
      primary = modal.querySelector<HTMLButtonElement>('.dlg-foot button[data-action="continue"]');
      update();
    },
  });

  if (result !== "continue") return null;
  if (source === "pdf") return { kind: "pdf" };
  if (source === "excerpt") return { kind: "excerpt" };
  if (source === "empty") return { kind: "empty" };

  return {
    kind: "sheet",
    templateId: source === "blank" ? BLANK_TEMPLATE_ID : templateSelect.value,
    paper: paperSelect.value === "A2" ? "A2" : "A3",
    name: nameInput.value.trim().slice(0, 80) || t("sheet.untitled"),
  };
}
