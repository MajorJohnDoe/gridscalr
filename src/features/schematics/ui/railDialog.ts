import { t } from "../../../i18n";
import { store } from "../../../state/store";
import { openDlg } from "../../dialogHost";
import { el } from "../../../ui/dom";
import { findItem } from "../../../model/layers";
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

  const rowsHead = el("div", "d-head-row");
  rowsHead.append(el("h3", "d-section-title", t("rail.dialog.rows")));
  body.append(rowsHead);
  const rowsWrap = el("div", "d-card rail-rows");
  body.append(rowsWrap);

  const renderRows = () => {
    rowsWrap.replaceChildren();
    rows.forEach((row, index) => {
      const line = el("div", "d-row rail-row");
      line.style.display = "grid";
      line.style.gridTemplateColumns = "auto minmax(70px, 1fr) minmax(120px, 2fr) auto auto auto";
      line.style.gap = "6px";
      line.style.alignItems = "center";
      line.append(el("span", "d-label", String(index + 1)));

      const label = el("input", "d-input");
      label.type = "text";
      label.maxLength = 20;
      label.value = row.label;
      label.placeholder = t("rail.dialog.label");
      label.setAttribute("aria-label", t("rail.dialog.label"));
      label.addEventListener("input", () => {
        row.label = label.value;
      });

      const legend = el("input", "d-input");
      legend.type = "text";
      legend.maxLength = 80;
      legend.value = row.legend ?? "";
      legend.placeholder = t("rail.dialog.legend");
      legend.setAttribute("aria-label", t("rail.dialog.legend"));
      legend.addEventListener("input", () => {
        row.legend = legend.value;
      });

      const up = el("button", "d-iconbtn sm rail-move-up", "↑");
      up.type = "button";
      up.title = t("rail.dialog.moveUp");
      up.setAttribute("aria-label", t("rail.dialog.moveUp"));
      up.disabled = index === 0;
      up.addEventListener("click", () => {
        if (index === 0) return;
        [rows[index - 1], rows[index]] = [rows[index], rows[index - 1]];
        renderRows();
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
      });

      const remove = el("button", "d-iconbtn sm rail-remove", "×");
      remove.type = "button";
      remove.title = t("rail.dialog.remove");
      remove.setAttribute("aria-label", t("rail.dialog.remove"));
      remove.disabled = rows.length <= 1;
      remove.addEventListener("click", () => {
        rows.splice(index, 1);
        renderRows();
      });

      line.append(label, legend, up, down, remove);
      rowsWrap.append(line);
    });

    const add = el("div", "d-card-pad d-inline rail-add-row");
    const addButton = el("button", "d-btn is-small is-outline", t("rail.dialog.addRow"));
    addButton.type = "button";
    addButton.addEventListener("click", () => {
      rows.push({ id: `row_${rows.length + 1}`, label: "", legend: "" });
      renderRows();
    });
    add.append(addButton);
    rowsWrap.append(add);
  };
  renderRows();

  const options = el("div", "d-card d-card-pad d-stack rail-options");
  const badgeRow = el("label", "d-check");
  const badgeToggle = el("input");
  badgeToggle.type = "checkbox";
  badgeToggle.checked = showBadges;
  badgeToggle.addEventListener("change", () => {
    showBadges = badgeToggle.checked;
  });
  badgeRow.append(badgeToggle, el("span", "", t("rail.dialog.showBadges")));
  const legendRow = el("label", "d-check");
  const legendToggle = el("input");
  legendToggle.type = "checkbox";
  legendToggle.checked = showLegend;
  legendToggle.addEventListener("change", () => {
    showLegend = legendToggle.checked;
  });
  legendRow.append(legendToggle, el("span", "", t("rail.dialog.showLegend")));
  options.append(badgeRow, legendRow);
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
