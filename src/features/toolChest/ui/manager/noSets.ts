import { t } from "../../../../i18n";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import { createSetAction, importSetAction } from "./actions";
import type { ManagerContext } from "./context";

/** Empty-library main view when neither home has a tool set yet. */
export function renderNoSetsView(ctx: ManagerContext, host: HTMLElement): void {
  const wrap = el("div", "mgr-no-sets-main");
  const glyph = el("div", "mgr-ns-icon") as HTMLElement;
  glyph.innerHTML = icon("toolbox", 28);
  glyph.setAttribute("aria-hidden", "true");
  const title = el("h3", "", t("toolChest.mgr.noSetsTitle"));
  const hint = el("p", "", t("toolChest.mgr.noSetsHint"));
  const actions = el("div", "mgr-empty-actions");
  const projectBtn = el("button", "btn btn-primary") as HTMLButtonElement;
  projectBtn.type = "button";
  projectBtn.dataset.newSetHome = "project";
  projectBtn.innerHTML = icon("plus", 14);
  projectBtn.append(el("span", "", t("toolChest.mgr.noSetsProject")));
  projectBtn.disabled = ctx.isReadOnly("project");
  projectBtn.addEventListener("click", () => {
    void createSetAction(ctx, "project");
  });
  const localBtn = el("button", "btn") as HTMLButtonElement;
  localBtn.type = "button";
  localBtn.dataset.newSetHome = "local";
  localBtn.innerHTML = icon("plus", 14);
  localBtn.append(el("span", "", t("toolChest.mgr.noSetsLocal")));
  localBtn.addEventListener("click", () => {
    void createSetAction(ctx, "local");
  });
  const importBtn = el("button", "btn ghost") as HTMLButtonElement;
  importBtn.type = "button";
  importBtn.textContent = t("toolChest.mgr.importTools");
  importBtn.addEventListener("click", () => {
    void importSetAction(ctx);
  });
  actions.append(projectBtn, localBtn, importBtn);
  wrap.append(glyph, title, hint, actions);
  host.append(wrap);
}
