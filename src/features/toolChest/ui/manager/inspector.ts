import { t } from "../../../../i18n";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import type { ManagerContext } from "./context";
import { renderMultiInspector } from "./inspectorMulti";
import { renderSetInspector } from "./inspectorSet";
import { renderToolInspector } from "./inspectorTool";

/** Right inspector: one tool, multi-selection summary or compact set overview. */

export function renderInspector(ctx: ManagerContext, host: HTMLElement): void {
  host.replaceChildren();
  host.classList.add("ws-inspector");
  const current = ctx.currentSet();
  if (!current) {
    const empty = el("div", "mgr-insp-empty d-empty");
    const iconTile = el("span", "mgr-insp-empty-ic d-empty-icon") as HTMLElement;
    iconTile.innerHTML = icon("toolbox", 18);
    iconTile.setAttribute("aria-hidden", "true");
    empty.append(
      iconTile,
      el("strong", "", t("toolChest.mgr.noSetSelected")),
      el("p", "", t("toolChest.mgr.noSetSelectedHint")),
    );
    host.append(empty);
    return;
  }
  const { home, set } = current;
  const selected = set.tools.filter((tool) => ctx.state.selectedToolIds.has(tool.id));
  if (selected.length > 1) renderMultiInspector(ctx, host, home, set, selected);
  else if (selected.length === 1) renderToolInspector(ctx, host, home, set, selected[0]);
  else renderSetInspector(ctx, host, home, set);
}
