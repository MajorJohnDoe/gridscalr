import { el } from "../../../ui/dom";
import { t } from "../../../i18n";

/**
 * The shared read-only empty state for takeoff tables: the dock preview and
 * the workspace Mängdscheman view render the same text. Creating a table is
 * an explicit action in the workspace, never a side effect of rendering this.
 */
export function emptyState(_host?: object, _options: { withCreate?: boolean } = {}): HTMLElement {
  const block = el("div", "schedules-empty");
  block.append(
    el("p", "schedules-empty-title", t("schedules.empty")),
    el("p", "schedules-empty-hint", t("schedules.emptyHint")),
  );
  return block;
}
