import { currentPageId } from "../../model/pages";
import type { QuantityFilters } from "../../model/quantity";
import { store } from "../../state/store";
import {
  quantityExportFiltersFor,
  quantitySummaryFiltersActive,
  type QuantityExportScope,
} from "./model";
import { quantityPanelState } from "./state";

/**
 * The one export-scope session state behind the Order dialog toolbar and the
 * Takeoff tab export bar. Both surfaces read and write the same value, and
 * `quantityExportFilters` turns it into the domain filters every quantity
 * export (CSV, XLSX, PDF) must honour, so a file can never silently differ
 * from the scope shown next to its button.
 */

export function quantityExportScope(): QuantityExportScope {
  return quantityPanelState.exportScope;
}

export function setQuantityExportScope(scope: QuantityExportScope): void {
  quantityPanelState.exportScope = scope;
}

/** Whether the summary currently includes hidden measurements. */
export function quantityIncludeHidden(): boolean {
  return quantityPanelState.includeHidden;
}

/** True when the summary filters narrow the rows beyond the default view. */
export function quantityExportFiltersActive(): boolean {
  return quantitySummaryFiltersActive(quantityPanelState);
}

/** The domain filters for the next quantity export, from the live project. */
export function quantityExportFilters(): QuantityFilters {
  const project = store.project;
  if (!project) return { page: "all", includeHidden: false };
  return quantityExportFiltersFor(
    currentPageId(project, store.ui.page),
    quantityPanelState,
    quantityPanelState.exportScope,
  );
}
