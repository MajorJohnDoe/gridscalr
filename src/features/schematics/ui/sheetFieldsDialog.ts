import { t } from "../../../i18n";
import { store } from "../../../state/store";
import { openDlg, v5Pill, v5Stack } from "../../dialogHost";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { toast } from "../../../ui/toast";
import { pageCalibration, pageScale, scaleRatio } from "../../../model/calibration";
import { pageIdAt } from "../../../model/pages";
import { formatScaleRatio } from "../../../model/units";
import type { SheetPaperSize } from "../../../model/types";
import { setSheetFields, templateDocumentForPage } from "../model/sheetDocument";
import {
  resolveSheetLabels,
  revisionFieldId,
  SHEET_FIELD,
  sheetTemplateFor,
  TABLE_COLUMNS,
  tableFieldId,
  type RevisionColumn,
  type SheetLabels,
  type SheetTemplateSpec,
} from "../model/sheetTemplate";

export interface SheetFieldsDialogOptions {
  onChangePaper?: (paper: SheetPaperSize) => void | Promise<void>;
}

function labels(): SheetLabels {
  return resolveSheetLabels((key) => t(key));
}

function card(title: string, pad: HTMLElement, headExtra?: HTMLElement): HTMLElement {
  const wrap = el("section", "d-card sheet-fields-card");
  const head = el("div", "d-card-head");
  head.append(el("span", "d-grow d-card-title", title));
  if (headExtra) head.append(headExtra);
  wrap.append(head, pad);
  return wrap;
}

function fieldRow(
  parent: HTMLElement,
  inputs: Map<string, HTMLInputElement | HTMLTextAreaElement>,
  label: string,
  id: string,
  value: string,
  multiline = false,
): void {
  const wrapper = el("div", "d-field");
  wrapper.append(el("span", "d-label", label));
  const input: HTMLInputElement | HTMLTextAreaElement = multiline
    ? el("textarea", "d-textarea sheet-field-textarea")
    : el("input", "d-input sheet-field-input");
  if (input instanceof HTMLInputElement) input.type = "text";
  input.maxLength = 500;
  input.value = value;
  input.dataset.fieldId = id;
  input.setAttribute("aria-label", label);
  if (multiline) {
    (input as HTMLTextAreaElement).rows = 2;
    input.style.resize = "vertical";
    input.style.minHeight = "52px";
    input.style.whiteSpace = "pre-wrap";
  }
  wrapper.append(input);
  inputs.set(id, input);
  parent.append(wrapper);
}

function revisionGrid(
  parent: HTMLElement,
  inputs: Map<string, HTMLInputElement | HTMLTextAreaElement>,
  values: Record<string, string>,
  sheetLabels: SheetLabels,
): void {
  const cardBody = el("div", "sheet-fields-revisions");
  const grid = el("div", "d-sheet-grid sheet-field-grid");
  grid.append(el("span"));
  for (const label of [sheetLabels.bet, sheetLabels.rev, sheetLabels.date, sheetLabels.sign]) {
    grid.append(el("span", "d-label", label));
  }

  const columns: RevisionColumn[] = ["bet", "rev", "date", "sign"];
  const columnLabels: Record<RevisionColumn, string> = {
    bet: sheetLabels.bet,
    rev: sheetLabels.rev,
    date: sheetLabels.date,
    sign: sheetLabels.sign,
  };
  for (let row = 1; row <= 4; row += 1) {
    grid.append(el("span", "d-label", String(row)));
    for (const column of columns) {
      const id = revisionFieldId(row, column);
      const input = el("input", "d-input sheet-field-input");
      input.type = "text";
      input.maxLength = 500;
      input.value = values[id] ?? "";
      input.dataset.fieldId = id;
      input.setAttribute(
        "aria-label",
        `${t("sheet.field.revision", { row })} · ${columnLabels[column]}`,
      );
      inputs.set(id, input);
      grid.append(input);
    }
  }
  cardBody.append(grid);
  parent.append(cardBody);
}

function tableGrid(
  parent: HTMLElement,
  inputs: Map<string, HTMLInputElement | HTMLTextAreaElement>,
  spec: SheetTemplateSpec,
  values: Record<string, string>,
  sheetLabels: SheetLabels,
): void {
  const tableFields = spec.fields.filter((field) => field.id.startsWith("table."));
  if (!tableFields.length) return;

  const rows = Math.max(
    1,
    ...tableFields.map((field) => {
      const match = /^table\.r(\d+)\.c\d+$/.exec(field.id);
      return match ? Number(match[1]) : 1;
    }),
  );

  const head = el("div", "d-card-head");
  head.append(el("span", "d-grow d-card-title", t("sheet.dialog.table")));
  const wrap = el("div", "d-sheet-table-scroll");
  const grid = el("div", "d-sheet-table-grid");
  grid.style.gridTemplateColumns = `auto repeat(${TABLE_COLUMNS.length}, minmax(84px, 1fr))`;

  grid.append(el("span"));
  for (const column of TABLE_COLUMNS) {
    grid.append(el("span", "d-label", sheetLabels.table?.[column.key] ?? ""));
  }

  for (let row = 1; row <= rows; row += 1) {
    grid.append(el("span", "d-label", String(row)));
    for (let column = 1; column <= TABLE_COLUMNS.length; column += 1) {
      const id = tableFieldId(row, column);
      const input = el("input", "d-input sheet-field-input");
      input.type = "text";
      input.maxLength = 500;
      input.value = values[id] ?? "";
      input.dataset.fieldId = id;
      const columnLabel = sheetLabels.table?.[TABLE_COLUMNS[column - 1].key] ?? "";
      input.setAttribute(
        "aria-label",
        `${t("sheet.dialog.table")} ${row}${columnLabel ? ` · ${columnLabel}` : ""}`,
      );
      inputs.set(id, input);
      grid.append(input);
    }
  }

  wrap.append(grid);
  const card = el("section", "d-card sheet-fields-table-card");
  card.append(head, wrap);
  parent.append(card);
}

