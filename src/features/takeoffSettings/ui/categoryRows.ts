import { categoryNameError, normalizeCategoryName } from "../../../model/categories";
import { formatNumber, unitLabel } from "../../../model/units";
import type { Category } from "../../../model/types";
import { store } from "../../../state/store";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import type { PopoverItem } from "../../../ui/popover";
import { objectActionsCell, objectEditField, objectEditRow } from "../../../ui/objectRowControls";
import { toast } from "../../../ui/toast";
import { t } from "../../../i18n";
import { effectiveRounding, effectiveWaste } from "../model";

/** Shared V5 measured-object rows for the 5-column lens and 6-column settings tab. */

export interface CategoryRowOptions {
  layout: "lens" | "settings";
  idPrefix: string;
  editing: (id: string) => boolean;
  onEditingChange: (id: string, open: boolean) => void;
  /** Repaints after a change; carries the edit control to focus again. */
  onChanged: (focus?: { id: string; control: string }) => void;
  /** The hub owns the delete confirmation and the reassignment target. */
  onDelete: (category: Category) => void;
  /** Field labels whose applies-to rule names this category. */
  appliesTo: (id: string) => string[];
  /** Keeps a row when the name passes the Objects-tab search, when given. */
  nameMatches?: (name: string) => boolean;
}

function objectNameCell(category: Category, metaLines: HTMLElement[]): HTMLTableCellElement {
  const cell = el("td", "takeoff-object-name");
  const main = el("span", "cell-main");
  const tile = el("span", "d-thumb takeoff-object-tile");
  tile.innerHTML = icon("ruler", 14);
  const text = el("span", "takeoff-object-name-text");
  text.append(el("strong", "takeoff-object-title", category.name));
  for (const line of metaLines) {
    line.classList.add("takeoff-object-meta");
    text.append(line);
  }
  main.append(tile, text);
  cell.append(main);
  return cell;
}

function commitRename(
  category: Category,
  input: HTMLInputElement,
  onChanged: CategoryRowOptions["onChanged"],
): void {
  const name = normalizeCategoryName(input.value);
  if (name === category.name) {
    input.value = category.name;
    return;
  }
  const error = categoryNameError(store.project?.categories ?? [], name, category.id);
  if (error) {
    toast(error, "warning");
    input.value = category.name;
    return;
  }
  if (!store.renameCategory(category.id, name)) {
    toast(t("category.renameFailed"), "warning");
    input.value = category.name;
    return;
  }
  onChanged({ id: category.id, control: "name" });
}

function nameControl(category: Category, onChanged: CategoryRowOptions["onChanged"]): HTMLElement {
  const name = el("input", "d-input category-name");
  name.type = "text";
  name.value = category.name;
  name.dataset.objectControl = "name";
  name.setAttribute("aria-label", t("category.nameAria", { name: category.name }));
  name.addEventListener("change", () => commitRename(category, name, onChanged));
  name.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      name.blur();
    }
  });
  // Keep the existing theme hook class on the field so name chrome stays calm
  // and the shared dark-theme rule in themes/chrome.css still applies.
  return objectEditField(t("inspector.name"), name, "takeoff-object-name");
}

function numericOverride(
  category: Category,
  kind: "wastePercent" | "roundingStep",
  options: {
    label: string;
    aria: string;
    placeholder: string;
    title: string;
    invalid: string;
    min: number;
    max?: number;
    step: string;
  },
  onChanged: CategoryRowOptions["onChanged"],
): HTMLElement {
  const wrap = el("span", "takeoff-object-edit-control");
  const input = el("input", "d-input category-override-input");
  input.type = "number";
  input.min = String(options.min);
  if (options.max !== undefined) input.max = String(options.max);
  input.step = options.step;
  const current = category[kind];
  input.value = current === undefined ? "" : String(current);
  input.placeholder = options.placeholder;
  input.title = options.title;
  input.dataset.objectControl = kind === "wastePercent" ? "waste" : "rounding";
  input.setAttribute("aria-label", options.aria);
  input.addEventListener("change", () => {
    const raw = input.value.trim();
    const value = raw === "" ? null : Number(raw);
    if (
      value !== null &&
      (!Number.isFinite(value) ||
        value < options.min ||
        (options.max !== undefined && value > options.max))
    ) {
      input.value = category[kind] === undefined ? "" : String(category[kind]);
      toast(options.invalid, "warning");
      return;
    }
    store.setCategoryQuantityOverride(category.id, kind, value);
    onChanged({
      id: category.id,
      control: kind === "wastePercent" ? "waste" : "rounding",
    });
  });
  wrap.append(input);
  if (kind === "wastePercent") wrap.append(el("span", "takeoff-object-edit-unit", "%"));
  const field = objectEditField(options.label, wrap, "takeoff-object-edit-number");
  return field;
}

