import { t, type MessageKey } from "../../../i18n";
import { formatNumber } from "../../../i18n/format";
import type { Project, Space, SpaceKind } from "../../../model/types";
import { store } from "../../../state/store";
import { clear, el, iconButton } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { showPopover } from "../../../ui/popover";
import { toast } from "../../../ui/toast";
import { revalidateTargetNow } from "../../../ui/dialogs";
import type { SpaceArea, SpaceMeasurement } from "../model";
import { deleteSpace, moveSpace, spaceTree } from "../model";
import { areaWarningText } from "./messages";

/**
 * The space register: a tree of buildings, floors, rooms and zones with the
 * derived area per row. Link, unlink and edit are named text actions on the
 * row; reveal on the drawing, sibling moves and delete sit behind the
 * per-row overflow menu. Every mutation is one undo step, and a delete only
 * clears measurement links after an inline confirmation.
 */

export interface SpaceListOptions {
  project: Project;
  areas: Map<string, SpaceArea>;
  duplicates: Set<string>;
  /** Area measurements currently selected on the drawing. */
  selectedAreaCount: number;
  /** Search text; matching rows keep their ancestor rows for context. */
  query: string;
  onEdit: (space: Space) => void;
  onReveal: (space: Space, link: SpaceMeasurement) => void;
  onChanged: () => void;
  /** Asks the host to start the link action for one space. */
  onLink: (space: Space) => void;
  /** Asks the host to start the unlink action for one space. */
  onUnlink: (space: Space) => void;
}

const KIND_LABELS: Record<SpaceKind, MessageKey> = {
  building: "fields.spaceKind.building",
  floor: "fields.spaceKind.floor",
  room: "fields.spaceKind.room",
  zone: "fields.spaceKind.zone",
};

function areaText(area: SpaceArea | undefined): string {
  if (!area || area.areaM2 === null) return t("spaces.areaMissing");
  return t("spaces.areaValue", { area: formatNumber(area.areaM2, 2) });
}

function matchesQuery(space: Space, query: string): boolean {
  const haystacks = [space.name, space.number ?? "", t(KIND_LABELS[space.kind])];
  return haystacks.some((value) => value.toLowerCase().includes(query));
}

/**
 * The tree rows to show for a search: every match plus its ancestors, so a
 * room found by name still reads inside its building and floor. An empty
 * query shows the whole tree.
 */
