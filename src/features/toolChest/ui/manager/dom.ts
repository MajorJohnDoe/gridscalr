import { t } from "../../../../i18n";
import { formatDate } from "../../../../i18n/format";
import type { ToolChestTool, ToolMode } from "../../../../model/types";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import { TOOL_TYPE_META } from "../../model/tool";
import { isRawSvgTool } from "../../model/rawSvgTool";
import type { ToolChestSource } from "../../model/sourceFilter";
import { getLocalToolSets, getProjectToolSets } from "../../state";

/** Small shared presentation helpers for the Tool Chest manager panes. */

export function homeLabel(home: ToolChestSource): string {
  return t(home === "project" ? "toolChest.sources.project" : "toolChest.sources.local");
}

export function homeIcon(home: ToolChestSource): string {
  return home === "project" ? "folder" : "monitor";
}

export function otherHome(home: ToolChestSource): ToolChestSource {
  return home === "project" ? "local" : "project";
}

export function homeBadge(home: ToolChestSource): HTMLElement {
  const badge = el(
    "span",
    `mgr-home-badge ${home === "project" ? "is-project" : "is-local"}`,
  ) as HTMLElement;
  badge.innerHTML = icon(homeIcon(home), 12);
  badge.append(el("span", "", homeLabel(home)));
  return badge;
}

export function homeMini(home: ToolChestSource): HTMLElement {
  const badge = el(
    "span",
    `mgr-home-mini ${home === "project" ? "is-project" : "is-local"}`,
  ) as HTMLElement;
  badge.title = t(home === "project" ? "toolChest.home.project" : "toolChest.home.local");
  badge.innerHTML = icon(homeIcon(home), 12);
  badge.append(el("span", "", homeLabel(home)));
  return badge;
}

export function typeLabel(type: ToolChestTool["type"]): string {
  return t(TOOL_TYPE_META[type].labelKey);
}

export function toolTypeLabel(tool: ToolChestTool): string {
  const base = typeLabel(tool.type);
  if (tool.type !== "svg" || !isRawSvgTool(tool)) return base;
  return `${base} · ${t("toolChest.rawSvg.badge")}`;
}

export function toolTypeIcon(tool: ToolChestTool): string {
  return TOOL_TYPE_META[tool.type].badgeIcon;
}

export function modeLabel(mode: ToolMode): string {
  return t(
    mode === "properties"
      ? "toolChest.mode.properties"
      : mode === "copy"
        ? "toolChest.mode.copy"
        : "toolChest.mode.apply",
  );
}

export function modeHint(mode: ToolMode): string {
  return t(
    mode === "properties"
      ? "toolChest.mode.propertiesHint"
      : mode === "copy"
        ? "toolChest.mode.copyHint"
        : "toolChest.mgr.mode.applyHint",
  );
}

export function dateLabel(iso: string): string {
  if (!iso || Number.isNaN(Date.parse(iso))) return "–";
  return formatDate(iso);
}

export function iconMarkup(name: string, size = 14): string {
  return icon(name, size);
}

export function iconSpan(name: string, size = 14, className = "mgr-ic"): HTMLElement {
  const span = el("span", className) as HTMLElement;
  span.innerHTML = icon(name, size);
  span.setAttribute("aria-hidden", "true");
  return span;
}

/** Current sets for one home (fresh read each call). */
export function refreshableSetsFor(home: ToolChestSource) {
  return home === "project" ? getProjectToolSets() : getLocalToolSets();
}

export function makeButton(
  className: string,
  label: string,
  onClick: () => void,
  iconName?: string,
): HTMLButtonElement {
  const button = el("button", className) as HTMLButtonElement;
  button.type = "button";
  if (iconName) {
    button.innerHTML = icon(iconName, 14);
    button.append(el("span", "", label));
    button.setAttribute("aria-label", label);
  } else {
    button.textContent = label;
  }
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    onClick();
  });
  return button;
}

export function iconOnlyButton(
  className: string,
  label: string,
  iconName: string,
  onClick: () => void,
  size = 14,
): HTMLButtonElement {
  const button = el("button", className) as HTMLButtonElement;
  button.type = "button";
  button.title = label;
  button.setAttribute("aria-label", label);
  button.innerHTML = icon(iconName, size);
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    onClick();
  });
  return button;
}
