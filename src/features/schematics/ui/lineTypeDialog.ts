import { makeId } from "../../../model/calibration";
import { normalizeColor } from "../../../model/color";
import { normalizeLineTypes, setLineTypes } from "../../../model/lineTypes";
import type { LineType } from "../../../model/types";
import { store } from "../../../state/store";
import { colorInputValue, setColorInput } from "../../../ui/colorInput";
import { colorWithEyedropper } from "../../../ui/colorPicker";
import { el, option } from "../../../ui/dom";
import { t } from "../../../i18n";
import { openDlg, v5Search, v5Stack } from "../../dialogHost";

type DraftLineType = LineType;

/** Edits the project media classes. Existing pipes keep their stored style. */
export async function openLineTypeDialog(): Promise<void> {
  const project = store.project;
  if (!project) return;
  const types: DraftLineType[] = project.lineTypes.map((entry) => ({ ...entry }));
  let query = "";

  const body = v5Stack("line-type-dialog");
  const search = v5Search(
    t("lineType.dialog.searchAria"),
    t("lineType.dialog.searchPlaceholder"),
    (value) => {
      query = value;
      render();
    },
  );
  search.element.classList.add("line-type-search");
  const add = el("button", "d-btn is-primary is-small line-type-add", t("lineType.dialog.add"));
  add.type = "button";
  add.addEventListener("click", () => {
    types.push({
      id: makeId("line"),
      name: t("lineType.dialog.newName"),
      color: "#4cc9f0",
      widthPt: 2,
      style: "solid",
    });
    query = "";
    search.input.value = "";
    render();
  });
  const toolbar = el("div", "d-toolbar line-type-toolbar");
  toolbar.append(search.element, add);
  body.append(toolbar);

  const list = el("div", "d-card line-type-list");
  body.append(list);

  const styleLabel = (style: LineType["style"]): string =>
    t(style === "dashed" ? "lineType.dialog.dashed" : "lineType.dialog.solid");

  function render(): void {
    list.replaceChildren();
    const needle = query.trim().toLowerCase();
    const visible = types.filter((type) => {
      if (!needle) return true;
      const haystack = [type.name, type.color, String(type.widthPt), styleLabel(type.style)].join(
        " ",
      );
      return haystack.toLowerCase().includes(needle);
    });
    if (!visible.length) {
      list.append(el("p", "d-empty-inline line-type-empty", t("lineType.dialog.noMatches")));
    }
    visible.forEach((type) => {
      const index = types.indexOf(type);
      const row = el("div", "d-row line-type-row");
      const name = el("input", "d-input line-type-name");
      name.type = "text";
      name.maxLength = 80;
      name.value = type.name;
      name.placeholder = t("lineType.dialog.name");
      name.setAttribute("aria-label", t("lineType.dialog.name"));
      name.addEventListener("input", () => {
        type.name = name.value;
      });

      const color = el("input", "line-type-color");
      color.type = "color";
      setColorInput(color, type.color, "#4cc9f0");
      color.setAttribute("aria-label", t("lineType.dialog.color"));
      const code = el("input", "d-input line-type-color-code");
      code.type = "text";
      code.maxLength = 7;
      code.value = color.value;
      code.setAttribute("aria-label", t("lineType.dialog.colorCode"));
      color.addEventListener("input", () => {
        type.color = colorInputValue(color, "#4cc9f0");
        code.value = type.color;
      });
      code.addEventListener("change", () => {
        const next = normalizeColor(code.value, type.color);
        if (next !== type.color || /^#[0-9a-f]{6}$/i.test(code.value.trim())) {
          type.color = next;
          setColorInput(color, next, type.color);
          code.value = next;
        } else {
          code.value = type.color;
        }
      });

      const width = el("input", "d-input line-type-width");
      width.type = "number";
      width.min = "0.3";
      width.max = "20";
      width.step = "0.1";
      width.value = String(type.widthPt);
      width.setAttribute("aria-label", t("lineType.dialog.width"));
      width.addEventListener("input", () => {
        type.widthPt = Math.max(0.3, Math.min(20, Number(width.value) || 2));
      });

      const style = el("select", "d-select line-type-style");
      style.setAttribute("aria-label", t("lineType.dialog.style"));
      style.append(
        option("solid", t("lineType.dialog.solid"), type.style === "solid"),
        option("dashed", t("lineType.dialog.dashed"), type.style === "dashed"),
      );
      style.addEventListener("change", () => {
        type.style = style.value === "dashed" ? "dashed" : "solid";
      });

      const remove = el("button", "d-iconbtn sm line-type-remove", "×");
      remove.type = "button";
      remove.title = t("lineType.dialog.remove");
      remove.setAttribute("aria-label", t("lineType.dialog.remove"));
      remove.disabled = types.length <= 1;
      remove.addEventListener("click", () => {
        types.splice(index, 1);
        render();
      });

      const colorWrap = el("div", "d-swatch-row line-type-color-field");
      colorWrap.append(colorWithEyedropper(color, t("lineType.dialog.color")), code);
      row.append(name, colorWrap, width, style, remove);
      list.append(row);
    });
  }
  render();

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