/** Opens the editable field form for one template sheet. */
export async function openSheetFieldsDialog(
  page: number,
  options: SheetFieldsDialogOptions = {},
): Promise<void> {
  const project = store.project;
  if (!project) return;
  const document = templateDocumentForPage(project, page);
  if (!document?.template) return;
  const pageId = pageIdAt(project, page);
  if (!pageId) return;
  const sheetLabels = labels();
  const spec = sheetTemplateFor(document.template.id, document.template.paper, sheetLabels);
  if (!spec) {
    toast(t("sheet.template.unknown"), "warning");
    return;
  }

  const values = { ...document.template.fields };
  const originalPaper = document.template.paper;
  const inputs = new Map<string, HTMLInputElement | HTMLTextAreaElement>();
  const body = v5Stack("sheet-fields-dialog");
  body.append(el("p", "d-hint sheet-fields-note", t("sheet.dialog.note")));

  const paperWrap = el("div", "d-field sheet-fields-paper");
  paperWrap.append(el("span", "d-label", t("sheet.source.paper")));
  const paperSelect = el("select", "d-select sheet-fields-paper-select");
  paperSelect.setAttribute("aria-label", t("sheet.source.paper"));
  for (const paper of ["A3", "A2"] as const) {
    const item = el("option");
    item.value = paper;
    item.textContent = paper;
    item.selected = paper === originalPaper;
    paperSelect.append(item);
  }
  paperWrap.append(paperSelect);

  const projectPad = el("div", "d-card-pad d-stack sheet-fields-project");
  projectPad.append(paperWrap);
  fieldRow(
    projectPad,
    inputs,
    t("sheet.field.projectName"),
    SHEET_FIELD.projectName,
    values[SHEET_FIELD.projectName] ?? "",
    true,
  );
  fieldRow(
    projectPad,
    inputs,
    t("sheet.field.projectLogo"),
    SHEET_FIELD.projectLogo,
    values[SHEET_FIELD.projectLogo] ?? "",
  );
  fieldRow(
    projectPad,
    inputs,
    t("sheet.field.details"),
    SHEET_FIELD.details,
    values[SHEET_FIELD.details] ?? "",
    true,
  );
  body.append(card(t("sheet.dialog.project"), projectPad));

  const titlePad = el("div", "d-card-pad d-stack sheet-fields-title-block");
  for (const [field, label] of [
    [SHEET_FIELD.handledBy, t("sheet.field.handledBy")],
    [SHEET_FIELD.card, t("sheet.field.card")],
    [SHEET_FIELD.date, t("sheet.field.date")],
    [SHEET_FIELD.system, t("sheet.field.system")],
    [SHEET_FIELD.assignment, t("sheet.field.assignment")],
    [SHEET_FIELD.page, t("sheet.field.page")],
  ] as const) {
    fieldRow(titlePad, inputs, label, field, values[field] ?? "");
  }
  body.append(card(t("sheet.dialog.titleBlock"), titlePad));

  const scaleSnapshot = pageScale(project, pageId);
  const calibration = pageCalibration(project, pageId);
  const scaleText = scaleSnapshot
    ? formatScaleRatio(scaleRatio(scaleSnapshot))
    : t("unit.notCalibrated");
  const derived = el("div", "d-card sheet-fields-derived");
  const derivedRow = el("div", "d-row sheet-fields-scale-row");
  const derivedMark = el("span", "d-thumb");
  derivedMark.setAttribute("aria-hidden", "true");
  derivedMark.innerHTML = icon("lock", 16);
  const derivedText = el("span", "d-row-text");
  derivedText.append(
    el("span", "d-row-title", t("sheet.dialog.scale", { scale: scaleText })),
    el("span", "d-row-help", t("sheet.dialog.scaleHint")),
  );
  derivedRow.dataset.calibration = calibration ? "present" : "missing";
  derivedRow.replaceChildren(
    derivedMark,
    derivedText,
    v5Pill(t("sheet.dialog.scaleDerived"), "neutral"),
  );
  derived.append(derivedRow);
  body.append(derived);

  const revisionsWrap = el("section", "d-card sheet-fields-card sheet-fields-revisions-card");
  const revisionsHead = el("div", "d-card-head");
  revisionsHead.append(el("span", "d-grow d-card-title", t("sheet.dialog.revisions")));
  revisionsWrap.append(revisionsHead);
  revisionGrid(revisionsWrap, inputs, values, sheetLabels);
  body.append(revisionsWrap);

  tableGrid(body, inputs, spec, values, sheetLabels);

  const result = await openDlg({
    title: t("sheet.dialog.title"),
    subtitle: t("sheet.dialog.subtitle", { page }),
    icon: "pages",
    archetype: "standard",
    className: "sheet-fields-dialog-window",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("common.apply"), value: "apply", primary: true },
    ],
  });
  if (result !== "apply") return;

  const next = { ...values };
  for (const [id, input] of inputs) next[id] = input.value;
  store.mutate((current) => {
    setSheetFields(current, pageId, next);
  }, "change");

  const paper: SheetPaperSize = paperSelect.value === "A2" ? "A2" : "A3";
  if (paper !== originalPaper && options.onChangePaper) {
    try {
      await options.onChangePaper(paper);
    } catch (error) {
      console.error("sheet paper change failed", error);
      toast(t("sheet.paperFailed"), "warning");
    }
  }
}
