import { t } from "../../../../i18n";
import type { ToolChestTool, ToolSet } from "../../../../model/types";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import type { ToolChestSource } from "../../model/sourceFilter";
import { setsForHome } from "../../state";
import type { ManagerContext } from "./context";
import { homeIcon, homeLabel, otherHome } from "./dom";

/** Shared inspector helpers: headings, clear link, meta rows and home marker. */

export function sectionTitle(text: string, action?: HTMLElement): HTMLElement {
  const row = el("div", "mgr-insp-section-title");
  row.append(el("span", "", text));
  if (action) row.append(action);
  return row;
}

export function clearLink(ctx: ManagerContext): HTMLButtonElement {
  const clear = el("button", "mgr-link-btn d-link small") as HTMLButtonElement;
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

export function kvRow(term: string, value: Node | string, sub?: string): HTMLElement {
  const row = el("div", "ws-meta-row mgr-kv-row");
  const label = el("span", "mgr-kv-label", term);
  const content = el("span", "mgr-kv-value");
  if (typeof value === "string") content.textContent = value;
  else content.append(value);
  if (sub) content.append(el("span", "mgr-kv-sub", sub));
  row.append(label, content);
  return row;
}

/** V5 home marker: accent project wash or warm computer wash with icon + word. */
export function inspectorHomePill(home: ToolChestSource): HTMLElement {
  const pill = el("span", `mgr-insp-home d-pill ${home === "project" ? "is-accent" : "is-local"}`);
  pill.innerHTML = icon(homeIcon(home), 12);
  pill.append(el("span", "", homeLabel(home)));
  return pill;
}

export type { ToolSet, ToolChestTool };
