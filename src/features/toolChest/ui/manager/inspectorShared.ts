import { t } from "../../../../i18n";
import type { ToolChestTool, ToolSet } from "../../../../model/types";
import { el } from "../../../../ui/dom";
import type { ToolChestSource } from "../../model/sourceFilter";
import { setsForHome } from "../../state";
import type { ManagerContext } from "./context";
import { otherHome } from "./dom";

/** Shared inspector helpers: section headings, clear link and copy target rule. */

export function sectionTitle(text: string, action?: HTMLElement): HTMLElement {
  const row = el("div", "mgr-insp-section-title");
  row.append(el("span", "", text));
  if (action) row.append(action);
  return row;
}

export function clearLink(ctx: ManagerContext): HTMLButtonElement {
  const clear = el("button", "mgr-link-btn") as HTMLButtonElement;
  clear.type = "button";
  clear.dataset.action = "clear-selection";
  clear.textContent = t("toolChest.mgr.insp.clear");
  clear.addEventListener("click", () => ctx.clearToolSelection());
  return clear;
}

export function copyTargetAvailable(ctx: ManagerContext, home: ToolChestSource): boolean {
  const other = otherHome(home);
  if (other === "project") return !ctx.isReadOnly("project") && setsForHome("project").length > 0;
  return setsForHome("local").length > 0;
}

export function kvRow(
  term: string,
  value: Node | string,
  sub?: string,
): [HTMLElement, HTMLElement] {
  const dt = el("dt", "", term);
  const dd = el("dd");
  if (typeof value === "string") dd.append(el("span", "", value));
  else dd.append(value);
  if (sub) dd.append(el("span", "mgr-kv-sub", sub));
  return [dt, dd];
}

export type { ToolSet, ToolChestTool };