function editRow(
  category: Category,
  options: CategoryRowOptions,
  columns: number,
): HTMLTableRowElement {
  return objectEditRow({
    id: category.id,
    idPrefix: options.idPrefix,
    hidden: !options.editing(category.id),
    columns,
    fields: [
      nameControl(category, options.onChanged),
      numericOverride(
        category,
        "wastePercent",
        {
          label: t("category.waste"),
          aria: t("category.wasteAria", { name: category.name }),
          placeholder: t("category.wastePlaceholder", {
            value: formatNumber(store.project!.settings.quantity.wastePercent, 1),
          }),
          title: t("category.wasteInheritTitle"),
          invalid: t("category.wasteInvalid"),
          min: 0,
          max: 100,
          step: "0.5",
        },
        options.onChanged,
      ),
      numericOverride(
        category,
        "roundingStep",
        {
          label: t("category.roundUp"),
          aria: t("category.roundAria", { name: category.name }),
          placeholder: t("category.roundPlaceholder", {
            value: formatNumber(store.project!.settings.quantity.roundingStep, 2),
          }),
          title: t("category.roundInheritTitle"),
          invalid: t("category.roundInvalid"),
          min: 0,
          step: "0.01",
        },
        options.onChanged,
      ),
    ],
  });
}

function actionsCell(
  category: Category,
  index: number,
  options: CategoryRowOptions,
  editRowElement: HTMLTableRowElement,
): HTMLTableCellElement {
  const project = store.project!;
  const menuItems = (): PopoverItem[] => {
    const current = store.project?.categories.find((entry) => entry.id === category.id) ?? category;
    return [
      {
        label: t("category.moveUpAria", { name: current.name }),
        icon: "up",
        disabled: index === 0,
        action: () => {
          if (store.moveCategory(current.id, -1)) {
            options.onChanged({ id: current.id, control: "more" });
          }
        },
      },
      {
        label: t("category.moveDownAria", { name: current.name }),
        icon: "down",
        disabled: index === project.categories.length - 1,
        action: () => {
          if (store.moveCategory(current.id, 1)) {
            options.onChanged({ id: current.id, control: "more" });
          }
        },
      },
      { separator: true },
      {
        label: t("category.deleteAria", { name: current.name }),
        icon: "trash",
        danger: true,
        disabled: project.categories.length <= 1,
        title: project.categories.length <= 1 ? t("category.needsOne") : undefined,
        action: () => options.onDelete(current),
      },
    ];
  };
  return objectActionsCell({
    id: category.id,
    name: category.name,
    editRow: editRowElement,
    onEditingChange: options.onEditingChange,
    menuItems,
  });
}

export function categoryObjectRows(options: CategoryRowOptions): HTMLTableRowElement[] {
  const project = store.project;
  if (!project) return [];
  const columns = options.layout === "settings" ? 6 : 5;
  return project.categories.flatMap((category, index) => {
    if (options.nameMatches && !options.nameMatches(category.name)) return [];
    const usage = store.categoryItemCount(category.id);
    const isDefault = project.settings.quantity.defaultCategoryId === category.id;
    const labels = options.appliesTo(category.id);
    const meta: HTMLElement[] = [];
    if (options.layout === "lens") {
      const status = isDefault
        ? usage > 0
          ? t("category.defaultWithCount", { count: usage })
          : t("category.defaultLabel")
        : usage > 0
          ? t("category.usage", { count: usage })
          : t("category.unused");
      meta.push(el("span", "", `${t("takeoffSettings.objects.categoryKind")} · ${status}`));
    } else {
      if (isDefault) meta.push(el("span", "", t("category.defaultLabel")));
      meta.push(
        el(
          "span",
          "takeoff-object-applies",
          labels.length ? labels.join(", ") : t("takeoffSettings.objects.appliesAll"),
        ),
      );
    }

    const row = el("tr", "takeoff-object-row takeoff-object-measured");
    row.dataset.objectId = category.id;
    row.dataset.objectKind = "measured";
    const nameCell = objectNameCell(category, meta);
    const kindCell = el("td", "takeoff-object-kind");
    const pill = el(
      "span",
      options.layout === "lens"
        ? "d-pill takeoff-object-type is-accent"
        : "d-pill takeoff-object-type",
      t(
        options.layout === "lens"
          ? "takeoffSettings.objects.measured"
          : "takeoffSettings.objects.categoryKind",
      ),
    );
    kindCell.append(pill);

    const waste = formatNumber(effectiveWaste(category, project.settings.quantity), 1);
    const rounding = formatNumber(effectiveRounding(category, project.settings.quantity), 2);
    const standardCell = el("td", "takeoff-object-standard");
    standardCell.append(
      el(
        "span",
        "takeoff-object-standard-main",
        t("takeoffSettings.objects.standardSummary", { waste, rounding }),
      ),
    );

    const cells: HTMLElement[] = [nameCell, kindCell];
    if (options.layout === "settings") {
      const unitCell = el(
        "td",
        "takeoff-object-unit",
        `${project.settings.lengthUnit} · ${unitLabel(project.settings.areaUnit)}`,
      );
      const usageCell = el(
        "td",
        "takeoff-object-usage",
        usage > 0 ? t("category.usage", { count: usage }) : t("category.unused"),
      );
      cells.push(unitCell, standardCell, usageCell);
    } else {
      const appliesCell = el(
        "td",
        "takeoff-object-applies",
        labels.length ? labels.join(", ") : t("takeoffSettings.objects.appliesAll"),
      );
      cells.push(standardCell, appliesCell);
    }

    const editRowElement = editRow(category, options, columns);
    const actions = actionsCell(category, index, options, editRowElement);
    cells.push(actions);
    row.append(...cells);
    return [row, editRowElement];
  });
}
