import { t, type MessageKey } from "../../../i18n";
import { formatNumber } from "../../../i18n/format";
import type { Space, SpaceKind } from "../../../model/types";
import { el, iconButton } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { showPopover } from "../../../ui/popover";
import { toast } from "../../../ui/toast";
import type { SpaceArea, SpaceMeasurement } from "../model";
import { areaWarningText } from "./messages";
import { applySpaceControlState } from "./readOnly";

/**
 * One row in the V5 space register table. The row owns its cells and row
 * actions only; mutations, delete confirmation and rerendering stay in the
 * list controller so every action remains one caller-owned undo step.
 */

export interface SpaceRowOptions {
  space: Space;
  depth: number;
  area: SpaceArea | undefined;
  duplicate: boolean;
  parentPath: string;
  hasChildren: boolean;
  /** Area measurements currently selected on the drawing. */
  selectedAreaCount: number;
  readOnly: boolean;
  /** View-only reason element id for disabled-control aria descriptions. */
  reasonId?: string;
  onEdit: (space: Space) => void;
  onReveal: (space: Space, measurement: SpaceMeasurement) => void;
  onLink: (space: Space) => void;
  onUnlink: (space: Space) => void;
  onMove: (space: Space, direction: -1 | 1) => void;
  onDelete: (space: Space) => void;
}

const KIND_LABELS: Record<SpaceKind, MessageKey> = {
  building: "fields.spaceKind.building",
  floor: "fields.spaceKind.floor",
  room: "fields.spaceKind.room",
  zone: "fields.spaceKind.zone",
};

const KIND_ICONS: Record<SpaceKind, string> = {
  building: "layout",
  floor: "layers",
  room: "area",
  zone: "shapes",
};

const AREA_SOURCES: Record<SpaceArea["source"], MessageKey> = {
  measured: "spaces.area.measured",
  manual: "spaces.area.manual",
  missing: "spaces.area.missing",
};

const EMPTY = "\u2014";

export function spaceKindLabel(kind: SpaceKind): string {
  return t(KIND_LABELS[kind]);
}

function sourcePill(source: SpaceArea["source"]): HTMLSpanElement {
  const tone = source === "missing" ? " is-warn" : source === "measured" ? " is-accent" : "";
  const pill = el("span", `d-pill space-source-pill${tone}`, t(AREA_SOURCES[source]));
  if (source === "missing") {
    const warn = el("span", "space-source-warn");
    warn.setAttribute("aria-hidden", "true");
    warn.innerHTML = icon("warning", 12);
    pill.prepend(warn);
  }
  return pill;
}

function statusLine(
  space: Space,
  area: SpaceArea | undefined,
  duplicate: boolean,
): { text: string; warning: boolean } | null {
  const warning = area?.warning && area.warning !== "noMeasurement" ? area.warning : null;
  if (warning) return { text: areaWarningText(warning), warning: true };
  if (area?.manualUnused) return { text: t("spaces.manualUnused"), warning: true };
  if (duplicate && space.number) {
    return { text: t("spaces.duplicateNumber", { number: space.number }), warning: true };
  }
  if (area && area.measurementCount > 0) {
    return { text: t("spaces.measurementCount", { count: area.measurementCount }), warning: false };
  }
  return null;
}

function nameCell(options: SpaceRowOptions): HTMLTableCellElement {
  const { space, area, duplicate, hasChildren } = options;
  const cell = el("td", "space-name-cell");
  const main = el("span", "cell-main space-row-main");
  const mark = el("span", hasChildren ? "space-row-expand" : "space-row-kind-icon");
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = icon(hasChildren ? "chevronDown" : KIND_ICONS[space.kind], 14);
  main.append(mark, el("strong", "space-name", space.name));
  if (space.number) main.append(el("span", "space-number", space.number));
  cell.append(main);

  const meta = el("div", "space-row-meta");
  const floorUsage = [space.floor, space.usage].filter(Boolean).join(" \u00b7 ");
  if (floorUsage) meta.append(el("p", "space-meta", floorUsage));
  const status = statusLine(space, area, duplicate);
  if (status) {
    meta.append(el("p", status.warning ? "space-warning" : "space-meta", status.text));
  }
  if (meta.childElementCount) cell.append(meta);
  return cell;
}

