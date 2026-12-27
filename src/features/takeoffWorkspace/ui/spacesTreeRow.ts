import { t } from "../../../i18n";
import { formatNumber } from "../../../i18n/format";
import type { Space, SpaceKind } from "../../../model/types";
import { el, iconButton } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { showPopover } from "../../../ui/popover";
import { applySpaceControlState, type SpaceArea, type SpaceDraft } from "../../spaces";
import { SPACE_DRAFT_TREE_ID, type TakeoffSpaceTreeRow } from "../model/spaces";
import type { SpacesRailCallbacks, SpacesRailRenderState } from "./spacesRail";

/** One accessible tree row (and its row overflow actions) for Utrymmen. */

export const SPACE_DRAFT_ROW_ID = SPACE_DRAFT_TREE_ID;
export type SpaceRowFocusPart = "select" | "toggle" | "overflow" | "link" | "unlink" | "row";

const KIND_ICONS: Record<SpaceKind, string> = {
  building: "layout",
  floor: "layers",
  room: "area",
  zone: "shapes",
};

const PART_SELECTORS: Record<SpaceRowFocusPart, string> = {
  select: ".space-edit-btn",
  toggle: "[data-tree-toggle]",
  overflow: "[data-tree-overflow]",
  link: "[data-tree-link]",
  unlink: "[data-tree-unlink]",
  row: "",
};

export function spacesWithDraft(
  spaces: readonly Space[],
  draft: SpaceDraft | null,
  searchActive: boolean,
): readonly Space[] {
  if (!draft || draft.id !== undefined || searchActive) return spaces;
  const space: Space = {
    id: SPACE_DRAFT_ROW_ID,
    kind: draft.kind,
    name: draft.name.trim() || t("spaces.newSpace"),
    areaMode: draft.areaMode,
    createdAt: "",
    updatedAt: "",
  };
  if (draft.parentId.trim()) space.parentId = draft.parentId.trim();
  if (draft.number.trim()) space.number = draft.number.trim();
  return [...spaces, space];
}

export function findSpaceRow(root: HTMLElement, id: string): HTMLElement | null {
  return (
    [...root.querySelectorAll<HTMLElement>("[data-space-id]")].find(
      (node) => node.dataset.spaceId === id,
    ) ?? null
  );
}

function setTreeRowTabStop(row: HTMLElement): void {
  const tree = row.closest<HTMLElement>('[role="tree"]');
  if (!tree) return;
  for (const entry of tree.querySelectorAll<HTMLElement>('[role="treeitem"]')) {
    entry.tabIndex = entry === row ? 0 : -1;
  }
}

export function focusSpaceRow(row: HTMLElement, part: SpaceRowFocusPart): boolean {
  const selector = PART_SELECTORS[part];
  const target = (selector ? row.querySelector<HTMLElement>(selector) : null) ?? row;
  const focusHeading = (): false => {
    row
      .closest(".tws-view")
      ?.querySelector<HTMLElement>("[data-tws-view-heading]")
      ?.focus({ preventScroll: true });
    return false;
  };
  if (!target) return focusHeading();
  if ("disabled" in target && (target as HTMLButtonElement).disabled) return focusHeading();
  if (target.closest("[inert], [hidden]")) return focusHeading();
  setTreeRowTabStop(row);
  if (!target.matches("input, select, textarea, button, [tabindex], [role='treeitem']")) {
    target.tabIndex = -1;
  }
  target.focus({ preventScroll: true });
  return document.activeElement === target || focusHeading();
}

function moveTreeFocus(row: HTMLElement, key: string): boolean {
  const tree = row.closest<HTMLElement>('[role="tree"]');
  if (!tree) return false;
  const rows = [...tree.querySelectorAll<HTMLElement>('[role="treeitem"]')];
  const index = rows.indexOf(row);
  if (index < 0) return false;
  let next: number;
  if (key === "Home") next = 0;
  else if (key === "End") next = rows.length - 1;
  else if (key === "ArrowUp") next = Math.max(0, index - 1);
  else next = Math.min(rows.length - 1, index + 1);
  if (next === index) return false;
  return focusSpaceRow(rows[next], "row");
}

