import { t } from "../../../i18n";
import { pageNumber } from "../../../model/pages";
import type { Project } from "../../../model/types";
import {
  mountQuantities,
  quantityExportFiltersActive,
  quantityExportScope,
  quantityIncludeHidden,
  setQuantityExportScope,
  setQuantityPanelIncludeHidden,
  takeoffPipeline,
  type QuantityExportScope,
  type TakeoffPipeline,
} from "../../quantities";
import { el, option } from "../../../ui/dom";

/**
 * The one-takeoff-flow sections of the Takeoff tab, in pipeline order: the
 * status strip, the consolidated "why is a number missing" line, the Order
 * summary (the quantities panel itself, so its maths and filters are the
 * dialog's own), and the sticky export bar with its explicit scope. This
 * module only presents and forwards host actions; every number comes from
 * the shared quantity engine or the pure pipeline counts.
 */

export type QuantityExportKind = "quantity-csv" | "quantity-xlsx" | "quantity-pdf";

export interface TakeoffFlowHost {
  refresh?: () => void;
  goToPage?: (page: number) => void;
  openSpaces?: () => void;
  exportQuantity?: (kind: QuantityExportKind) => void;
}

function scrollToSection(from: HTMLElement, id: string): void {
  const panel = from.closest(".schedules-panel") ?? document;
  panel.querySelector<HTMLElement>(`#${id}`)?.scrollIntoView({ block: "start" });
}

function step(
  index: number,
  labelKey: Parameters<typeof t>[0],
  detail: string,
  targetId: string,
): HTMLElement {
  const item = el("li", "takeoff-step-item");
  const button = el("button", "takeoff-step");
  button.type = "button";
  button.dataset.target = targetId;
  button.append(
    el("span", "takeoff-step-label", `${index}. ${t(labelKey)}`),
    el("span", "takeoff-step-detail", detail),
  );
  button.addEventListener("click", () => scrollToSection(button, targetId));
  item.append(button);
  return item;
}

/** The five-step pipeline strip: a status bar, not a wizard. */
export function pipelineStripElement(project: Project, spacesWithoutArea: number): HTMLElement {
  const pipeline = takeoffPipeline(project, spacesWithoutArea);
  const strip = el("ol", "takeoff-pipeline");
  strip.setAttribute("aria-label", t("schedules.pipeline.aria"));

  const measureParts = [
    t("schedules.pipeline.measurements", { count: pipeline.visibleMeasurements }),
  ];
  if (pipeline.withoutScale > 0) {
    measureParts.push(t("schedules.pipeline.withoutScale", { count: pipeline.withoutScale }));
  }
  const categorizeParts = [
    t("schedules.pipeline.categorized", { count: pipeline.categorized }),
    t("schedules.pipeline.onlyRoom", { count: pipeline.onlyRoom }),
  ];
  if (pipeline.uncategorized > 0) {
    categorizeParts.push(t("schedules.pipeline.uncategorized", { count: pipeline.uncategorized }));
  }
  strip.append(
    step(1, "schedules.pipeline.measure", measureParts.join(" · "), "takeoff-summary"),
    step(2, "schedules.pipeline.categorize", categorizeParts.join(" · "), "takeoff-summary"),
    step(
      3,
      "schedules.pipeline.quantities",
      t("schedules.pipeline.quantityRows", { count: pipeline.quantityRows }),
      "takeoff-summary",
    ),
    step(
      4,
      "schedules.pipeline.order",
      t("schedules.pipeline.orderRows", { count: pipeline.orderRows }),
      "takeoff-summary",
    ),
    step(
      5,
      "schedules.pipeline.export",
      quantityExportScope() === "shown"
        ? t("schedules.export.scopeShown")
        : t("schedules.export.scopeAll"),
      "takeoff-export",
    ),
  );
  return strip;
}

interface WhyPart {
  text: string;
  actionLabel?: string;
  action?: () => void;
}

/**
 * One consolidated line naming every exclusion in words, each with the remedy
 * that already exists (include hidden, calibrate the page, open the space
 * register). Returns null when nothing is missing.
 */
