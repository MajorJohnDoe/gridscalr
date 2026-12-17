import { t } from "../../../i18n";
import type { ToolSet } from "../../../model/types";
import { el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import type { ToolChestSetSelection } from "../state";
import { getTileDragRef } from "../dragRef";

/**
 * The vertical set icon rail: Favourites and Recent first, then the user's
 * own project and computer sets and the "+" new-set button. One
 * roving-tabindex stop; ArrowUp/Down move, Enter/Space select, Alt+Arrow
 * reorders an own set, and tiles can be dropped onto an own set of the same
 * home.
 */

export interface SetRailSetEntry {
  source: "project" | "local";
  set: ToolSet;
}

export interface SetRailOptions {
  sets: SetRailSetEntry[];
  selection: ToolChestSetSelection;
  favouriteCount: number;
  recentCount: number;
  canEditProjectSets: boolean;
  onSelect: (selection: ToolChestSetSelection) => void;
  onNewSet: () => void;
  onReorder: (source: "project" | "local", setId: string, step: number) => void;
  onDropTool: (
    source: "project" | "local",
    fromSetId: string,
    toolId: string,
    toSetId: string,
  ) => void;
  onMenu: (anchor: HTMLElement, selection: ToolChestSetSelection) => void;
}

function markerFor(kind: "project" | "local"): string {
  return t(kind === "project" ? "toolChest.marker.project" : "toolChest.marker.local");
}

function homeWord(kind: "project" | "local"): string {
  return t(kind === "project" ? "toolChest.sources.project" : "toolChest.sources.local");
}

export function renderSetRail(host: HTMLElement, options: SetRailOptions): void {
  host.replaceChildren();
  const rail = el("div", "toolchest-setrail");
  rail.setAttribute("role", "group");
  rail.setAttribute("aria-label", t("toolChest.toolSetLabel"));
  host.append(rail);

  const buttons: HTMLButtonElement[] = [];
  const mkButton = (args: {
    selection?: ToolChestSetSelection;
    iconName: string;
    label: string;
    marker?: "project" | "local";
    color?: string;
    disabled?: boolean;
    dropTarget?: { source: "project" | "local"; setId: string };
    actionOnly?: boolean;
  }): HTMLButtonElement => {
    const btn = el("button", "toolchest-setrail-btn") as HTMLButtonElement;
    btn.type = "button";
    btn.innerHTML = icon(args.iconName, 19);
    btn.title = args.label;
    btn.setAttribute("aria-label", args.label);
    const selected =
      !args.actionOnly &&
      args.selection !== undefined &&
      JSON.stringify(options.selection) === JSON.stringify(args.selection);
    btn.classList.toggle("is-active", selected);
    if (args.actionOnly) {
      btn.tabIndex = 0;
    } else {
      btn.setAttribute("aria-pressed", String(selected));
      btn.tabIndex = -1;
    }
    btn.disabled = args.disabled ?? false;
    if (args.color) btn.style.setProperty("--toolchest-set-color", args.color);
    if (args.marker) {
      const badge = el("span", "toolchest-setrail-marker");
      badge.dataset.marker = markerFor(args.marker);
      badge.setAttribute("aria-hidden", "true");
      btn.append(badge);
    }
    if (!args.actionOnly && args.selection) {
      const selection = args.selection;
      btn.addEventListener("click", () => options.onSelect(selection));
      btn.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        options.onMenu(btn, selection);
      });
    }
    if (args.dropTarget) {
      btn.dataset.toolchestSource = args.dropTarget.source;
      btn.dataset.toolchestSet = args.dropTarget.setId;
      btn.addEventListener("dragover", (event) => {
        if (getTileDragRef()) {
          event.preventDefault();
          btn.classList.add("is-drop-target");
        }
      });
      btn.addEventListener("dragleave", () => btn.classList.remove("is-drop-target"));
      btn.addEventListener("drop", (event) => {
        event.preventDefault();
        btn.classList.remove("is-drop-target");
        const ref = getTileDragRef();
        if (ref && ref.source === args.dropTarget!.source && ref.setId !== args.dropTarget!.setId) {
          options.onDropTool(
            args.dropTarget!.source,
            ref.setId,
            ref.toolId,
            args.dropTarget!.setId,
          );
        }
      });
    }
    if (!args.actionOnly) buttons.push(btn);
    rail.append(btn);
    return btn;
  };

  mkButton({
    selection: { kind: "favourites" },
    iconName: "star",
    label: `${t("toolChest.favourites")} (${options.favouriteCount})`,
  });
  mkButton({
    selection: { kind: "recent" },
    iconName: "clock",
    label: `${t("toolChest.recent")} (${options.recentCount})`,
  });

  rail.append(el("div", "toolchest-setrail-separator"));

  for (const entry of options.sets) {
    mkButton({
      selection: { kind: "set", source: entry.source, setId: entry.set.id },
      iconName: entry.set.icon,
      label: `${entry.set.name}, ${homeWord(entry.source)}`,
      marker: entry.source,
      color: entry.set.color,
      dropTarget: { source: entry.source, setId: entry.set.id },
    });
  }

  const plus = mkButton({
    iconName: "plus",
    label: t("toolChest.newSet"),
    actionOnly: true,
  });
  plus.addEventListener("click", () => options.onNewSet());

  // Roving tabindex: exactly one option stop in the tab order. The "+" action
  // button is skipped by arrow navigation.
  const selectedIndex = buttons.findIndex((btn) => btn.classList.contains("is-active"));
  const stop = selectedIndex >= 0 ? selectedIndex : 0;
  for (const [index, btn] of buttons.entries()) {
    btn.tabIndex = index === stop ? 0 : -1;
    btn.addEventListener("keydown", (event) => {
      const move = (delta: number) => {
        const next = buttons[(index + delta + buttons.length) % buttons.length];
        for (const other of buttons) other.tabIndex = -1;
        if (next) {
          next.tabIndex = 0;
          next.focus();
        }
      };
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const step = event.key === "ArrowDown" ? 1 : -1;
        if (event.altKey) {
          if (options.selection.kind === "set") {
            options.onReorder(options.selection.source, options.selection.setId, step);
          }
          event.preventDefault();
          return;
        }
        event.preventDefault();
        move(step);
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        btn.click();
      }
    });
    btn.addEventListener("focus", () => {
      for (const other of buttons) other.tabIndex = -1;
      btn.tabIndex = 0;
    });
  }
  buttons[stop]?.classList.add("is-roving");
}
