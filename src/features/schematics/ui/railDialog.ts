import { t } from "../../../i18n";
import { store } from "../../../state/store";
import { openDlg, v5Check } from "../../dialogHost";
import { el } from "../../../ui/dom";
import { findItem } from "../../../model/layers";
import { makeId } from "../../../model/calibration";
import { defaultRailRows, setRailItemOptions, type RailPreset } from "../../../model/rail";
import type { RailRow } from "../../../model/types";

/** Edits the rows, labels, legends and display options of one I/O rail. */
export async function openRailDialog(itemId: string): Promise<void> {
  const project = store.project;
  const found = project ? findItem(project, itemId) : undefined;
  if (!found || found.item.kind !== "rail") return;

  let rows: RailRow[] = (found.item.rows?.length ? found.item.rows : defaultRailRows()).map(
    (row) => ({ ...row }),
  );
  let showBadges = found.item.showBadges !== false;
  let showLegend = found.item.showLegend !== false;

  const body = el("div", "d-stack rail-dialog");

  const presetRow = el("div", "d-inline rail-presets");
  for (const [preset, label] of [
    ["plc", t("rail.dialog.presetPlc")],
    ["duc", t("rail.dialog.presetDuc")],
  ] as const) {
    const button = el("button", "d-btn is-small is-outline", label);
    button.type = "button";
    button.addEventListener("click", () => {
      rows = defaultRailRows(preset as RailPreset);
      renderRows();
    });
    presetRow.append(button);
  }
  body.append(presetRow);

  const rowsHead = el("div", "d-head-row rail-rows-head");
  rowsHead.append(el("h3", "d-section-title", t("rail.dialog.rows")));
  const addWrap = el("div", "d-inline rail-add-row");
  const addButton = el("button", "d-btn is-small is-outline", t("rail.dialog.addRow"));
  addButton.type = "button";
  addWrap.append(addButton);
  rowsHead.append(addWrap);
  body.append(rowsHead);

  const rowsWrap = el("div", "d-table-wrap rail-table-wrap");
  const table = el("table", "d-table rail-table");
  const thead = el("thead");
  const headRow = el("tr");
  for (const [label, className] of [
    [t("rail.dialog.row"), "rail-number"],
    [t("rail.dialog.label"), "rail-label-head"],
    [t("rail.dialog.legend"), "rail-legend-head"],
    [t("rail.dialog.actions"), "actions"],
  ] as const) {
    const th = el("th", className, label);
    th.scope = "col";
    headRow.append(th);
  }
  thead.append(headRow);
  const tbody = el("tbody");
  table.append(thead, tbody);
  rowsWrap.append(table);
  body.append(rowsWrap);

  const focusRow = (rowId: string, selector = ".rail-label") => {
    const row = [...rowsWrap.querySelectorAll<HTMLTableRowElement>("tr.rail-row")].find(
      (entry) => entry.dataset.railRowId === rowId,
    );
    row?.querySelector<HTMLElement>(selector)?.focus();
  };

  const renderRows = () => {
    tbody.replaceChildren();
    rows.forEach((row, index) => {
      const line = el("tr", "rail-row");
      line.dataset.railRowId = row.id;
      const number = el("td", "rail-number", String(index + 1));

      const label = el("input", "d-input rail-label") as HTMLInputElement;
      label.type = "text";
      label.maxLength = 20;
      label.value = row.label;
      label.placeholder = t("rail.dialog.label");
      label.setAttribute("aria-label", t("rail.dialog.label"));
      label.addEventListener("input", () => {
        row.label = label.value;
      });

      const legend = el("input", "d-input rail-legend") as HTMLInputElement;
      legend.type = "text";
      legend.maxLength = 80;
      legend.value = row.legend ?? "";
      legend.placeholder = t("rail.dialog.legend");
      legend.setAttribute("aria-label", t("rail.dialog.legend"));
      legend.addEventListener("input", () => {
        row.legend = legend.value;
      });

      const actions = el("td", "actions rail-row-actions");

      const up = el("button", "d-iconbtn sm rail-move-up", "↑");
      up.type = "button";
      up.title = t("rail.dialog.moveUp");
      up.setAttribute("aria-label", t("rail.dialog.moveUp"));
      up.disabled = index === 0;
      up.addEventListener("click", () => {
        if (index === 0) return;
        [rows[index - 1], rows[index]] = [rows[index], rows[index - 1]];
        renderRows();
        focusRow(row.id);
      });

      const down = el("button", "d-iconbtn sm rail-move-down", "↓");
      down.type = "button";
      down.title = t("rail.dialog.moveDown");
      down.setAttribute("aria-label", t("rail.dialog.moveDown"));
      down.disabled = index === rows.length - 1;
      down.addEventListener("click", () => {
        if (index >= rows.length - 1) return;
        [rows[index + 1], rows[index]] = [rows[index], rows[index + 1]];
        renderRows();
        focusRow(row.id);
      });

      const remove = el("button", "d-iconbtn sm rail-remove", "×");
      remove.type = "button";
      remove.title = t("rail.dialog.remove");
      remove.setAttribute("aria-label", t("rail.dialog.remove"));
      remove.disabled = rows.length <= 1;
      remove.addEventListener("click", () => {
        if (rows.length <= 1) return;
        const next = rows[index + 1] ?? rows[index - 1];
        rows.splice(index, 1);
        renderRows();
        if (next) focusRow(next.id);
      });

      const labelCell = el("td", "rail-label-cell");
      labelCell.append(label);
      const legendCell = el("td", "rail-legend-cell");
      legendCell.append(legend);
      actions.append(up, down, remove);
      line.append(number, labelCell, legendCell, actions);
      tbody.append(line);
    });
  };
  renderRows();

  addButton.addEventListener("click", () => {
    const row: RailRow = { id: makeId("row"), label: "", legend: "" };
    rows.push(row);
    renderRows();
    focusRow(row.id);
  });

  const options = el("div", "d-card d-card-pad d-stack rail-options");
  options.append(
    v5Check(t("rail.dialog.showBadges"), showBadges, (checked) => {
      showBadges = checked;
    }).element,
    v5Check(t("rail.dialog.showLegend"), showLegend, (checked) => {
      showLegend = checked;
    }).element,
  );
  body.append(options);

  const result = await openDlg({
    title: t("rail.dialog.title"),
    subtitle: t("rail.dialog.subtitle"),
    icon: "rail",
    archetype: "standard",
    className: "rail-dialog-window",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("common.apply"), value: "apply", primary: true },
    ],
    onValidate: () => (rows.some((row) => !row.label.trim()) ? t("rail.dialog.emptyLabel") : null),
  });
  if (result !== "apply") return;

  store.mutate((current) => {
    setRailItemOptions(current, itemId, { rows, showBadges, showLegend });
  }, "change");
}
