import { el, option } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { t, type MessageKey } from "../../../i18n";
import { v5Notice } from "../../dialogHost";
import { MEASUREMENT_ITEM_KINDS } from "../../../model/layers";
import { pageDisplayName, pageNumber } from "../../../model/pages";
import { countTypeLabel } from "../../../model/countTypes";
import type { ScheduleFilter } from "../../../model/types";
import { scheduleDraftProblems } from "../model";
import type { BuilderContext } from "./builderContext";
import { customFilters } from "./builderCustomFilters";
import { scheduleProblemText } from "./messages";

/**
 * Filter editor. Page, category, count type, space and item kind are
 * multi-selects; a custom field filter uses the typed field control so an
 * invalid number, date or option is reported inline and never stored. Filters
 * that do not apply to the space source stay visible and are named as
 * inapplicable rather than silently dropped.
 */

function multiSelect(
  label: string,
  options: { value: string; label: string }[],
  selected: readonly string[],
  onChange: (values: string[]) => void,
): HTMLLabelElement {
  const field = el("label", "d-field schedules-builder-multifield");
  field.append(el("span", "d-label", label));
  const select = el("select", "d-select schedules-builder-multiselect");
  select.multiple = true;
  select.size = Math.min(4, Math.max(2, options.length));
  select.setAttribute("aria-label", label);
  for (const entry of options) {
    select.append(option(entry.value, entry.label, selected.includes(entry.value)));
  }
  select.addEventListener("change", () => {
    onChange([...select.selectedOptions].map((entry) => entry.value));
  });
  field.append(select);
  return field;
}

type ListKey = "pageIds" | "categoryIds" | "countTypes" | "spaceIds" | "itemKinds";

function setList(filter: ScheduleFilter, key: ListKey, values: string[]): void {
  const target = filter as Record<string, unknown>;
  if (values.length) target[key] = values;
  else delete target[key];
}

function pageOptions(ctx: BuilderContext): { value: string; label: string }[] {
  return ctx.project.pages.map((page) => ({
    value: page.id,
    label:
      pageDisplayName(ctx.project, page.id) ||
      t("schedules.pageOnly", { page: pageNumber(ctx.project, page.id) }),
  }));
}

/**
 * Active filters as removable chips at the top of the section. The editors
 * below stay the source of truth; a chip only summarises and clears one
 * filter, so a value set in the editor is visible without opening anything.
 */
interface FilterChip {
  name: string;
  summary: string;
  clear: () => void;
}

function activeFilterChips(ctx: BuilderContext): FilterChip[] {
  const { project, draft } = ctx;
  const filters = draft.filters;
  const isSpace = draft.source === "spaces";
  const chips: FilterChip[] = [];
  const summarise = (values: readonly string[], labels: Map<string, string>): string =>
    values.map((value) => labels.get(value) ?? value).join(", ");

  const pageIds = filters.pageIds ?? [];
  if (pageIds.length) {
    chips.push({
      name: t("schedules.filter.page"),
      summary: summarise(
        pageIds,
        new Map(pageOptions(ctx).map((entry) => [entry.value, entry.label])),
      ),
      clear: () => setList(filters, "pageIds", []),
    });
  }
  if (!isSpace) {
    const categoryIds = filters.categoryIds ?? [];
    if (categoryIds.length) {
      chips.push({
        name: t("schedules.filter.category"),
        summary: summarise(
          categoryIds,
          new Map(project.categories.map((entry) => [entry.id, entry.name])),
        ),
        clear: () => setList(filters, "categoryIds", []),
      });
    }
    const countTypes = filters.countTypes ?? [];
    if (countTypes.length) {
      chips.push({
        name: t("schedules.filter.countType"),
        summary: summarise(
          countTypes,
          new Map(project.countTypes.map((entry) => [entry.id, countTypeLabel(project, entry.id)])),
        ),
        clear: () => setList(filters, "countTypes", []),
      });
    }
    const itemKinds = filters.itemKinds ?? [];
    if (itemKinds.length) {
      chips.push({
        name: t("schedules.filter.itemKind"),
        summary: summarise(
          itemKinds,
          new Map(MEASUREMENT_ITEM_KINDS.map((kind) => [kind, t(`kind.${kind}` as MessageKey)])),
        ),
        clear: () => setList(filters, "itemKinds", []),
      });
    }
  }
  const spaceIds = filters.spaceIds ?? [];
  if (spaceIds.length) {
    chips.push({
      name: t("schedules.filter.space"),
      summary: summarise(
        spaceIds,
        new Map(
          project.spaces.map((space) => [
            space.id,
            space.number ? `${space.number} ${space.name}` : space.name,
          ]),
        ),
      ),
      clear: () => setList(filters, "spaceIds", []),
    });
  }
  for (const filter of filters.custom ?? []) {
    const field =
      project.fieldDefinitions.find((entry) => entry.id === filter.fieldId)?.label ??
      filter.fieldId;
    chips.push({
      name: field,
      summary:
        filter.value === undefined
          ? t(`schedules.customOp.${filter.op}` as MessageKey)
          : String(filter.value),
      clear: () => {
        draft.filters.custom = (draft.filters.custom ?? []).filter((entry) => entry !== filter);
        if (!draft.filters.custom.length) delete draft.filters.custom;
      },
    });
  }
  return chips;
}

