import { COUNT_GLYPHS, countSymbol } from "../../model/countSymbols";
import {
  countGlyphLabel,
  countTypeItemCount,
  countTypeLabel,
  countTypeNameError,
  isBuiltInCountType,
  removeCountType,
  renameCountType,
  setCountTypeGlyph,
} from "../../model/countTypes";
import type { CountGlyph, CountTypeDef } from "../../model/types";
import { store } from "../../state/store";
import { el, option } from "../../ui/dom";
import type { PopoverItem } from "../../ui/popover";
import { objectActionsCell, objectEditField, objectEditRow } from "../../ui/objectRowControls";
import { toast } from "../../ui/toast";
import { t } from "../../i18n";

/**
 * The counted-object rows of the shared V5 Objects view. The rules stay in
 * `src/model/countTypes.ts`; this module owns only the row presentation for
 * the 5-column Mängd lens and 6-column settings tab, so both mount the same
 * editor and aria labels.
 */

export interface CountTypeRowOptions {
  layout: "lens" | "settings";
  idPrefix: string;
  editing: (id: string) => boolean;
  onEditingChange: (id: string, open: boolean) => void;
  /** Repaints after a rename or glyph change; carries the control to focus. */
  onChanged: (focus?: { id: string; control: string }) => void;
  /** The hub owns the shared delete confirmation. */
  onDelete: (id: string, label: string) => void;
  /** Field labels whose applies-to rule names this count type. */
  appliesTo: (id: string) => string[];
  /** Keeps a row when the name passes the Objects-tab search, when given. */
  nameMatches?: (name: string) => boolean;
}

function glyphMarkup(glyph: CountGlyph): string {
  const symbol = countSymbol(glyph);
  const paths = symbol.paths
    .map((path) => {
      const points = path.points.map((point) => `${point.x} ${point.y}`).join(" L ");
      return `<path d="M ${points}${path.closed ? " Z" : ""}"/>`;
    })
    .join("");
  const dots = symbol.dots
    .map(
      (dot) =>
        `<circle cx="${dot.center.x}" cy="${dot.center.y}" r="${dot.radius}" fill="currentColor" stroke="none"/>`,
    )
    .join("");
  return `<svg class="takeoff-object-glyph-svg" width="16" height="16" viewBox="-8 -8 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">${paths}${dots}</svg>`;
}

function nameControl(
  type: CountTypeDef,
  label: string,
  builtIn: boolean,
  onChanged: CountTypeRowOptions["onChanged"],
): HTMLElement {
  const input = el("input", "d-input category-name");
  input.type = "text";
  input.value = label;
  input.readOnly = builtIn;
  input.dataset.objectControl = "name";
  input.setAttribute("aria-label", t("countTypeUi.nameAria", { name: label }));
  input.addEventListener("change", () => {
    const project = store.project;
    if (!project) return;
    if (input.value.trim() === label) {
      input.value = label;
      return;
    }
    const error = countTypeNameError(project.countTypes, input.value, type.id);
    if (error) {
      toast(error, "warning");
      input.value = label;
      return;
    }
    store.mutate((next) => {
      renameCountType(next, type.id, input.value);
    }, "change");
    onChanged({ id: type.id, control: "name" });
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      input.blur();
    }
  });
  return objectEditField(t("inspector.name"), input, "takeoff-object-name");
}

function glyphControl(
  type: CountTypeDef,
  label: string,
  onChanged: CountTypeRowOptions["onChanged"],
): HTMLElement {
  const select = el("select", "d-select count-type-glyph");
  select.dataset.objectControl = "glyph";
  select.setAttribute("aria-label", t("countTypeUi.glyphAria", { name: label }));
  for (const glyph of COUNT_GLYPHS) {
    select.append(option(glyph, countGlyphLabel(glyph), glyph === type.glyph));
  }
  select.addEventListener("change", () => {
    store.mutate((next) => {
      setCountTypeGlyph(next, type.id, select.value as CountGlyph);
    }, "change");
    onChanged({ id: type.id, control: "glyph" });
  });
  return objectEditField(t("takeoffSettings.objects.symbol"), select, "takeoff-object-edit-glyph");
}

function editRow(
  type: CountTypeDef,
  label: string,
  builtIn: boolean,
  options: CountTypeRowOptions,
  columns: number,
): HTMLTableRowElement {
  return objectEditRow({
    id: type.id,
    idPrefix: options.idPrefix,
    hidden: !options.editing(type.id),
    columns,
    fields: [
      nameControl(type, label, builtIn, options.onChanged),
      glyphControl(type, label, options.onChanged),
    ],
  });
}

