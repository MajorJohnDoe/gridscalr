import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { showPopover } from "../../../ui/popover";
import { t } from "../../../i18n";
import { makeColumn, scheduleFieldInfo, scheduleFieldsForSource } from "../model";
import type { ScheduleDraft } from "../model";
import { PointerRowDrag, rowIndexAt } from "../../listInteraction";
import type { BuilderContext } from "./builderContext";

/**
 * The column picker with drag order. A pointer drag and the accessible
 * up/down buttons write the same array order, and a hidden column keeps its
 * place so showing it again does not move it. The drag is pointer-based, so a
 * desktop shell that owns OS drag-and-drop cannot swallow it.
 *
 * The field name is shown once per row. A custom heading is edited inline on
 * demand (the pencil swaps the name for an input, Enter/Escape closes it) and
 * updates the preview live through `refresh`, which never rebuilds the focused
 * control. Visibility is an eye toggle (`aria-pressed`); the move, remove and
 * heading affordances are revealed on hover/focus so a calm row stays calm.
 */

function iconButton(markup: string, label: string, onClick: () => void): HTMLButtonElement {
  const button = el("button", "d-iconbtn sm schedules-builder-action");
  button.type = "button";
  button.title = label;
  button.setAttribute("aria-label", label);
  button.innerHTML = markup;
  button.addEventListener("click", onClick);
  return button;
}

function moveColumn(draft: ScheduleDraft, from: number, to: number): boolean {
  if (to < 0 || to >= draft.columns.length || from === to) return false;
  const [column] = draft.columns.splice(from, 1);
  draft.columns.splice(to, 0, column);
  return true;
}