function visibleNodes(project: Project, query: string) {
  const nodes = spaceTree(project.spaces);
  const needle = query.trim().toLowerCase();
  if (!needle) return nodes;
  const byId = new Map(project.spaces.map((space) => [space.id, space]));
  const keep = new Set<string>();
  for (const node of nodes) {
    if (!matchesQuery(node.space, needle)) continue;
    let current: Space | undefined = node.space;
    while (current && !keep.has(current.id)) {
      keep.add(current.id);
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
  }
  return nodes.filter((node) => keep.has(node.space.id));
}

export function spaceList(options: SpaceListOptions): HTMLElement {
  const { project, areas, duplicates } = options;
  const wrap = el("div", "d-card space-list");
  const confirm = el("div", "inline-confirm");
  confirm.hidden = true;
  const hideConfirm = () => {
    confirm.hidden = true;
    clear(confirm);
  };

  const remove = (space: Space) => {
    let cleared = 0;
    let removed = false;
    store.mutate((current) => {
      const result = deleteSpace(current, space.id);
      removed = result.removed;
      cleared = result.clearedMeasurements;
    }, "change");
    hideConfirm();
    if (!removed) {
      toast(t("spaces.deleteHasChildren"), "info");
      return;
    }
    toast(t("spaces.deleteDone", { name: space.name, count: cleared }), "info");
    options.onChanged();
  };

  const requestDelete = (space: Space) => {
    const linkCount = areas.get(space.id)?.links.length ?? 0;
    const childCount = project.spaces.filter(
      (entry) => entry.id !== space.id && (entry.parentId ?? "") === space.id,
    ).length;
    clear(confirm);
    confirm.hidden = false;
    if (childCount > 0) {
      confirm.append(
        el("p", "inline-confirm-text", t("spaces.deleteHasChildren")),
        el("p", "d-hint", t("spaces.childCount", { count: childCount })),
      );
      const close = el("button", "d-btn is-small is-ghost", t("common.close"));
      close.type = "button";
      close.addEventListener("click", hideConfirm);
      const actions = el("div", "inline-confirm-actions");
      actions.append(close);
      confirm.append(actions);
      close.focus();
      return;
    }
    confirm.append(
      el(
        "p",
        "inline-confirm-text",
        t("spaces.deleteConfirm", { name: space.name, count: linkCount }),
      ),
    );
    const actions = el("div", "inline-confirm-actions");
    const cancel = el("button", "d-btn is-small is-ghost", t("common.cancel"));
    cancel.type = "button";
    cancel.addEventListener("click", hideConfirm);
    const removeButton = el("button", "d-btn is-small is-danger", t("common.delete"));
    removeButton.type = "button";
    removeButton.addEventListener("click", () => {
      const problem = revalidateTargetNow({
        kind: "space",
        id: space.id,
        name: space.name,
        resolve: () =>
          store.project?.spaces.some((entry) => entry.id === space.id) ? space.id : null,
      });
      hideConfirm();
      if (problem) {
        toast(problem, "warning");
        return;
      }
      remove(space);
    });
    actions.append(cancel, removeButton);
    confirm.append(actions);
    removeButton.focus();
  };

  const move = (space: Space, direction: -1 | 1) => {
    let moved = false;
    store.mutate((current) => {
      moved = moveSpace(current.spaces, space.id, direction);
    }, "change");
    if (moved) options.onChanged();
  };

  const nodes = visibleNodes(project, options.query);
  if (!nodes.length) {
    const message = project.spaces.length ? t("spaces.searchEmpty") : t("spaces.empty");
    wrap.append(el("p", "d-empty-inline empty-note small", message));
    return wrap;
  }

  nodes.forEach((node) => {
    const { space, depth } = node;
    const area = areas.get(space.id);
    const row = el("div", "space-row");
    row.style.setProperty("--space-depth", String(depth));
    row.dataset.spaceId = space.id;

    const head = el("div", "space-row-head");
    head.append(el("span", "space-kind", t(KIND_LABELS[space.kind])));
    if (space.number) head.append(el("span", "space-number", space.number));
    head.append(el("span", "space-name", space.name));

    const source = area?.source ?? "missing";
    const badge = el(
      "span",
      `d-pill space-area-badge is-${source}${source === "missing" ? " is-warn" : source === "measured" ? " is-accent" : ""}`,
      t(`spaces.area.${source}` as MessageKey),
    );
    const measure = el("span", "space-area-value", areaText(area));
    head.append(badge, measure);
    row.append(head);

    if (space.floor || space.usage) {
      row.append(el("p", "space-meta", [space.floor, space.usage].filter(Boolean).join(" · ")));
    }
    // One short status line per row. The generic "no measurement is linked"
    // reason is carried once by the summary chips, not repeated on every row.
    const warning = area?.warning && area.warning !== "noMeasurement" ? area.warning : null;
    if (warning) {
      row.append(el("p", "space-warning", areaWarningText(warning)));
    } else if (area?.manualUnused) {
      row.append(el("p", "space-warning", t("spaces.manualUnused")));
    } else if (duplicates.has(space.id) && space.number) {
      row.append(el("p", "space-warning", t("spaces.duplicateNumber", { number: space.number })));
    } else if (area && area.measurementCount > 0) {
      row.append(
        el("p", "space-meta", t("spaces.measurementCount", { count: area.measurementCount })),
      );
    }

    const actions = el("div", "space-row-actions");
    const visibleLink = area?.links.find((entry) => entry.visible);
    const hasLinks = (area?.links.length ?? 0) > 0;

    const link = el(
      "button",
      `d-btn is-small space-link-action${options.selectedAreaCount ? " is-prominent is-primary" : " is-ghost"}`,
      t("spaces.linkSelected"),
    );
    link.type = "button";
    link.setAttribute("aria-label", t("spaces.linkAria", { name: space.name }));
    link.disabled = store.readOnly;
    link.addEventListener("click", () => {
      if (!options.selectedAreaCount) {
        toast(t("spaces.linkNone"), "info");
        return;
      }
      options.onLink(space);
    });
    actions.append(link);

    if (hasLinks) {
      const unlink = el(
        "button",
        "d-btn is-small is-ghost space-unlink-action",
        t("spaces.unlinkSelected"),
      );
      unlink.type = "button";
      unlink.setAttribute("aria-label", t("spaces.unlinkAria", { name: space.name }));
      unlink.disabled = store.readOnly;
      unlink.addEventListener("click", () => {
        if (!options.selectedAreaCount) {
          toast(t("spaces.linkNone"), "info");
          return;
        }
        options.onUnlink(space);
      });
      actions.append(unlink);
    }

    const edit = el("button", "d-btn is-small is-ghost space-edit-btn", t("spaces.edit"));
    edit.type = "button";
    edit.setAttribute("aria-label", t("spaces.editAria", { name: space.name }));
    edit.addEventListener("click", () => options.onEdit(space));
    actions.append(edit);

    const more = iconButton(
      icon("moreHorizontal", 14),
      t("spaces.moreActions", { name: space.name }),
      () => {
        showPopover(more, [
          {
            label: t("spaces.revealAction"),
            icon: "search",
            disabled: !visibleLink,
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
            disabled: store.readOnly,
            action: () => move(space, -1),
          },
          {
            label: t("spaces.moveDown"),
            icon: "down",
            disabled: store.readOnly,
            action: () => move(space, 1),
          },
          { separator: true },
          {
            label: t("common.delete"),
            icon: "trash",
            danger: true,
            disabled: store.readOnly,
            action: () => requestDelete(space),
          },
        ]);
      },
      "d-iconbtn sm space-more-btn",
    );
    actions.append(more);
    row.append(actions);
    wrap.append(row);
  });

  wrap.append(confirm);
  return wrap;
}
