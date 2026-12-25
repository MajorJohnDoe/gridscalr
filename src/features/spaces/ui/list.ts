import { t } from "../../../i18n";
import { spaceParentMap } from "../../../model/spaces";
import type { Project, Space } from "../../../model/types";
import { store } from "../../../state/store";
import { clear, el } from "../../../ui/dom";
import { revalidateTargetNow } from "../../../ui/dialogs";
import { toast } from "../../../ui/toast";
import type { SpaceArea, SpaceMeasurement } from "../model";
import { deleteSpace, moveSpace, spaceTree } from "../model";
import { spaceKindLabel, spaceRow } from "./row";

/**
 * The V5 space register table. Search keeps matching rows and their ancestors
 * so a room still reads inside its building and floor. Every mutation is one
 * undo step, and a delete only clears measurement links after an inline
 * confirmation once a stable target id has been revalidated.
 */

export interface SpaceListOptions {
  project: Project;
  areas: Map<string, SpaceArea>;
  duplicates: Set<string>;
  /** Area measurements currently selected on the drawing. */
  selectedAreaCount: number;
  /** Search text; matching rows keep their ancestor rows for context. */
  query: string;
  /** View-only reason element id for disabled-control aria descriptions. */
  reasonId?: string;
  onEdit: (space: Space) => void;
  onReveal: (space: Space, link: SpaceMeasurement) => void;
  onChanged: () => void;
  /** Asks the host to start the link action for one space. */
  onLink: (space: Space) => void;
  /** Asks the host to start the unlink action for one space. */
  onUnlink: (space: Space) => void;
}

function matchesQuery(space: Space, query: string): boolean {
  const haystacks = [space.name, space.number ?? "", spaceKindLabel(space.kind)];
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

function ancestorPath(
  space: Space,
  byId: ReadonlyMap<string, Space>,
  parentOf: ReadonlyMap<string, string | null>,
): string {
  const names: string[] = [];
  const seen = new Set<string>([space.id]);
  let current = parentOf.get(space.id) ?? null;
  while (current && !seen.has(current)) {
    seen.add(current);
    const parent = byId.get(current);
    if (!parent) break;
    names.unshift(parent.name);
    current = parentOf.get(current) ?? null;
  }
  return names.join(" / ");
}

export function spaceList(options: SpaceListOptions): HTMLElement {
  const { project, areas, duplicates } = options;
  const register = el("div", "spaces-register");
  const wrap = el("div", "d-table-wrap spaces-table-wrap");
  const table = el("table", "d-table spaces-table");
  const thead = el("thead");
  const headRow = el("tr");
  const headers = [
    t("spaces.name"),
    t("spaces.kind"),
    t("spaces.columns.location"),
    t("spaces.columns.area"),
    t("spaces.columns.source"),
    t("spaces.columns.actions"),
  ];
  headers.forEach((label, index) => {
    const th = el("th", "", label);
    th.scope = "col";
    if (index === 3) th.classList.add("num");
    if (index === 5) th.classList.add("spaces-actions-head");
    headRow.append(th);
  });
  thead.append(headRow);
  const tbody = el("tbody");
  table.append(thead, tbody);
  wrap.append(table);

  const confirm = el("div", "inline-confirm");
  confirm.hidden = true;
  const hideConfirm = () => {
    confirm.hidden = true;
    clear(confirm);
  };

  const remove = (space: Space) => {
    if (store.readOnly) return;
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
    if (store.readOnly) return;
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
    if (store.readOnly) return;
    let moved = false;
    store.mutate((current) => {
      moved = moveSpace(current.spaces, space.id, direction);
    }, "change");
    if (moved) options.onChanged();
  };

  const nodes = visibleNodes(project, options.query);
  if (!nodes.length) {
    const emptyRow = el("tr", "space-empty-row");
    const cell = el("td", "space-empty-cell");
    cell.colSpan = headers.length;
    const message = project.spaces.length ? t("spaces.searchEmpty") : t("spaces.empty");
    cell.append(el("p", "d-empty-inline empty-note small", message));
    emptyRow.append(cell);
    tbody.append(emptyRow);
  } else {
    const parentOf = spaceParentMap(project.spaces);
    const byId = new Map(project.spaces.map((space) => [space.id, space]));
    const parents = new Set(
      [...parentOf.values()].filter((id): id is string => typeof id === "string"),
    );
    for (const node of nodes) {
      const { space, depth } = node;
      tbody.append(
        spaceRow({
          space,
          depth,
          area: areas.get(space.id),
          duplicate: duplicates.has(space.id),
          parentPath: ancestorPath(space, byId, parentOf),
          hasChildren: parents.has(space.id),
          selectedAreaCount: options.selectedAreaCount,
          readOnly: store.readOnly,
          reasonId: options.reasonId,
          onEdit: options.onEdit,
          onReveal: options.onReveal,
          onLink: options.onLink,
          onUnlink: options.onUnlink,
          onMove: move,
          onDelete: requestDelete,
        }),
      );
    }
  }

  register.append(wrap, confirm);
  return register;
}
