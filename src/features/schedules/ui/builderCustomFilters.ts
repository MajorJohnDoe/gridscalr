import { t, type MessageKey } from "../../../i18n";
import type { ScheduleCustomFilterOp } from "../../../model/types";
import { el, option } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { valueControl } from "../../fields";
import { scheduleFieldsForSource } from "../model";
import type { BuilderContext } from "./builderContext";

const FILTER_OPS: readonly ScheduleCustomFilterOp[] = ["eq", "contains", "empty", "notEmpty"];

function removeButton(label: string, onClick: () => void): HTMLButtonElement {
  const button = el("button", "d-iconbtn sm schedules-builder-action");
  button.type = "button";
  button.title = label;
  button.setAttribute("aria-label", label);
  button.innerHTML = icon("trash", 14);
  button.addEventListener("click", onClick);
  return button;
}

/** Custom-field filters: schema-aware operator/value rows with typed values. */
export function customFilters(
  ctx: BuilderContext,
  section: HTMLElement,
  syncChips: () => void,
): void {
  const { project, draft } = ctx;
  const fields = scheduleFieldsForSource(project, draft.source).filter((field) => field.fieldId);
  const title = el(
    "h4",
    "d-label schedules-builder-subtitle",
    t("schedules.builder.customFilters"),
  );
  section.append(title);
  if (!fields.length) {
    section.append(el("p", "d-hint schedules-builder-note", t("schedules.builder.noCustomFields")));
    return;
  }
  const filters = draft.filters.custom ?? [];
  filters.forEach((filter) => {
    const fieldInfo = fields.find((field) => field.fieldId === filter.fieldId);
    const field = fieldInfo
      ? project.fieldDefinitions.find((entry) => entry.id === filter.fieldId)
      : undefined;
    const row = el("div", "schedules-builder-rule schedules-builder-custom-filter");
    const fieldSelect = el("select", "d-select schedules-builder-field");
    fieldSelect.setAttribute("aria-label", t("schedules.builder.customField"));
    if (!fieldInfo) {
      fieldSelect.append(
        option(filter.fieldId, t("schedules.invalidField", { field: filter.fieldId }), true),
      );
    }
    for (const entry of fields) {
      fieldSelect.append(
        option(entry.fieldId ?? "", entry.label, entry.fieldId === filter.fieldId),
      );
    }
    fieldSelect.value = filter.fieldId;
    fieldSelect.addEventListener("change", () => {
      filter.fieldId = fieldSelect.value;
      delete filter.value;
      ctx.rebuild();
    });

    const op = el("select", "d-select schedules-builder-op");
    op.setAttribute("aria-label", t("schedules.builder.customOp"));
    for (const entry of FILTER_OPS) {
      op.append(option(entry, t(`schedules.customOp.${entry}` as MessageKey), entry === filter.op));
    }
    op.value = filter.op;
    op.addEventListener("change", () => {
      filter.op = op.value as ScheduleCustomFilterOp;
      if (filter.op === "empty" || filter.op === "notEmpty") delete filter.value;
      ctx.rebuild();
    });
    row.append(fieldSelect, op);

    if (field && filter.op === "eq") {
      row.append(
        valueControl({
          field,
          value: filter.value,
          label: t("schedules.builder.customValue", { field: field.label }),
          v5: true,
          onChange: (value) => {
            if (value === undefined) delete filter.value;
            else filter.value = value;
            ctx.refresh();
            syncChips();
          },
        }),
      );
    } else if (filter.op === "contains") {
      const input = el("input", "d-input schedules-builder-contains");
      input.type = "text";
      input.value = typeof filter.value === "string" ? filter.value : "";
      input.setAttribute(
        "aria-label",
        t("schedules.builder.customValue", { field: field?.label ?? "" }),
      );
      input.addEventListener("input", () => {
        if (input.value) filter.value = input.value;
        else delete filter.value;
        ctx.refresh();
        syncChips();
      });
      row.append(input);
    }
    row.append(
      removeButton(t("schedules.builder.removeFilter"), () => {
        draft.filters.custom = filters.filter((entry) => entry !== filter);
        if (!draft.filters.custom.length) delete draft.filters.custom;
        ctx.rebuild();
      }),
    );
    section.append(row);
  });
  const add = el("button", "d-btn is-small is-outline", t("schedules.builder.addFilter"));
  add.type = "button";
  add.addEventListener("click", () => {
    const first = fields[0];
    draft.filters.custom = [
      ...(draft.filters.custom ?? []),
      { fieldId: first.fieldId ?? "", op: "eq" },
    ];
    ctx.rebuild();
  });
  section.append(add);
}
