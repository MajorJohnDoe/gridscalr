import { t } from "../../../../i18n";
import type { ToolSet, ToolType } from "../../../../model/types";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import { v5Search } from "../../../dialogHost";
import {
  normalizeTypeFilter,
  typesPresent,
  type ManagerSort,
  type ManagerTypeFilter,
  type ManagerView,
} from "../../model/manager";
import type { ManagerContext } from "./context";
import { typeLabel } from "./dom";

const TYPE_ORDER: readonly ToolType[] = [
  "measure",
  "count",
  "symbol",
  "stamp",
  "text",
  "shape",
  "templateRef",
  "image",
  "svg",
  "fieldSet",
  "selection",
];

/**
 * Single-row library toolbar: search with `/` hint, type filter, favourites
 * toggle, gallery/table segmented control and sort selector. Subgroups live in
 * the sidebar tree, never as a chip row here.
 */

export function renderToolbar(ctx: ManagerContext, host: HTMLElement, set: ToolSet): void {
  host.replaceChildren();
  if (!set.tools.length) {
    host.hidden = true;
    return;
  }
  host.hidden = false;
  host.classList.add("mgr-toolbar", "ws-toolbar");

  const search = v5Search(
    t("toolChest.mgr.searchLabel"),
    t("toolChest.mgr.searchPlaceholder"),
    (value) => ctx.setSearch(value),
    ctx.state.search,
  );
  search.element.classList.add("mgr-search-wrap");
  search.input.classList.add("mgr-search-input");
  search.input.dataset.mgrSearch = "";
  const keyHint = el("span", "d-kbd mgr-search-kbd", "/");
  keyHint.setAttribute("aria-hidden", "true");
  search.element.append(keyHint);
  const searchWrap = search.element;

  const types = TYPE_ORDER.filter((type) => typesPresent(set).includes(type));
  if (ctx.state.typeFilter !== "all") {
    ctx.state.typeFilter = normalizeTypeFilter(set, ctx.state.typeFilter);
  }
  const typeSelect = el("select", "d-select mgr-pill-select mgr-type-filter") as HTMLSelectElement;
  typeSelect.dataset.mgrFocus = "type";
  typeSelect.setAttribute("aria-label", t("toolChest.mgr.typeFilter"));
  const allOption = document.createElement("option");
  allOption.value = "all";
  allOption.textContent = t("toolChest.mgr.allTypes");
  typeSelect.append(allOption);
  for (const type of types) {
    const option = document.createElement("option");
    option.value = type;
    option.textContent = typeLabel(type);
    typeSelect.append(option);
  }
  typeSelect.value = normalizeTypeFilter(set, ctx.state.typeFilter);
  typeSelect.addEventListener("change", () => {
    ctx.setTypeFilter(typeSelect.value as ManagerTypeFilter);
  });

  const favToggle = el(
    "button",
    `d-btn is-small mgr-fav-toggle${ctx.state.favouritesOnly ? " is-active" : ""}`,
  ) as HTMLButtonElement;
  favToggle.type = "button";
  favToggle.dataset.action = "fav-filter";
  favToggle.setAttribute("aria-pressed", String(ctx.state.favouritesOnly));
  favToggle.innerHTML = icon("star", 14);
  favToggle.append(el("span", "", t("toolChest.mgr.favouritesToggle")));
  favToggle.addEventListener("click", () => {
    const next = !ctx.state.favouritesOnly;
    favToggle.classList.toggle("is-active", next);
    favToggle.setAttribute("aria-pressed", String(next));
    ctx.setFavouritesOnly(next);
  });

  const segmented = el("div", "d-seg mgr-segmented");
  segmented.setAttribute("role", "group");
  segmented.setAttribute("aria-label", t("toolChest.mgr.viewGroup"));
  for (const view of ["grid", "table"] as const) {
    const button = el(
      "button",
      `d-seg-btn mgr-seg-btn${ctx.state.view === view ? " is-active" : ""}`,
    ) as HTMLButtonElement;
    button.type = "button";
    button.dataset.view = view;
    button.setAttribute("aria-pressed", String(ctx.state.view === view));
    const labelText = view === "grid" ? t("toolChest.mgr.viewGrid") : t("toolChest.mgr.viewTable");
    button.title = labelText;
    button.setAttribute("aria-label", labelText);
    button.innerHTML = icon(view === "grid" ? "grid" : "list", 14);
    button.addEventListener("click", () => {
      for (const sibling of segmented.querySelectorAll<HTMLButtonElement>("[data-view]")) {
        const active = sibling.dataset.view === view;
        sibling.classList.toggle("is-active", active);
        sibling.setAttribute("aria-pressed", String(active));
      }
      ctx.setView(view as ManagerView);
    });
    segmented.append(button);
  }

  const sortSelect = el("select", "d-select mgr-pill-select mgr-sort-select") as HTMLSelectElement;
  sortSelect.setAttribute("aria-label", t("toolChest.mgr.sortLabel"));
  for (const sort of ["manual", "name", "updated", "type"] as const) {
    const option = document.createElement("option");
    option.value = sort;
    option.textContent = t(`toolChest.mgr.sort.${sort}` as const);
    option.selected = ctx.state.sort === sort;
    sortSelect.append(option);
  }
  sortSelect.value = ctx.state.sort;
  sortSelect.addEventListener("change", () => {
    ctx.setSort(sortSelect.value as ManagerSort);
  });

  host.append(searchWrap, typeSelect, favToggle, segmented, sortSelect);
}