function actionsCell(
  type: CountTypeDef,
  label: string,
  editRowElement: HTMLTableRowElement,
  options: CountTypeRowOptions,
): HTMLTableCellElement {
  const menuItems = (): PopoverItem[] => {
    const current = store.project?.countTypes.find((entry) => entry.id === type.id) ?? type;
    const currentBuiltIn = isBuiltInCountType(current.id);
    return [
      {
        label: t("countTypeUi.deleteAria", { name: label }),
        icon: "trash",
        danger: true,
        disabled: currentBuiltIn,
        title: currentBuiltIn ? t("countTypeUi.builtInCannotDelete") : undefined,
        action: () => options.onDelete(current.id, label),
      },
    ];
  };
  return objectActionsCell({
    id: type.id,
    name: label,
    editRow: editRowElement,
    onEditingChange: options.onEditingChange,
    menuItems,
  });
}

/** One table row per project count type, in stored order. */
export function countTypeObjectRows(options: CountTypeRowOptions): HTMLTableRowElement[] {
  const project = store.project;
  if (!project) return [];
  const columns = options.layout === "settings" ? 6 : 5;
  return project.countTypes.flatMap((type) => {
    const label = countTypeLabel(project, type.id);
    if (options.nameMatches && !options.nameMatches(label)) return [];
    const builtIn = isBuiltInCountType(type.id);
    const usage = countTypeItemCount(project, type.id);
    const labels = options.appliesTo(type.id);

    const meta: HTMLElement[] = [];
    if (options.layout === "lens") {
      const status = builtIn
        ? usage > 0
          ? t("countTypeUi.builtInUsage", { count: usage })
          : t("countTypeUi.builtIn")
        : usage > 0
          ? t("countTypeUi.usage", { count: usage })
          : t("countTypeUi.unused");
      meta.push(el("span", "", `${t("takeoffSettings.objects.countTypeKind")} · ${status}`));
    } else {
      if (builtIn) meta.push(el("span", "", t("countTypeUi.builtIn")));
      meta.push(
        el(
          "span",
          "takeoff-object-applies",
          labels.length ? labels.join(", ") : t("takeoffSettings.objects.appliesAll"),
        ),
      );
    }

    const row = el("tr", "takeoff-object-row takeoff-object-counted");
    row.dataset.objectId = type.id;
    row.dataset.objectKind = "counted";

    const nameCell = el("td", "takeoff-object-name");
    const main = el("span", "cell-main");
    const tile = el("span", "d-thumb takeoff-object-tile");
    tile.innerHTML = glyphMarkup(type.glyph);
    const text = el("span", "takeoff-object-name-text");
    text.append(el("strong", "takeoff-object-title", label));
    for (const line of meta) {
      line.classList.add("takeoff-object-meta");
      text.append(line);
    }
    main.append(tile, text);
    nameCell.append(main);

    const kindCell = el("td", "takeoff-object-kind");
    kindCell.append(
      el(
        "span",
        "d-pill takeoff-object-type",
        t(
          options.layout === "settings"
            ? "takeoffSettings.objects.countTypeKind"
            : "takeoffSettings.objects.counted",
        ),
      ),
    );

    const standardCell = el("td", "takeoff-object-standard");
    standardCell.append(
      el("span", "takeoff-object-standard-main", countGlyphLabel(type.glyph)),
      el("span", "takeoff-object-standard-hint", t("takeoffSettings.objects.piecesHint")),
    );

    const cells: HTMLElement[] = [nameCell, kindCell];
    if (options.layout === "settings") {
      cells.push(
        el("td", "takeoff-object-unit", t("unit.pcs")),
        standardCell,
        el(
          "td",
          "takeoff-object-usage",
          usage > 0 ? t("countTypeUi.usage", { count: usage }) : t("countTypeUi.unused"),
        ),
      );
    } else {
      cells.push(
        standardCell,
        el(
          "td",
          "takeoff-object-applies",
          labels.length ? labels.join(", ") : t("takeoffSettings.objects.appliesAll"),
        ),
      );
    }

    const editRowElement = editRow(type, label, builtIn, options, columns);
    cells.push(actionsCell(type, label, editRowElement, options));
    row.append(...cells);
    return [row, editRowElement];
  });
}

/** Removes one custom type in one undo step; returns the reassigned count. */
export function deleteCountType(id: string): { removed: boolean; reassigned: number } {
  let removed = false;
  let reassigned = 0;
  store.mutate((next) => {
    const result = removeCountType(next, id);
    removed = result.removed;
    if (result.removed) reassigned = result.reassigned;
  }, "change");
  return { removed, reassigned };
}