export function captureSpaceRowFocus(
  treeHost: HTMLElement,
): { id: string; part: SpaceRowFocusPart } | null {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !treeHost.contains(active)) return null;
  const row = active.closest<HTMLElement>("[data-space-id]");
  if (!row || !row.dataset.spaceId) return null;
  let part: SpaceRowFocusPart = "row";
  if (active.matches(".space-edit-btn")) part = "select";
  else if (active.matches("[data-tree-toggle]")) part = "toggle";
  else if (active.matches("[data-tree-overflow]")) part = "overflow";
  else if (active.matches("[data-tree-link]")) part = "link";
  else if (active.matches("[data-tree-unlink]")) part = "unlink";
  return { id: row.dataset.spaceId, part };
}

function rowLabel(space: Space): string {
  return space.id === SPACE_DRAFT_ROW_ID ? t("spaces.newSpace") : space.name;
}

function rowMeta(
  space: Space,
  area: SpaceArea | undefined,
): { text: string; warn: boolean } | null {
  if (space.id === SPACE_DRAFT_ROW_ID) return null;
  if (area && area.areaM2 !== null) {
    return { text: t("spaces.areaValue", { area: formatNumber(area.areaM2, 2) }), warn: false };
  }
  if (space.kind === "room" || space.kind === "zone") {
    return { text: t("spaces.area.missing"), warn: true };
  }
  return null;
}

export interface SpaceTreeRowOptions {
  searchActive: boolean;
  selected: boolean;
}

