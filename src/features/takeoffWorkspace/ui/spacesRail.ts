import { t } from "../../../i18n";
import type { Project, Space } from "../../../model/types";
import { clear, el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import {
  applySpaceControlState,
  roomTextCandidates,
  spaceKindLabel,
  type SpaceArea,
  type SpaceDraft,
  type SpaceMeasurement,
} from "../../spaces";
import { visibleSpaceTree } from "../model/spaces";
import {
  buildSpaceTreeRow,
  captureSpaceRowFocus,
  findSpaceRow,
  focusSpaceRow,
  spacesWithDraft,
  SPACE_DRAFT_ROW_ID,
  type SpaceRowFocusPart,
} from "./spacesTreeRow";

/** Left rail of the takeoff workspace Utrymmen view: search, actions, tree. */

export interface SpacesRailCallbacks {
  onSearch: (query: string) => void;
  onNewSpace: () => void;
  onRoomText: () => void;
  onClearSearch: () => void;
  onSelectSpace: (spaceId: string) => void;
  onToggleExpanded: (spaceId: string) => void;
  onMoveSpace: (spaceId: string, direction: -1 | 1) => void;
  onRevealSpace: (measurement: SpaceMeasurement) => void;
  onLinkSelected: (space: Space) => void;
  onUnlinkSelected: (space: Space) => void;
  onRequestDelete: (spaceId: string) => void;
}

export interface SpacesRailRenderState {
  project: Project;
  areas: Map<string, SpaceArea>;
  query: string;
  expanded: ReadonlySet<string>;
  selectedSpaceId: string | null;
  draft: SpaceDraft | null;
  readOnly: boolean;
  reasonId?: string;
  selectedAreaCount: number;
}

export interface SpacesRail {
  element: HTMLElement;
  render: (state: SpacesRailRenderState) => void;
  focusSearch: () => void;
  focusSpace: (spaceId: string, part?: SpaceRowFocusPart) => boolean;
  scrollToSpace: (spaceId: string) => void;
}

/** Updates the reusable room-text control; returns whether it owned focus. */
function renderRoomText(
  state: SpacesRailRenderState,
  host: HTMLElement,
  button: HTMLButtonElement,
): boolean {
  const wasFocused = host.contains(document.activeElement);
  const pending = roomTextCandidates(state.project).filter((candidate) => !candidate.existing);
  if (!pending.length) {
    host.hidden = true;
    clear(host);
    return wasFocused;
  }
  host.hidden = false;
  const names = pending.map((candidate) => candidate.room).join(", ");
  const title = t("takeoffWorkspace.spaces.roomTextTitle", { names });
  button.title = title;
  button.innerHTML = `${icon("plus", 14)}<span>${t("spaces.roomTextAction")} (${pending.length})…</span>`;
  applySpaceControlState(button, false, state.readOnly, state.reasonId);
  if (!state.readOnly) button.title = title;
  if (button.parentElement !== host) host.append(button);
  return wasFocused;
}

export function createSpacesRail(callbacks: SpacesRailCallbacks): SpacesRail {
  const rail = el("aside", "tws-rail tws-spaces-rail") as HTMLElement;
  rail.dataset.twsMount = "spaces-rail";
  rail.setAttribute(
    "aria-label",
    t("takeoffWorkspace.railAria", { view: t("takeoffWorkspace.tab.spaces") }),
  );
  const pad = el("div", "rail-pad tws-spaces-rail-pad");
  const titleRow = el("div", "rail-title-row tws-spaces-title-row");
  const title = el("h2", "", t("takeoffWorkspace.tab.spaces"));
  const count = el("span", "d-pill tws-spaces-count", "0");
  const add = el(
    "button",
    "d-btn is-small is-primary rail-add-btn spaces-add",
  ) as HTMLButtonElement;
  add.type = "button";
  add.innerHTML = `${icon("plus", 14)}<span>${t("spaces.newSpace")}</span>`;
  add.setAttribute("aria-label", t("spaces.newSpace"));
  add.addEventListener("click", () => {
    if (add.disabled) return;
    callbacks.onNewSpace();
  });
  titleRow.append(title, count, add);

  const searchWrap = el("div", "d-search rail-search tws-spaces-search");
  const searchIcon = el("span", "rail-search-icon");
  searchIcon.innerHTML = icon("search", 14);
  const search = el("input", "d-input spaces-search") as HTMLInputElement;
  search.type = "search";
  search.autocomplete = "off";
  search.placeholder = t("spaces.searchPlaceholder");
  search.setAttribute("aria-label", t("spaces.searchAria"));
  search.addEventListener("input", () => callbacks.onSearch(search.value));
  searchWrap.append(searchIcon, search);

  const roomTextHost = el("div", "tws-spaces-room-text-host");
  const roomTextButton = el(
    "button",
    "d-btn is-small is-outline rail-action rail-room-text-btn spaces-room-text",
  ) as HTMLButtonElement;
  roomTextButton.type = "button";
  roomTextButton.addEventListener("click", () => {
    if (roomTextButton.disabled) return;
    callbacks.onRoomText();
  });
  const treeHost = el("div", "tws-spaces-tree-host");
  pad.append(
    titleRow,
    searchWrap,
    roomTextHost,
    treeHost,
    el("div", "rail-spacer"),
    el("p", "rail-note", t("takeoffWorkspace.help.spaces")),
  );
  rail.append(pad);

  const focusSpace = (spaceId: string, part: SpaceRowFocusPart = "select"): boolean => {
    const row = findSpaceRow(rail, spaceId);
    return row ? focusSpaceRow(row, part) : false;
  };

  const render = (state: SpacesRailRenderState): void => {
    const token = captureSpaceRowFocus(treeHost);
    if (search.value !== state.query) search.value = state.query;
    count.textContent = String(state.project.spaces.length);
    applySpaceControlState(add, false, state.readOnly, state.reasonId);
    if (!state.readOnly) add.title = t("spaces.newSpace");
    const roomTextWasFocused = renderRoomText(state, roomTextHost, roomTextButton);
    if (roomTextWasFocused) {
      if (!roomTextHost.hidden && !roomTextButton.disabled) {
        roomTextButton.focus({ preventScroll: true });
      } else {
        (add.disabled ? search : add).focus({ preventScroll: true });
      }
    }

    clear(treeHost);
    const searching = Boolean(state.query.trim());
    const rows = visibleSpaceTree(spacesWithDraft(state.project.spaces, state.draft, searching), {
      query: state.query,
      expanded: state.expanded,
      kindLabel: spaceKindLabel,
    });
    if (!rows.length) {
      if (searching) {
        const empty = el("div", "tws-spaces-empty tws-spaces-empty-search");
        empty.append(el("p", "d-empty-inline", t("spaces.searchEmpty")));
        const clearButton = el(
          "button",
          "d-btn is-small tws-spaces-clear-search",
          t("takeoffWorkspace.spaces.clearSearch"),
        ) as HTMLButtonElement;
        clearButton.type = "button";
        clearButton.addEventListener("click", () => callbacks.onClearSearch());
        empty.append(clearButton);
        treeHost.append(empty);
      } else {
        treeHost.append(
          el(
            "p",
            "d-empty-inline tws-spaces-rail-empty",
            state.project.spaces.length
              ? t("spaces.searchEmpty")
              : t("takeoffWorkspace.spaces.railEmpty"),
          ),
        );
      }
      return;
    }
    const tree = el("div", "tws-space-tree");
    tree.setAttribute("role", "tree");
    tree.setAttribute("aria-label", t("takeoffWorkspace.spaces.treeAria"));
    const draftNew = Boolean(state.draft && state.draft.id === undefined);
    const selectedRowId = draftNew ? SPACE_DRAFT_ROW_ID : state.selectedSpaceId;
    for (const rowNode of rows) {
      tree.append(
        buildSpaceTreeRow(rowNode, state, callbacks, {
          searchActive: searching,
          selected: rowNode.space.id === selectedRowId,
        }),
      );
    }
    if (!tree.querySelector<HTMLElement>('[role="treeitem"][tabindex="0"]')) {
      const first = tree.querySelector<HTMLElement>('[role="treeitem"]');
      if (first) first.tabIndex = 0;
    }
    treeHost.append(tree);
    if (token) {
      const row = findSpaceRow(rail, token.id);
      if (row) focusSpaceRow(row, token.part);
    }
  };

  return {
    element: rail,
    render,
    focusSearch: () => search.focus({ preventScroll: true }),
    focusSpace,
    scrollToSpace: (spaceId) => {
      findSpaceRow(rail, spaceId)?.scrollIntoView?.({ block: "nearest" });
    },
  };
}
