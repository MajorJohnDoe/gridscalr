import { t } from "../../../i18n";
import type { ToolChestTool } from "../../../model/types";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { TOOL_TYPE_META } from "../model/tool";
import { fieldSetToolSummary } from "../model/fieldSetTool";
import { selectionToolSummary } from "../model/selectionTool";
import { templateEntries } from "../templates";
import type { ToolChestSource } from "../model/sourceFilter";
import { isRawSvgTool } from "../model/rawSvgTool";
import { toolPreviewElement } from "./thumbnails";
import { getTileDragRef, setTileDragRef, type TileDragRef } from "../dragRef";
export { getTileDragRef, setTileDragRef, type TileDragRef };

/**
 * Tool tiles in the panel grid. A tile shows the preview, the name, a small
 * type badge in the corner and the placement mode as words. Tiles are
 * divs with roving tabindex (the panel owns arrow-key navigation);
 * activation arms the tool, long-press/right-click opens the same menu.
 */

export interface TileOptions {
  tool: ToolChestTool;
  /** Localized source word shown on the tile (Project / This computer). */
  sourceLabel: string;
  /** Home used to resolve a resource-backed thumbnail. */
  source?: ToolChestSource;
  setName: string;
  armed: boolean;
  missingTemplate?: boolean;
  missingImage?: boolean;
  missingSvg?: boolean;
  missingFieldSet?: boolean;
  missingSelectionResource?: boolean;
  onActivate: () => void;
  onMenu: (anchor: HTMLElement) => void;
  onToggleFavorite?: () => void;
  dragRef?: TileDragRef;
}

export function modeLabelKey(
  mode: ToolChestTool["mode"],
): "toolChest.mode.properties" | "toolChest.mode.copy" | "toolChest.mode.apply" {
  return mode === "properties"
    ? "toolChest.mode.properties"
    : mode === "copy"
      ? "toolChest.mode.copy"
      : "toolChest.mode.apply";
}

