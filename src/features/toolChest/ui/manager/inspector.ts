import { t } from "../../../../i18n";
import { el } from "../../../../ui/dom";
import type { ManagerContext } from "./context";
import { renderMultiInspector } from "./inspectorMulti";
import { renderSetInspector } from "./inspectorSet";
import { renderToolInspector } from "./inspectorTool";

/** Right inspector: one tool, multi-selection summary or compact set overview. */
export function renderInspector(ctx: ManagerContext, host: HTMLElement): void {
  host.replaceChildren();
  const current = ctx.currentSet();
  if (!current) {
    const empty = el("div", "mgr-insp-empty");
    const tip = el("div", "mgr-insp-tip");
    tip.append(
      el("strong", "", t("toolChest.mgr.noSetSelected")),
      el("p", "", t("toolChest.mgr.noSetSelectedHint")),
    );
    empty.append(tip);
    host.append(empty);
    return;
  }
  const { home, set } = current;
  const selected = set.tools.filter((tool) => ctx.state.selectedToolIds.has(tool.id));
  if (selected.length > 1) renderMultiInspector(ctx, host, home, set, selected);
  else if (selected.length === 1) renderToolInspector(ctx, host, home, set, selected[0]);
  else renderSetInspector(ctx, host, home, set);
}
