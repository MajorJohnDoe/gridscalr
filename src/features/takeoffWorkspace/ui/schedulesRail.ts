import type { Project } from "../../../model/types";
import { t } from "../../../i18n";
import { store } from "../../../state/store";
import { clear, el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { cachedSchedule, openScheduleBuilder } from "../../schedules";
import { scheduleSourceLabel } from "./schedulesChrome";

/** Left rail of saved schedules for Mängdscheman. */

export interface SchedulesRailOptions {
  reasonId: string;
  onSelectSchedule: (scheduleId: string) => void;
  onScheduleRailSearchChange?: (search: string) => void;
  onRefresh: () => void;
}

export interface SchedulesRailRenderState {
  selectedId: string | null;
  readOnly: boolean;
  search: string;
}

export interface SchedulesRail {
  element: HTMLElement;
  render: (project: Project, state: SchedulesRailRenderState) => void;
  focusSelected: (selectedId: string | null) => void;
  focusSchedule: (id: string) => void;
  dispose: () => void;
}

export function createSchedulesRail(options: SchedulesRailOptions): SchedulesRail {
  let disposed = false;
  const railButtons = new Map<string, HTMLButtonElement>();
  const viewLabel = t("takeoffWorkspace.tab.schedules");

  const rail = el("aside", "tws-rail tws-sched-rail") as HTMLElement;
  rail.dataset.twsMount = "schedules-rail";
  rail.setAttribute("aria-label", t("takeoffWorkspace.railAria", { view: viewLabel }));
  const pad = el("div", "rail-pad");
  const railSearchWrap = el("div", "d-search rail-search tws-sched-rail-search");
  const railSearchIcon = el("span", "rail-search-icon");
  railSearchIcon.innerHTML = icon("search", 14);
  const railSearchInput = el("input", "d-input") as HTMLInputElement;
  railSearchInput.type = "search";
  railSearchInput.id = "tws-sched-rail-search";
  railSearchInput.placeholder = t("takeoffWorkspace.schedules.railSearch");
  railSearchInput.setAttribute("aria-label", t("takeoffWorkspace.schedules.railSearchAria"));
  railSearchInput.autocomplete = "off";
  railSearchInput.addEventListener("input", () =>
    options.onScheduleRailSearchChange?.(railSearchInput.value),
  );
  railSearchWrap.append(railSearchIcon, railSearchInput);
  const titleRow = el("div", "rail-title-row");
  const count = el("span", "d-pill tws-sched-count", "0");
  const add = el(
    "button",
    "d-btn is-small is-primary rail-add-btn tws-sched-new",
  ) as HTMLButtonElement;
  add.type = "button";
  add.id = "tws-sched-new";
  add.dataset.twsAction = "new-schedule";
  add.textContent = t("takeoffWorkspace.schedules.new");
  add.title = t("takeoffWorkspace.schedules.newAria");
  add.setAttribute("aria-label", t("takeoffWorkspace.schedules.new"));
  add.addEventListener("click", () => {
    if (store.readOnly) return;
    void openScheduleBuilder().then(() => {
      options.onRefresh();
      if (!focusControl(add)) focusHeading();
    });
  });
  titleRow.append(el("h2", "", viewLabel), count, add);
  const list = el("div", "sched-list tws-sched-list");
  const railEmpty = el(
    "p",
    "rail-note tws-sched-rail-empty",
    t("takeoffWorkspace.schedules.railEmpty"),
  );
  railEmpty.hidden = true;
  pad.append(
    railSearchWrap,
    titleRow,
    list,
    railEmpty,
    el("div", "rail-spacer"),
    el("p", "rail-note", t("takeoffWorkspace.schedules.railNote")),
  );
  rail.append(pad);

  const focusHeading = (): void => {
    rail
      .closest(".tws-view")
      ?.querySelector<HTMLElement>("[data-tws-view-heading]")
      ?.focus({ preventScroll: true });
  };

  const focusControl = (target: HTMLElement | undefined): boolean => {
    if (
      !target?.isConnected ||
      target.closest("[inert], [hidden]") ||
      ("disabled" in target && (target as HTMLButtonElement).disabled)
    ) {
      return false;
    }
    target.focus({ preventScroll: true });
    return document.activeElement === target;
  };

  const focusSchedule = (id: string): void => {
    focusControl(railButtons.get(id));
  };

  const focusSelected = (selectedId: string | null): void => {
    if (selectedId && focusControl(railButtons.get(selectedId))) return;
    if (!focusControl(add)) focusHeading();
  };

  const render = (project: Project, state: SchedulesRailRenderState): void => {
    if (disposed) return;
    if (railSearchInput.value !== state.search) railSearchInput.value = state.search;
    const schedules = project.schedules;
    count.textContent = String(schedules.length);
    add.disabled = state.readOnly;
    if (state.readOnly) {
      add.title = t("viewOnly.disabled");
      add.setAttribute("aria-describedby", options.reasonId);
    } else {
      add.title = t("takeoffWorkspace.schedules.newAria");
      add.removeAttribute("aria-describedby");
    }
    const active = document.activeElement;
    const focusedId =
      active instanceof HTMLElement && list.contains(active)
        ? (active.dataset.scheduleId ?? null)
        : null;
    clear(list);
    railButtons.clear();
    const query = state.search.trim().toLocaleLowerCase();
    let visibleCount = 0;
    for (const entry of schedules) {
      const result = cachedSchedule(store.revision, project, entry);
      const label = scheduleSourceLabel(entry.source);
      const metaText = `${label} · ${t("takeoffWorkspace.schedules.rows", { count: result.rowCount })}`;
      if (
        query &&
        !entry.name.toLocaleLowerCase().includes(query) &&
        !label.toLocaleLowerCase().includes(query) &&
        !metaText.toLocaleLowerCase().includes(query)
      ) {
        continue;
      }
      visibleCount += 1;
      const isActive = entry.id === state.selectedId;
      const item = el(
        "button",
        `sched-item tws-sched-item${isActive ? " is-active" : ""}`,
      ) as HTMLButtonElement;
      item.type = "button";
      item.dataset.scheduleId = entry.id;
      item.dataset.twsTargetId = entry.id;
      item.setAttribute("aria-pressed", String(isActive));
      item.title = entry.name;
      const mark = el("span", "sched-icon");
      mark.innerHTML = icon(entry.source === "spaces" ? "shapes" : "schedule", 14);
      const main = el("span", "sched-main");
      main.append(el("span", "sched-name", entry.name), el("span", "sched-meta", metaText));
      const pill = el(
        "span",
        `d-pill tws-sched-pill ${entry.source === "spaces" ? "is-local" : "is-accent"}`,
        label,
      );
      item.append(mark, main, pill);
      item.addEventListener("click", () => {
        if (entry.id !== state.selectedId) options.onSelectSchedule(entry.id);
        focusSchedule(entry.id);
      });
      list.append(item);
      railButtons.set(entry.id, item);
    }
    railEmpty.textContent =
      schedules.length === 0
        ? t("takeoffWorkspace.schedules.railEmpty")
        : t("takeoffWorkspace.schedules.railSearchEmpty");
    railEmpty.hidden = schedules.length === 0 ? false : visibleCount > 0;
    if (focusedId) focusSchedule(focusedId);
  };

  return {
    element: rail,
    render,
    focusSelected,
    focusSchedule,
    dispose: () => {
      disposed = true;
      railButtons.clear();
      clear(rail);
    },
  };
}