export function columnsSection(ctx: BuilderContext): HTMLElement {
  const { project, draft } = ctx;
  const section = el(
    "section",
    "d-card d-card-pad schedules-builder-section schedules-builder-columns-section",
  );
  section.dataset.section = "columns";
  const head = el("div", "schedules-builder-section-head");
  head.append(el("h3", "d-section-title schedules-builder-title", t("schedules.builder.columns")));
  const visibleCount = el(
    "span",
    "d-pill schedules-builder-visible-count",
    t("schedules.builder.columnsVisibleCount", {
      visible: draft.columns.filter((column) => column.visible !== false).length,
      total: draft.columns.length,
    }),
  );
  head.append(visibleCount);

  const fields = scheduleFieldsForSource(project, draft.source);
  const add = el(
    "button",
    "d-btn is-small is-outline schedules-builder-add-column",
    t("schedules.builder.chooseColumns"),
  );
  add.type = "button";
  add.setAttribute("aria-haspopup", "menu");
  add.addEventListener("click", () => {
    showPopover(
      add,
      fields.map((field) => {
        const inUse = draft.columns.some((column) => column.field === field.ref);
        return {
          label: inUse
            ? t("schedules.builder.columnAlreadyAdded", { field: field.label })
            : field.label,
          checked: inUse,
          disabled: inUse,
          action: () => {
            const info = scheduleFieldInfo(project, draft.source, field.ref);
            draft.columns.push(makeColumn(field.ref, draft.columns, info));
            ctx.editingColumn = null;
            ctx.rebuild();
            document
              .querySelector<HTMLButtonElement>(".schedules-builder-add-column")
              ?.focus({ preventScroll: true });
          },
        };
      }),
    );
  });
  const addRow = el("div", "schedules-builder-add");
  addRow.append(add);
  head.append(addRow);
  section.append(head);

  const list = el("div", "d-builder-list schedules-builder-columns");
  list.setAttribute("role", "list");
  let dragIndex: number | null = null;
  let dropIndex: number | null = null;

  const columnRows = (): HTMLElement[] => [
    ...list.querySelectorAll<HTMLElement>(".schedules-builder-column"),
  ];

  const clearDropTarget = (): void => {
    dropIndex = null;
    for (const entry of columnRows()) entry.classList.remove("is-drop-target", "is-dragging");
  };

  const targetIndex = (clientY: number): number => {
    const spans = columnRows().map((entry) => {
      const rect = entry.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom };
    });
    return rowIndexAt(spans, clientY);
  };

  const drag = new PointerRowDrag({
    rowSelector: ".schedules-builder-column",
    handleSelector: ".schedules-builder-handle",
    canStart: () => draft.columns.length > 1,
    onStart: (row) => {
      const index = Number(row.dataset.index);
      if (!Number.isFinite(index)) return false;
      dragIndex = index;
      row.classList.add("is-dragging");
      return true;
    },
    onMove: (_x, clientY) => {
      if (dragIndex === null) return;
      const index = targetIndex(clientY);
      if (index < 0) return;
      if (dropIndex !== index) {
        for (const entry of columnRows()) {
          entry.classList.toggle("is-drop-target", Number(entry.dataset.index) === index);
        }
        dropIndex = index;
      }
    },
    onDrop: (_x, clientY) => {
      const from = dragIndex;
      const to = targetIndex(clientY);
      dragIndex = null;
      clearDropTarget();
      if (from === null || to < 0) return;
      ctx.editingColumn = null;
      if (moveColumn(draft, from, to)) ctx.rebuild();
    },
    onCancel: () => {
      dragIndex = null;
      clearDropTarget();
    },
  });

  draft.columns.forEach((column, index) => {
    const info = scheduleFieldInfo(project, draft.source, column.field);
    const visible = column.visible !== false;
    const row = el("div", "d-builder-row schedules-builder-column");
    row.setAttribute("role", "listitem");
    row.dataset.index = String(index);
    row.dataset.field = column.field;
    if (!visible) row.classList.add("is-hidden-column");

    const handle = el("button", "d-iconbtn sm schedules-builder-handle");
    handle.type = "button";
    handle.title = t("schedules.builder.dragColumn");
    handle.setAttribute("aria-label", t("schedules.builder.dragColumnAria", { field: info.label }));
    handle.innerHTML = icon("grip", 14);

    // The name area: the field name once, or an inline heading input while the
    // pencil edit is open. A custom heading keeps the field name as a small
    // suffix so the row still says which field it is.
    let nameArea: HTMLElement;
    if (ctx.editingColumn === index) {
      const input = el("input", "d-input schedules-builder-column-label");
      input.type = "text";
      input.value = column.label ?? "";
      input.placeholder = info.label;
      input.setAttribute(
        "aria-label",
        t("schedules.builder.columnLabelAria", { field: info.label }),
      );
      input.addEventListener("input", () => {
        if (input.value.trim()) column.label = input.value;
        else delete column.label;
        ctx.refresh();
      });
      const finishEditing = () => {
        ctx.editingColumn = null;
        ctx.rebuild();
        document
          .querySelector<HTMLButtonElement>(
            `.schedules-builder-column[data-index="${index}"] .schedules-builder-column-edit`,
          )
          ?.focus({ preventScroll: true });
      };
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === "Escape") {
          event.preventDefault();
          finishEditing();
        }
      });
      nameArea = input;
      // Focus the input the rebuild just mounted.
      queueMicrotask(() => {
        input.focus();
        input.select();
      });
    } else {
      const name = el("span", "schedules-builder-column-field");
      if (info.invalid) {
        name.classList.add("is-invalid");
        name.textContent = t("schedules.invalidField", { field: column.field });
      } else if (column.label) {
        name.append(
          el("span", "schedules-builder-column-heading", column.label),
          el("span", "schedules-builder-column-fieldname", info.label),
        );
      } else {
        name.textContent = info.label;
      }
      nameArea = name;
    }

    const eye = el("button", "d-iconbtn sm schedules-builder-visible schedules-builder-eye");
    eye.type = "button";
    const paintEye = (shown: boolean) => {
      eye.innerHTML = icon(shown ? "eye" : "eyeOff", 14);
      eye.setAttribute("aria-pressed", String(shown));
      const label = shown
        ? t("schedules.builder.hideColumnAria", { field: info.label })
        : t("schedules.builder.columnVisibleAria", { field: info.label });
      eye.setAttribute("aria-label", label);
      eye.title = label;
    };
    paintEye(visible);
    eye.addEventListener("click", () => {
      column.visible = eye.getAttribute("aria-pressed") !== "true";
      const shown = column.visible !== false;
      paintEye(shown);
      row.classList.toggle("is-hidden-column", !shown);
      visibleCount.textContent = t("schedules.builder.columnsVisibleCount", {
        visible: draft.columns.filter((entry) => entry.visible !== false).length,
        total: draft.columns.length,
      });
      ctx.refresh();
    });

    const actions = el("div", "d-builder-row-actions schedules-builder-row-actions");
    const edit = iconButton(
      icon("pen", 14),
      t("schedules.builder.editHeadingAria", { field: info.label }),
      () => {
        ctx.editingColumn = ctx.editingColumn === index ? null : index;
        ctx.rebuild();
      },
    );
    edit.classList.add("schedules-builder-column-edit");
    const up = iconButton(
      icon("up", 14),
      t("schedules.builder.moveUpAria", { field: info.label }),
      () => {
        ctx.editingColumn = null;
        if (moveColumn(draft, index, index - 1)) ctx.rebuild();
      },
    );
    up.disabled = index === 0;
    const down = iconButton(
      icon("down", 14),
      t("schedules.builder.moveDownAria", { field: info.label }),
      () => {
        ctx.editingColumn = null;
        if (moveColumn(draft, index, index + 1)) ctx.rebuild();
      },
    );
    down.disabled = index === draft.columns.length - 1;
    const remove = iconButton(
      icon("trash", 14),
      t("schedules.builder.removeColumnAria", { field: info.label }),
      () => {
        ctx.editingColumn = null;
        draft.columns = draft.columns.filter((entry) => entry !== column);
        ctx.rebuild();
      },
    );
    actions.append(edit, up, down, remove);

    row.append(handle, nameArea, eye, actions);
    list.append(row);
  });

  drag.bind(list);
  if (!draft.columns.length) {
    list.append(
      el("p", "d-empty-inline schedules-builder-empty", t("schedules.builder.noColumns")),
    );
  }
  section.append(list);
  return section;
}

/** Move helper shared with the sort and total lists. */
export function moveItem<T>(list: T[], index: number, offset: -1 | 1): boolean {
  const target = index + offset;
  if (target < 0 || target >= list.length) return false;
  const [entry] = list.splice(index, 1);
  list.splice(target, 0, entry);
  return true;
}
