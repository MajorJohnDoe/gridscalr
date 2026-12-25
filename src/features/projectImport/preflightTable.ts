import { t } from "../../i18n";
import { v5Pill } from "../dialogHost";
import { el } from "../../ui/dom";
import { icon } from "../../ui/icons";
import type { ImportPreflight } from "./preflight";
import { sourceNeedsConfirmation, type ImportSourceState } from "./relink";

/**
 * V5 DOM builders for the import preflight dialog: the source files table,
 * status pills and the counts summary card. Pure DOM assembly; the dialog
 * controller in `preflightUi.ts` owns state, async relinking and validation.
 */

export type PreflightSourceAction = "relink" | "unrelink" | "confirm" | "skip";

export interface PreflightSourceRowOptions {
  hasHost: boolean;
  /** Importable pages in the whole preflight; skipping only matters while > 0. */
  importablePages: number;
  confirmed: boolean;
  relinked: boolean;
  skipped: boolean;
  onAction: (kind: PreflightSourceAction, documentId: string) => void;
}

export interface PreflightSourcesTable {
  element: HTMLElement;
  body: HTMLTableSectionElement;
  /** Live count/state pill in the section head. */
  pill: HTMLSpanElement;
}

function statusLabel(state: ImportSourceState, confirmed: boolean, skipped: boolean): string {
  if (state.missing) {
    return skipped
      ? t("projectImport.preflight.statusSkipped")
      : t("projectImport.preflight.statusSourceMissing");
  }
  if (confirmed) return t("projectImport.preflight.statusConfirmed");
  if (state.checksumChanged && state.pageCountChanged) {
    return t("projectImport.preflight.statusChanged");
  }
  if (state.checksumChanged) return t("projectImport.preflight.statusChecksum");
  if (state.pageCountChanged) return t("projectImport.preflight.statusPageCount");
  return t("projectImport.preflight.statusReady");
}

function columnHeader(label: string, className = ""): HTMLTableCellElement {
  const th = el("th", className, label) as HTMLTableCellElement;
  th.scope = "col";
  return th;
}

export function preflightSourcesTable(): PreflightSourcesTable {
  const wrap = el("div", "d-table-wrap preflight-sources-wrap");
  const table = el("table", "d-table preflight-sources-table");
  const thead = el("thead");
  const headRow = el("tr");
  const actionsHead = el("th", "actions") as HTMLTableCellElement;
  actionsHead.scope = "col";
  actionsHead.append(el("span", "d-sr", t("projectImport.preflight.columnActions")));
  headRow.append(
    columnHeader(t("projectImport.preflight.columnFile")),
    columnHeader(t("projectImport.preflight.columnStatus")),
    columnHeader(t("projectImport.preflight.pages")),
    actionsHead,
  );
  thead.append(headRow);
  const body = el("tbody") as HTMLTableSectionElement;
  table.append(thead, body);
  wrap.append(table);
  return { element: wrap, body, pill: el("span", "preflight-sources-pill") };
}

export function preflightSourceRow(
  state: ImportSourceState,
  options: PreflightSourceRowOptions,
): HTMLTableRowElement {
  const accepted = options.confirmed;
  const changed = sourceNeedsConfirmation(state) && !accepted;
  const row = el(
    "tr",
    `preflight-document${state.missing ? " is-missing" : ""}${changed ? " is-changed" : ""}`,
  ) as HTMLTableRowElement;
  row.dataset.document = state.documentId;

  const fileCell = el("td");
  const file = el("div", "preflight-file");
  const main = el("span", "cell-main");
  const mark = el("span", "preflight-file-icon");
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = icon("file", 14);
  main.append(
    mark,
    el("span", "preflight-document-name", state.name || t("projectImport.unknownDocument")),
  );
  file.append(main);
  if (state.pageCountChanged && state.actualPageCount !== null) {
    file.append(
      el(
        "span",
        "d-hint preflight-document-pagecount",
        t("projectImport.preflight.sourcePageCountChanged", {
          actual: state.actualPageCount,
          expected: state.expectedPageCount,
        }),
      ),
    );
  }
  fileCell.append(file);

  const statusCell = el("td");
  const status = v5Pill(
    statusLabel(state, accepted, options.skipped),
    state.missing || changed ? "warn" : accepted ? "success" : "neutral",
  );
  status.classList.add("preflight-status");
  if (state.missing) status.classList.add("is-missing");
  statusCell.append(status);

  const pagesCell = el("td");
  pagesCell.append(
    el(
      "span",
      "d-hint preflight-document-pages",
      state.missing
        ? t("projectImport.preflight.sourcePagesMissing", { count: state.selectedPages })
        : t("projectImport.preflight.sourcePages", {
            importable: state.importablePages,
            selected: state.selectedPages,
          }),
    ),
  );

  const actionsCell = el("td", "actions");
  const actions = el("div", "preflight-document-actions");
  const actionButton = (
    label: string,
    kind: PreflightSourceAction,
    variant?: "is-outline" | "is-ghost",
  ): HTMLButtonElement => {
    const button = el(
      "button",
      `d-btn is-small${variant ? ` ${variant}` : ""} preflight-action`,
      label,
    ) as HTMLButtonElement;
    button.type = "button";
    button.dataset.document = state.documentId;
    button.dataset.action = kind;
    button.dataset.focus = `${state.documentId}:${kind}`;
    button.addEventListener("click", () => options.onAction(kind, state.documentId));
    return button;
  };
  if (options.hasHost && state.kind === "pdf") {
    if (state.missing || sourceNeedsConfirmation(state) || options.relinked) {
      actions.append(actionButton(t("projectImport.preflight.relink"), "relink", "is-outline"));
    }
    if (options.relinked) {
      actions.append(actionButton(t("projectImport.preflight.unrelink"), "unrelink", "is-ghost"));
    }
  }
  // A missing source is never skipped silently: its selected pages can be
  // committed only after a relink or an explicit skip. Skipping only matters
  // while another document still contributes an importable page.
  if (state.missing && options.importablePages > 0) {
    actions.append(
      actionButton(
        options.skipped
          ? t("projectImport.preflight.unskipMissing")
          : t("projectImport.preflight.skipMissing"),
        "skip",
        "is-ghost",
      ),
    );
  }
  if (sourceNeedsConfirmation(state) && !accepted) {
    actions.append(actionButton(t("projectImport.preflight.confirmChanged"), "confirm"));
  }
  if (actions.childElementCount) actionsCell.append(actions);

  row.append(fileCell, statusCell, pagesCell, actionsCell);
  return row;
}

export function preflightCountsCard(preflight: ImportPreflight): HTMLElement {
  const card = el("div", "d-card preflight-counts-card");
  const row = el("div", "d-card-pad d-inline preflight-counts-row");
  const pill = (label: string, count: number): HTMLSpanElement => {
    const node = v5Pill(
      t("projectImport.preflight.countPill", {
        label,
        count,
      }),
    );
    node.classList.add("preflight-count-pill");
    return node;
  };
  row.append(
    pill(t("projectImport.preflight.pages"), preflight.pages),
    pill(t("projectImport.preflight.items"), preflight.items),
    pill(t("projectImport.preflight.documents"), preflight.documents),
    pill(t("projectImport.preflight.categories"), preflight.categories),
    pill(t("projectImport.preflight.countTypes"), preflight.countTypes),
    pill(t("projectImport.preflight.lineTypes"), preflight.lineTypes),
    pill(t("projectImport.preflight.assets"), preflight.assets),
  );
  card.append(row);
  return card;
}