function areaCell(area: SpaceArea | undefined): HTMLTableCellElement {
  const cell = el("td", "num space-area-cell");
  if (area && area.areaM2 !== null) {
    cell.append(
      el("span", "space-area-value", t("spaces.areaValue", { area: formatNumber(area.areaM2, 2) })),
    );
  } else {
    cell.classList.add("is-missing", "d-muted");
    cell.textContent = EMPTY;
  }
  return cell;
}

function actionsCell(options: SpaceRowOptions, area: SpaceArea | undefined): HTMLTableCellElement {
  const { space, selectedAreaCount, readOnly, reasonId } = options;
  const cell = el("td", "actions space-actions-cell");
  const actions = el("div", "space-row-actions");
  const visibleLink = area?.links.find((entry) => entry.visible);
  const hasLinks = (area?.links.length ?? 0) > 0;

  const link = el(
    "button",
    `d-link small space-link-action${selectedAreaCount ? " is-prominent" : ""}`,
    t("spaces.linkSelected"),
  );
  link.type = "button";
  link.setAttribute("aria-label", t("spaces.linkAria", { name: space.name }));
  applySpaceControlState(link, false, readOnly, reasonId);
  link.addEventListener("click", () => {
    if (readOnly) return;
    if (!selectedAreaCount) {
      toast(t("spaces.linkNone"), "info");
      return;
    }
    options.onLink(space);
  });
  actions.append(link);

  if (hasLinks) {
    const unlink = el("button", "d-link small space-unlink-action", t("spaces.unlinkSelected"));
    unlink.type = "button";
    unlink.setAttribute("aria-label", t("spaces.unlinkAria", { name: space.name }));
    applySpaceControlState(unlink, false, readOnly, reasonId);
    unlink.addEventListener("click", () => {
      if (readOnly) return;
      if (!selectedAreaCount) {
        toast(t("spaces.linkNone"), "info");
        return;
      }
      options.onUnlink(space);
    });
    actions.append(unlink);
  }

  const edit = el("button", "d-link small space-edit-btn", t("spaces.edit"));
  edit.type = "button";
  edit.setAttribute("aria-label", t("spaces.editAria", { name: space.name }));
  edit.dataset.twsTargetId = space.id;
  edit.addEventListener("click", () => options.onEdit(space));
  actions.append(edit);

  const reason = readOnly ? t("viewOnly.disabled") : undefined;
  const more = iconButton(
    icon("moreHorizontal", 14),
    t("spaces.moreActions", { name: space.name }),
    () => {
      showPopover(more, [
        {
          label: t("spaces.revealAction"),
          icon: "search",
          disabled: !visibleLink,
          title: visibleLink ? undefined : t("spaces.revealNone"),
          action: () => {
            if (!visibleLink) {
              toast(t("spaces.revealNone"), "info");
              return;
            }
            options.onReveal(space, visibleLink);
          },
        },
        {
          label: t("spaces.moveUp"),
          icon: "up",
          disabled: readOnly,
          title: reason,
          action: () => options.onMove(space, -1),
        },
        {
          label: t("spaces.moveDown"),
          icon: "down",
          disabled: readOnly,
          title: reason,
          action: () => options.onMove(space, 1),
        },
        { separator: true },
        {
          label: t("common.delete"),
          icon: "trash",
          danger: true,
          disabled: readOnly,
          title: reason,
          action: () => options.onDelete(space),
        },
      ]);
    },
    "d-iconbtn sm space-more-btn",
  );
  actions.append(more);
  cell.append(actions);
  return cell;
}

export function spaceRow(options: SpaceRowOptions): HTMLTableRowElement {
  const { space, depth, area, parentPath, hasChildren } = options;
  const row = el("tr", "space-row");
  row.dataset.spaceId = space.id;
  row.dataset.depth = String(depth);
  row.dataset.kind = space.kind;
  row.dataset.hasChildren = String(hasChildren);
  row.style.setProperty("--space-depth", String(depth));

  const kind = el("td", "space-kind-cell");
  kind.append(el("span", "space-kind", spaceKindLabel(space.kind)));
  const path = el("td", parentPath ? "space-path" : "space-path d-muted", parentPath || EMPTY);
  const source = el("td", "space-source-cell");
  source.append(sourcePill(area?.source ?? "missing"));

  row.append(nameCell(options), kind, path, areaCell(area), source, actionsCell(options, area));
  return row;
}
