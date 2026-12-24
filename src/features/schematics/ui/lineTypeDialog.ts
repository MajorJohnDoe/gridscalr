import { makeId } from "../../../model/calibration";
import { normalizeColor } from "../../../model/color";
import { normalizeLineTypes, setLineTypes } from "../../../model/lineTypes";
import type { LineType } from "../../../model/types";
import { store } from "../../../state/store";
import { el } from "../../../ui/dom";
import { t } from "../../../i18n";
import { formatNumber } from "../../../i18n/format";
import { openDlg, v5Search, v5Stack } from "../../dialogHost";
import {
  buildLineTypeEditor,
  DEFAULT_LINE_TYPE_COLOR,
  lineTypeIconSpan,
  lineTypeSelectLabel,
  lineTypeStyleLabel,
} from "./lineTypeEditor";

type DraftLineType = LineType;

/** Edits the project media classes. Existing pipes keep their stored style. */
export async function openLineTypeDialog(): Promise<void> {
  const project = store.project;
  if (!project) return;
  const types: DraftLineType[] = project.lineTypes.map((entry) => ({ ...entry }));
  let query = "";
  let selectedId = types[0]?.id ?? "";

  const body = v5Stack("line-type-dialog");
  const search = v5Search(
    t("lineType.dialog.searchAria"),
    t("lineType.dialog.searchPlaceholder"),
    (value) => {
      query = value;
      syncFilter();
    },
  );
  search.element.classList.add("line-type-search");
  const count = el("span", "d-tiny d-muted line-type-count");
  const add = el("button", "d-btn is-primary is-small line-type-add", t("lineType.dialog.add"));
  add.type = "button";
  add.prepend(lineTypeIconSpan("plus"));
  add.addEventListener("click", () => {
    const created: DraftLineType = {
      id: makeId("line"),
      name: t("lineType.dialog.newName"),
      color: DEFAULT_LINE_TYPE_COLOR,
      widthPt: 2,
      style: "solid",
    };
    types.push(created);
    selectedId = created.id;
    query = "";
    search.input.value = "";
    renderTable();
    renderEditor();
    editorNameInput?.focus();
  });
  const toolbar = el("div", "d-toolbar line-type-toolbar");
  toolbar.append(search.element, count, add);

  const tableWrap = el("div", "d-table-wrap line-type-table-wrap");
  const table = el("table", "d-table line-type-table");
  const thead = el("thead");
  const headRow = el("tr");
  for (const [label, className] of [
    [t("lineType.dialog.name"), ""],
    [t("lineType.dialog.color"), ""],
    [t("lineType.dialog.width"), "num"],
    [t("lineType.dialog.style"), ""],
  ] as const) {
    const th = el("th", className, label);
    th.scope = "col";
    headRow.append(th);
  }
  thead.append(headRow);
  const tbody = el("tbody");
  table.append(thead, tbody);
  tableWrap.append(table);
  const empty = el("p", "d-empty-inline line-type-empty", t("lineType.dialog.noMatches"));
  empty.hidden = true;
  const tableHost = el("div", "line-type-table-host");
  tableHost.append(tableWrap, empty);
  const editorHost = el("div", "line-type-editor-host");
  body.append(toolbar, tableHost, editorHost);

  interface RowRef {
    row: HTMLTableRowElement;
    button: HTMLButtonElement;
    colorCode: HTMLElement;
    swatch: HTMLElement;
    width: HTMLElement;
    style: HTMLElement;
  }
  const rowRefs = new Map<string, RowRef>();
  let editorNameInput: HTMLInputElement | null = null;

  const selectedType = (): DraftLineType | undefined =>
    types.find((entry) => entry.id === selectedId) ?? types[0];

  function visibleTypes(): DraftLineType[] {
    const needle = query.trim().toLowerCase();
    if (!needle) return types;
    return types.filter((type) =>
      [type.name, type.color, String(type.widthPt), lineTypeStyleLabel(type.style)]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }

  function updateRow(type: DraftLineType): void {
    const ref = rowRefs.get(type.id);
    if (!ref) return;
    ref.button.textContent = type.name;
    ref.button.setAttribute("aria-label", lineTypeSelectLabel(type.name));
    const color = normalizeColor(type.color, DEFAULT_LINE_TYPE_COLOR);
    ref.swatch.style.setProperty("--line-color", color);
    ref.colorCode.textContent = color;
    ref.width.textContent = formatNumber(type.widthPt, 2);
    ref.style.textContent = lineTypeStyleLabel(type.style);
  }

  function paintSelection(): void {
    for (const [id, ref] of rowRefs) {
      const active = id === selectedId;
      ref.row.classList.toggle("is-selected", active);
      ref.button.setAttribute("aria-pressed", String(active));
    }
  }

  function selectType(id: string): void {
    if (!types.some((entry) => entry.id === id) || selectedId === id) return;
    selectedId = id;
    paintSelection();
    renderEditor();
  }

  function renderTable(): void {
    rowRefs.clear();
    tbody.replaceChildren();
    count.textContent = t("lineType.dialog.count", { count: types.length });
    const visible = visibleTypes();
    const noRows = visible.length === 0 && types.length > 0;
    tableWrap.hidden = noRows;
    empty.hidden = !noRows;
    visible.forEach((type) => {
      const row = el("tr", "line-type-row");
      row.dataset.lineTypeId = type.id;
      const nameCell = el("td");
      const select = el("button", "d-btn is-small is-ghost line-type-select", type.name);
      select.type = "button";
      select.setAttribute("aria-label", lineTypeSelectLabel(type.name));
      select.setAttribute("aria-pressed", String(type.id === selectedId));
      select.addEventListener("click", (event) => {
        event.stopPropagation();
        selectType(type.id);
      });
      select.addEventListener("keydown", (event) => {
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
        const items = visibleTypes();
        const current = items.findIndex((entry) => entry.id === type.id);
        if (current < 0 || !items.length) return;
        event.preventDefault();
        const next =
          event.key === "Home"
            ? 0
            : event.key === "End"
              ? items.length - 1
              : Math.max(
                  0,
                  Math.min(items.length - 1, current + (event.key === "ArrowDown" ? 1 : -1)),
                );
        const target = items[next];
        if (!target) return;
        selectType(target.id);
        rowRefs.get(target.id)?.button.focus();
      });
      nameCell.append(select);

      const colorCell = el("td");
      const colorWrap = el("span", "d-inline line-type-color-cell");
      const swatch = el("span", "line-type-swatch");
      swatch.setAttribute("aria-hidden", "true");
      const initialColor = normalizeColor(type.color, DEFAULT_LINE_TYPE_COLOR);
      swatch.style.setProperty("--line-color", initialColor);
      const colorCode = el("span", "d-color-hex line-type-color-code", initialColor);
      colorWrap.append(swatch, colorCode);
      colorCell.append(colorWrap);

      const widthCell = el("td", "num line-type-width-cell", formatNumber(type.widthPt, 2));
      const styleCell = el("td", "line-type-style-cell", lineTypeStyleLabel(type.style));
      row.append(nameCell, colorCell, widthCell, styleCell);
      row.addEventListener("click", (event) => {
        if ((event.target as Element | null)?.closest("button")) return;
        selectType(type.id);
      });
      tbody.append(row);
      rowRefs.set(type.id, {
        row,
        button: select,
        colorCode,
        swatch,
        width: widthCell,
        style: styleCell,
      });
    });
    paintSelection();
  }

  function removeType(type: DraftLineType): void {
    if (types.length <= 1) return;
    const index = types.indexOf(type);
    if (index < 0) return;
    types.splice(index, 1);
    if (selectedId === type.id) {
      selectedId = (types[Math.min(index, types.length - 1)] ?? types[0]).id;
    }
    renderTable();
    renderEditor();
    (rowRefs.get(selectedId)?.button ?? search.input).focus();
  }

  function renderEditor(): void {
    editorHost.replaceChildren();
    editorNameInput = null;
    const type = selectedType();
    if (!type || !visibleTypes().some((entry) => entry.id === type.id)) {
      editorHost.hidden = true;
      return;
    }
    editorHost.hidden = false;
    selectedId = type.id;
    const editor = buildLineTypeEditor({
      type,
      canRemove: types.length > 1,
      onChange: updateRow,
      onRemove: () => removeType(type),
    });
    editorHost.append(editor.element);
    editorNameInput = editor.nameInput;
  }

  function syncFilter(): void {
    const visible = visibleTypes();
    if (visible.length && !visible.some((entry) => entry.id === selectedId)) {
      selectedId = visible[0].id;
    }
    renderTable();
    renderEditor();
  }

  renderTable();
  renderEditor();

  const result = await openDlg({
    title: t("lineType.dialog.title"),
    subtitle: t("lineType.dialog.subtitle"),
    icon: "line",
    archetype: "standard",
    className: "line-type-dialog-window",
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("common.apply"), value: "apply", primary: true },
    ],
    onValidate: () =>
      types.some((type) => !type.name.trim()) ? t("lineType.dialog.emptyName") : null,
  });
  if (result !== "apply") return;

  const next = normalizeLineTypes(types);
  if (!next.length) return;

  store.mutate((current) => {
    setLineTypes(current, next);
  }, "change");
  store.setLineType(
    next.some((type) => type.id === store.ui.lineTypeId) ? store.ui.lineTypeId : next[0].id,
  );
}
