import { store } from "../state/store";
import { el } from "./dom";
import { closeActiveModal, showModal } from "./dialogs";
import type { PanelActions } from "./panels";
import { mountQuantities, unmountQuantities } from "../features/quantities";
import { t } from "../i18n";

type QuantityExportKind = "quantity-csv" | "quantity-xlsx" | "quantity-pdf";

/** The Order dialog: summary first, the export actions in the footer. */
export function openQuantitiesDialog(actions: PanelActions): void {
  if (!store.project) return;
  const body = el("div", "quantity-dialog");
  const host = el("div", "quantity-dialog-body");
  body.append(host);
  mountQuantities(host, {
    onShowTakeoffExcluded: () => {
      closeActiveModal();
      actions.showTakeoffExcludedMarkups();
    },
  });

  void showModal({
    title: t("quantityDialog.title"),
    subtitle: t("quantityDialog.subtitle"),
    body,
    wide: true,
    className: "modal-quantities",
    actions: [
      { label: t("common.close"), value: "close", ghost: true },
      { label: t("quantityDialog.csv"), value: "quantity-csv" },
      { label: t("quantityDialog.excel"), value: "quantity-xlsx" },
      { label: t("quantityDialog.pdf"), value: "quantity-pdf", primary: true },
    ],
    onClose: unmountQuantities,
  }).then((value) => {
    if (value === "quantity-csv" || value === "quantity-xlsx" || value === "quantity-pdf") {
      actions.exportAs(value as QuantityExportKind);
    }
  });
}