export function buildSpaceTreeRow(
  rowNode: TakeoffSpaceTreeRow,
  state: SpacesRailRenderState,
  callbacks: SpacesRailCallbacks,
  options: SpaceTreeRowOptions,
): HTMLElement {
  const { space, depth, hasChildren, expanded } = rowNode;
  const draft = space.id === SPACE_DRAFT_ROW_ID;
  const area = state.areas.get(space.id);
  const item = el(
    "div",
    `tws-space-item space-row${options.selected ? " is-active" : ""}${draft ? " is-draft" : ""}`,
  );
  item.setAttribute("role", "treeitem");
  item.dataset.spaceId = space.id;
  item.dataset.kind = space.kind;
  item.style.setProperty("--space-depth", String(depth));
  item.setAttribute("aria-level", String(depth + 1));
  item.setAttribute("aria-selected", String(options.selected));
  if (hasChildren) item.setAttribute("aria-expanded", String(expanded));
  item.tabIndex = options.selected ? 0 : -1;

  const inner = el("div", "tws-space-tree-row");
  if (hasChildren && !options.searchActive) {
    const label = rowLabel(space);
    const toggle = el("button", "tws-space-toggle") as HTMLButtonElement;
    toggle.type = "button";
    toggle.dataset.treeToggle = space.id;
    toggle.setAttribute("aria-expanded", String(expanded));
    toggle.setAttribute(
      "aria-label",
      t(expanded ? "takeoffWorkspace.spaces.collapse" : "takeoffWorkspace.spaces.expand", {
        name: label,
      }),
    );
    toggle.title = toggle.getAttribute("aria-label") ?? "";
    toggle.innerHTML = icon(expanded ? "chevronDown" : "chevronRight", 12);
    toggle.addEventListener("click", (event) => {
      event.stopPropagation();
      callbacks.onToggleExpanded(space.id);
    });
    inner.append(toggle);
  } else {
    const spacer = el("span", "tws-space-toggle-static");
    spacer.setAttribute("aria-hidden", "true");
    if (hasChildren) spacer.innerHTML = icon(expanded ? "chevronDown" : "chevronRight", 12);
    inner.append(spacer);
  }

  const main = el("button", "tws-space-main space-edit-btn") as HTMLButtonElement;
  main.type = "button";
  main.tabIndex = -1;
  main.dataset.twsTargetId = space.id;
  main.setAttribute(
    "aria-label",
    draft ? t("spaces.newSpace") : t("spaces.editAria", { name: space.name }),
  );
  if (draft) main.title = t("takeoffWorkspace.spaces.draftNote");
  main.addEventListener("click", (event) => {
    event.stopPropagation();
    callbacks.onSelectSpace(space.id);
  });
  const kindIcon = el("span", "tws-space-kind-icon");
  kindIcon.setAttribute("aria-hidden", "true");
  kindIcon.innerHTML = icon(KIND_ICONS[space.kind] ?? "area", 13);
  main.append(kindIcon, el("span", "space-name tws-space-label", rowLabel(space)));
  inner.append(main);
  if (space.number && !draft) {
    inner.append(el("span", "space-number tws-space-number", space.number));
  }
  const meta = rowMeta(space, area);
  if (meta) {
    inner.append(el("span", `tws-space-meta${meta.warn ? " is-warn" : ""}`, meta.text));
  }

  if (!draft) {
    const actions = el("div", "space-row-actions tws-space-row-actions");
    const link = iconButton(
      icon("plus", 13),
      t("spaces.linkAria", { name: space.name }),
      (event) => {
        event.stopPropagation();
        callbacks.onLinkSelected(space);
      },
      `d-iconbtn sm space-link-action${state.selectedAreaCount ? " is-prominent" : ""}`,
    );
    link.dataset.treeLink = space.id;
    applySpaceControlState(link, false, state.readOnly, state.reasonId);
    actions.append(link);

    if ((area?.links.length ?? 0) > 0) {
      const unlink = iconButton(
        icon("minus", 13),
        t("spaces.unlinkAria", { name: space.name }),
        (event) => {
          event.stopPropagation();
          callbacks.onUnlinkSelected(space);
        },
        "d-iconbtn sm space-unlink-action",
      );
      unlink.dataset.treeUnlink = space.id;
      applySpaceControlState(unlink, false, state.readOnly, state.reasonId);
      actions.append(unlink);
    }

    const visibleLink = area?.links.find((entry) => entry.visible);
    const reason = state.readOnly ? t("viewOnly.disabled") : undefined;
    const more = iconButton(
      icon("moreHorizontal", 14),
      t("spaces.moreActions", { name: space.name }),
      (event) => {
        event.stopPropagation();
        showPopover(more, [
          {
            label: t("spaces.revealAction"),
            icon: "search",
            disabled: !visibleLink,
            title: visibleLink ? undefined : t("spaces.revealNone"),
            action: () => {
              if (visibleLink) callbacks.onRevealSpace(visibleLink);
            },
          },
          {
            label: t("spaces.moveUp"),
            icon: "up",
            disabled: state.readOnly,
            title: reason,
            action: () => callbacks.onMoveSpace(space.id, -1),
          },
          {
            label: t("spaces.moveDown"),
            icon: "down",
            disabled: state.readOnly,
            title: reason,
            action: () => callbacks.onMoveSpace(space.id, 1),
          },
          { separator: true },
          {
            label: t("common.delete"),
            icon: "trash",
            danger: true,
            disabled: state.readOnly,
            title: reason,
            action: () => callbacks.onRequestDelete(space.id),
          },
        ]);
      },
      "d-iconbtn sm space-more-btn",
    );
    more.dataset.treeOverflow = space.id;
    actions.append(more);
    inner.append(actions);
  }

  item.append(inner);
  item.addEventListener("click", (event) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, input, select, [role='button']")) return;
    callbacks.onSelectSpace(space.id);
  });
  item.addEventListener("keydown", (event) => {
    const target = event.target as Element | null;
    const onRow =
      target === item || target === main || Boolean(target?.closest("[data-tree-toggle]"));
    if (onRow && ["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) {
      if (moveTreeFocus(item, event.key)) event.preventDefault();
      return;
    }
    const expand = event.key === "ArrowRight" && !expanded;
    const collapse = event.key === "ArrowLeft" && expanded;
    if (onRow && hasChildren && (expand || collapse)) {
      event.preventDefault();
      callbacks.onToggleExpanded(space.id);
      return;
    }
    if (target === item && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      callbacks.onSelectSpace(space.id);
    }
  });
  return item;
}
