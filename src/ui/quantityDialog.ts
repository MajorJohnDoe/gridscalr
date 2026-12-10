import { store } from "../state/store";
import { el, option } from "./dom";
import { icon } from "./icons";
import { showModal } from "./dialogs";
import type { PanelActions } from "./panels";
import {
  mountQuantities,
  quantityExportScope,
  setQuantityExportScope,
  unmountQuantities,
} from "../features/quantities";
import { t } from "../i18n";

export function openQuantitiesDialog(actions: PanelActions): void {
  if (!store.project) return;
  const body = el("div", "quantity-dialog");
  const toolbar = el("div", "quantity-dialog-toolbar");
  const exportCsv = el("button", "btn btn-small", t("quantityDialog.csv"));
  exportCsv.type = "button";
  exportCsv.innerHTML = `${icon("csv", 13)}<span>${t("quantityDialog.csv")}</span>`;
  exportCsv.title = t("quantityDialog.csvTitle");
  exportCsv.addEventListener("click", () => actions.exportAs("quantity-csv"));
  const exportExcel = el("button", "btn btn-small", t("quantityDialog.excel"));
  exportExcel.type = "button";
  exportExcel.innerHTML = `${icon("file", 13)}<span>${t("quantityDialog.excel")}</span>`;
  exportExcel.title = t("quantityDialog.excelTitle");
  exportExcel.addEventListener("click", () => actions.exportAs("quantity-xlsx"));
  const exportPdf = el("button", "btn btn-small", t("quantityDialog.pdf"));
  exportPdf.type = "button";
  exportPdf.innerHTML = `${icon("file", 13)}<span>${t("quantityDialog.pdf")}</span>`;
  exportPdf.title = t("quantityDialog.pdfTitle");
  exportPdf.addEventListener("click", () => actions.exportAs("quantity-pdf"));
  // The same shared scope state as the Takeoff tab export bar: whichever
  // surface the user exports from, the file holds the scope shown here.
  const scopeSelect = el("select", "select takeoff-export-scope");
  scopeSelect.setAttribute("aria-label", t("schedules.export.scope"));
  const scope = quantityExportScope();
  scopeSelect.append(
    option("shown", t("schedules.export.scopeShown"), scope === "shown"),
    option("all", t("schedules.export.scopeAll"), scope === "all"),
  );
  scopeSelect.value = scope;
  scopeSelect.addEventListener("change", () => {
    setQuantityExportScope(scopeSelect.value === "shown" ? "shown" : "all");
  });
  toolbar.append(scopeSelect, exportCsv, exportExcel, exportPdf);

  const host = el("div", "quantity-dialog-body");
  body.append(toolbar, host);
  mountQuantities(host);

  void showModal({
    title: t("quantityDialog.title"),
    subtitle: t("quantityDialog.subtitle"),
    body,
    wide: true,
    className: "modal-quantities",
    actions: [{ label: t("common.close"), value: "close", primary: true }],
    onClose: unmountQuantities,
  });
}