/**
 * Renders the chip row and returns a sync that re-renders it in place, so a
 * filter edit (which refreshes without rebuilding, to keep focus in the
 * multi-select) still updates the chips immediately.
 */
function filterChips(ctx: BuilderContext, section: HTMLElement): () => void {
  const row = el("div", "d-builder-chips schedules-builder-chips");
  section.append(row);
  const sync = (): void => {
    row.replaceChildren();
    for (const chip of activeFilterChips(ctx)) {
      const element = el("span", "d-builder-chip schedules-builder-chip");
      const remove = el("button", "d-iconbtn sm schedules-builder-chip-remove");
      remove.type = "button";
      const label = t("schedules.builder.removeFilterChip", { filter: chip.name });
      remove.setAttribute("aria-label", label);
      remove.title = label;
      remove.innerHTML = icon("close", 12);
      remove.addEventListener("click", () => {
        chip.clear();
        ctx.rebuild();
      });
      element.append(
        el("span", "schedules-builder-chip-text", `${chip.name}: ${chip.summary}`),
        remove,
      );
      row.append(element);
    }
  };
  sync();
  return sync;
}

function standardFilters(ctx: BuilderContext, section: HTMLElement, syncChips: () => void): void {
  const { project, draft } = ctx;
  const filters = draft.filters;
  const isSpace = draft.source === "spaces";
  section.append(
    multiSelect(t("schedules.filter.page"), pageOptions(ctx), filters.pageIds ?? [], (values) => {
      setList(filters, "pageIds", values);
      ctx.refresh();
      syncChips();
    }),
  );
  if (!isSpace) {
    section.append(
      multiSelect(
        t("schedules.filter.category"),
        project.categories.map((category) => ({ value: category.id, label: category.name })),
        filters.categoryIds ?? [],
        (values) => {
          setList(filters, "categoryIds", values);
          ctx.refresh();
          syncChips();
        },
      ),
      multiSelect(
        t("schedules.filter.countType"),
        project.countTypes.map((type) => ({
          value: type.id,
          label: countTypeLabel(project, type.id),
        })),
        filters.countTypes ?? [],
        (values) => {
          setList(filters, "countTypes", values);
          ctx.refresh();
          syncChips();
        },
      ),
      multiSelect(
        t("schedules.filter.itemKind"),
        MEASUREMENT_ITEM_KINDS.map((kind) => ({
          value: kind,
          label: t(`kind.${kind}` as MessageKey),
        })),
        filters.itemKinds ?? [],
        (values) => {
          setList(filters, "itemKinds", values);
          ctx.refresh();
          syncChips();
        },
      ),
    );
  }
  section.append(
    multiSelect(
      t("schedules.filter.space"),
      project.spaces.map((space) => ({
        value: space.id,
        label: space.number ? `${space.number} ${space.name}` : space.name,
      })),
      filters.spaceIds ?? [],
      (values) => {
        setList(filters, "spaceIds", values);
        ctx.refresh();
        syncChips();
      },
    ),
  );
}

export function filtersSection(ctx: BuilderContext): HTMLElement {
  const section = el(
    "section",
    "d-card d-card-pad schedules-builder-section schedules-builder-filters",
  );
  section.dataset.section = "filters";
  const head = el("div", "d-head-row schedules-builder-section-head");
  head.append(el("h3", "d-section-title schedules-builder-title", t("schedules.builder.filters")));
  section.append(head);
  const syncChips = filterChips(ctx, section);
  standardFilters(ctx, section, syncChips);
  customFilters(ctx, section, syncChips);
  const problems = scheduleDraftProblems(ctx.project, ctx.draft).filter(
    (problem) =>
      problem.code === "invalidFilter" ||
      problem.code === "inapplicableFilter" ||
      problem.code === "invalidCustomValue",
  );
  for (const problem of problems) {
    const field = problem.fieldId
      ? ctx.project.fieldDefinitions.find((entry) => entry.id === problem.fieldId)?.label
      : undefined;
    section.append(
      v5Notice(
        "warn",
        scheduleProblemText(problem, { filter: problem.ref, field }),
        "schedules-builder-filter-problem",
      ),
    );
  }
  return section;
}