export function whyMissingElement(
  project: Project,
  pipeline: TakeoffPipeline,
  host: TakeoffFlowHost,
): HTMLElement | null {
  const parts: WhyPart[] = [];
  if (pipeline.hiddenExcluded > 0 && !quantityIncludeHidden()) {
    parts.push({
      text: t("quantity.hiddenExcluded", { count: pipeline.hiddenExcluded }),
      actionLabel: t("schedules.why.includeHidden"),
      action: () => {
        setQuantityPanelIncludeHidden(true);
        host.refresh?.();
      },
    });
  }
  if (pipeline.withoutScale > 0) {
    parts.push({
      text: t("schedules.why.withoutScale", { count: pipeline.withoutScale }),
      actionLabel: t("schedules.why.calibrate"),
      action:
        pipeline.firstUncalibratedPageId && host.goToPage
          ? () => host.goToPage?.(pageNumber(project, pipeline.firstUncalibratedPageId!))
          : undefined,
    });
  }
  if (pipeline.spacesWithoutArea > 0) {
    parts.push({
      text: t("schedules.why.spaceWithoutArea", { count: pipeline.spacesWithoutArea }),
      actionLabel: t("schedules.why.openSpaces"),
      action: host.openSpaces,
    });
  }
  if (pipeline.clampedRows > 0) {
    parts.push({ text: t("schedules.why.deductionExceeds", { count: pipeline.clampedRows }) });
  }
  if (!parts.length) return null;

  const wrap = el("div", "takeoff-why");
  wrap.setAttribute("role", "status");
  wrap.append(el("span", "takeoff-why-title", t("schedules.why.title")));
  parts.forEach((part, index) => {
    if (index > 0) wrap.append(el("span", "takeoff-why-sep", " · "));
    wrap.append(el("span", "takeoff-why-text", part.text));
    if (part.actionLabel && part.action) {
      const button = el("button", "btn btn-small btn-ghost takeoff-why-action", part.actionLabel);
      button.type = "button";
      button.addEventListener("click", part.action);
      wrap.append(el("span", "takeoff-why-sep", " "), button);
    }
  });
  return wrap;
}

/**
 * The Summary section: the Order panel mounted in the tab. Its filters belong
 * to it alone, and because it is the same mounted panel the dialog uses, the
 * rows are byte-identical for the same project and filters.
 */
export function summarySectionElement(
  project: Project,
  spacesWithoutArea: number,
  host: TakeoffFlowHost,
): HTMLElement {
  const section = el("section", "takeoff-summary-section");
  section.id = "takeoff-summary";
  section.tabIndex = -1;
  section.dataset.summaryFocus = "summary";
  section.append(el("h3", "takeoff-section-title", t("schedules.summary.title")));
  section.append(el("p", "takeoff-section-intro", t("schedules.summary.intro")));
  const why = whyMissingElement(project, takeoffPipeline(project, spacesWithoutArea), host);
  if (why) section.append(why);
  const hostElement = el("div", "takeoff-summary-host");
  section.append(hostElement);
  mountQuantities(hostElement);
  return section;
}

/**
 * The sticky export bar. The scope selector is always visible next to the
 * buttons; when filters narrow the summary but the scope exports everything,
 * the bar says so in words instead of letting the file silently differ.
 */
export function exportBarElement(host: TakeoffFlowHost, tableFiltersActive: boolean): HTMLElement {
  const bar = el("section", "takeoff-export-bar");
  bar.id = "takeoff-export";
  const scope = quantityExportScope();

  const label = el("label", "takeoff-export-scope-field");
  label.append(el("span", "takeoff-export-scope-label", t("schedules.export.scope")));
  const select = el("select", "select takeoff-export-scope");
  select.setAttribute("aria-label", t("schedules.export.scope"));
  select.dataset.summaryFocus = "export-scope";
  select.append(
    option("shown", t("schedules.export.scopeShown"), scope === "shown"),
    option("all", t("schedules.export.scopeAll"), scope === "all"),
  );
  select.value = scope;
  select.addEventListener("change", () => {
    setQuantityExportScope(select.value === "shown" ? "shown" : "all");
    host.refresh?.();
  });
  label.append(select);
  bar.append(label);

  const buttons = el("div", "takeoff-export-buttons");
  for (const [kind, key] of [
    ["quantity-csv", "quantityDialog.csv"],
    ["quantity-xlsx", "quantityDialog.excel"],
    ["quantity-pdf", "quantityDialog.pdf"],
  ] as const) {
    const button = el("button", "btn btn-small takeoff-export-btn", t(key));
    button.type = "button";
    button.dataset.exportKind = kind;
    if (!host.exportQuantity) button.disabled = true;
    button.addEventListener("click", () => host.exportQuantity?.(kind));
    buttons.append(button);
  }
  bar.append(buttons);

  if (scope === "all" && (tableFiltersActive || quantityExportFiltersActive())) {
    bar.append(el("p", "takeoff-export-warning", t("schedules.export.warningAll")));
  }
  return bar;
}

export type { QuantityExportScope };