export function renderToolTile(options: TileOptions): HTMLElement {
  const { tool } = options;
  const typeMeta = TOOL_TYPE_META[tool.type];
  const cell = el("div", "toolchest-tile-cell");
  const tile = el("div", `toolchest-tile${options.armed ? " is-armed" : ""}`) as HTMLElement;
  tile.tabIndex = -1;
  tile.setAttribute("role", "button");
  tile.draggable = tool.type !== "templateRef" && tool.type !== "fieldSet";
  tile.dataset.toolId = tool.id;
  const fieldSetSummary = fieldSetToolSummary(tool);
  const fieldSetWords = fieldSetSummary
    ? `${fieldSetSummary.name} ${t("toolChest.fieldSet.fieldCount", { count: fieldSetSummary.fieldCount })}`
    : "";
  const selectionSummary = selectionToolSummary(tool);
  const selectionWords = selectionSummary
    ? t("toolChest.selection.summary", {
        count: selectionSummary.count,
        kind: t(
          selectionSummary.layerKind === "measure"
            ? "toolChest.selection.kindMeasure"
            : "toolChest.selection.kindDraw",
        ),
      })
    : "";
  const invalidSelection = tool.type === "selection" && !selectionSummary;
  const rawSvg = isRawSvgTool(tool);
  const missingSvgKey = rawSvg ? "toolChest.rawSvg.resourceMissing" : "toolChest.svgMissing";
  const aria = [
    `${tool.name} ${t(modeLabelKey(tool.mode))}`,
    t(typeMeta.labelKey),
    rawSvg ? t("toolChest.rawSvg.badgeHint") : "",
    fieldSetWords,
    selectionWords,
    invalidSelection ? t("toolChest.selection.invalidSnapshot") : "",
    options.sourceLabel,
    options.setName,
    options.missingTemplate ? t("toolChest.templateMissing") : "",
    options.missingImage ? t("toolChest.imageMissing") : "",
    options.missingSvg ? t(missingSvgKey) : "",
    options.missingFieldSet ? t("toolChest.fieldSet.missingSnapshot") : "",
    options.missingSelectionResource ? t("toolChest.selection.resourceMissing") : "",
  ]
    .filter(Boolean)
    .join(", ");
  tile.title = aria;

  tile.append(toolPreviewElement(tool, options.source));
  tile.append(el("div", "toolchest-tile-name", tool.name));
  const badges = el("div", "toolchest-tile-badges");
  const typeBadge = el("span", "toolchest-badge toolchest-badge-type") as HTMLElement;
  typeBadge.innerHTML = icon(typeMeta.badgeIcon, 11);
  typeBadge.title = t(typeMeta.labelKey);
  typeBadge.setAttribute("aria-label", t(typeMeta.labelKey));
  const modeBadge = el("span", "toolchest-badge toolchest-badge-mode", t(modeLabelKey(tool.mode)));
  badges.append(typeBadge, modeBadge);
  if (rawSvg) {
    const rawBadge = el("span", "toolchest-badge toolchest-badge-raw", t("toolChest.rawSvg.badge"));
    rawBadge.title = t("toolChest.rawSvg.badgeHint");
    rawBadge.setAttribute("aria-label", t("toolChest.rawSvg.badgeHint"));
    badges.append(rawBadge);
  }
  if (options.missingTemplate) {
    badges.append(
      el("span", "toolchest-badge toolchest-badge-missing", t("toolChest.templateMissing")),
    );
  }
  if (options.missingImage) {
    badges.append(
      el("span", "toolchest-badge toolchest-badge-missing", t("toolChest.imageMissing")),
    );
  }
  if (options.missingSvg) {
    badges.append(el("span", "toolchest-badge toolchest-badge-missing", t(missingSvgKey)));
  }
  if (options.missingFieldSet) {
    badges.append(
      el(
        "span",
        "toolchest-badge toolchest-badge-missing",
        t("toolChest.fieldSet.missingSnapshot"),
      ),
    );
  }
  if (invalidSelection) {
    badges.append(
      el(
        "span",
        "toolchest-badge toolchest-badge-missing",
        t("toolChest.selection.invalidSnapshot"),
      ),
    );
  }
  if (options.missingSelectionResource) {
    badges.append(
      el(
        "span",
        "toolchest-badge toolchest-badge-missing",
        t("toolChest.selection.resourceMissing"),
      ),
    );
  }
  tile.append(badges);
  const supplemental = [
    rawSvg ? t("toolChest.rawSvg.badgeHint") : "",
    fieldSetWords,
    selectionWords,
    invalidSelection ? t("toolChest.selection.invalidSnapshot") : "",
    options.sourceLabel,
    options.setName,
    options.missingTemplate ? t("toolChest.templateMissing") : "",
    options.missingImage ? t("toolChest.imageMissing") : "",
    options.missingSvg ? t(missingSvgKey) : "",
    options.missingFieldSet ? t("toolChest.fieldSet.missingSnapshot") : "",
    options.missingSelectionResource ? t("toolChest.selection.resourceMissing") : "",
  ]
    .filter(Boolean)
    .join(", ");
  tile.append(el("span", "toolchest-sr-only", supplemental));

  if (tool.favorite || options.onToggleFavorite) {
    const star = el("button", "toolchest-tile-star") as HTMLButtonElement;
    star.type = "button";
    star.innerHTML = icon(tool.favorite ? "starFilled" : "star", 13);
    star.title = t("toolChest.favourite");
    star.setAttribute("aria-label", `${t("toolChest.favourite")}: ${tool.name}`);
    star.setAttribute("aria-pressed", String(tool.favorite));
    star.tabIndex = -1;
    star.addEventListener("click", (event) => {
      event.stopPropagation();
      options.onToggleFavorite?.();
    });
    cell.append(star);
  }

  tile.addEventListener("click", () => options.onActivate());
  tile.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    options.onMenu(tile);
  });
  let longPressTimer: number | null = null;
  tile.addEventListener("pointerdown", () => {
    longPressTimer = window.setTimeout(() => options.onMenu(tile), 550);
  });
  const clearLongPress = () => {
    if (longPressTimer !== null) window.clearTimeout(longPressTimer);
    longPressTimer = null;
  };
  tile.addEventListener("pointerup", clearLongPress);
  tile.addEventListener("pointerleave", clearLongPress);
  tile.addEventListener("dragstart", (event) => {
    const ref = options.dragRef ?? null;
    setTileDragRef(ref);
    event.dataTransfer?.setData(
      "application/x-gridscalr-tool",
      ref ? JSON.stringify(ref) : tool.id,
    );
    if (event.dataTransfer) event.dataTransfer.effectAllowed = "copyMove";
  });
  tile.addEventListener("dragend", () => setTileDragRef(null));
  tile.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      options.onActivate();
    } else if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
      event.preventDefault();
      options.onMenu(tile);
    }
  });
  cell.prepend(tile);
  return cell;
}

export function templateResolvesForTile(tool: ToolChestTool, home: ToolChestSource): boolean {
  const ref = tool.templateRef;
  if (!ref) return false;
  const entries = templateEntries();
  if (ref.owner === "factory")
    return entries.some((e) => e.owner === "factory" && e.id === ref.templateId);
  return entries.some(
    (e) => e.owner === ref.owner && e.id === ref.templateId && ref.owner === home,
  );
}

export function handleGridKeys(grid: HTMLElement, event: KeyboardEvent): void {
  const tiles = [...grid.querySelectorAll<HTMLElement>("[data-tool-id]")];
  const active = document.activeElement as HTMLElement | null;
  const index = active ? tiles.indexOf(active) : -1;
  if (index < 0) return;
  const columns = Math.max(
    1,
    tiles.filter((tile) => Math.abs(tile.offsetTop - tiles[0].offsetTop) < 4).length,
  );
  let next: number;
  if (event.key === "ArrowRight") next = Math.min(tiles.length - 1, index + 1);
  else if (event.key === "ArrowLeft") next = Math.max(0, index - 1);
  else if (event.key === "ArrowDown") next = Math.min(tiles.length - 1, index + columns);
  else if (event.key === "ArrowUp") next = Math.max(0, index - columns);
  else if (event.key === "Home") next = 0;
  else if (event.key === "End") next = tiles.length - 1;
  else return;
  event.preventDefault();
  for (const tile of tiles) tile.tabIndex = -1;
  const target = tiles[next];
  if (target) {
    target.tabIndex = 0;
    target.focus();
  }
}
