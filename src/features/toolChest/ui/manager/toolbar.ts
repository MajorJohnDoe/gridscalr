import { t } from "../../../../i18n";
import type { ToolSet, ToolType } from "../../../../model/types";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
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
  host.classList.add("mgr-toolbar");

  const searchWrap = el("div", "mgr-search-wrap");
  const searchIcon = el("span", "mgr-search-icon") as HTMLElement;
  searchIcon.innerHTML = icon("search", 14);
  searchIcon.setAttribute("aria-hidden", "true");
  const searchInput = el("input", "mgr-search-input") as HTMLInputElement;
  searchInput.type = "search";
  searchInput.dataset.mgrSearch = "";
  searchInput.value = ctx.state.search;
  searchInput.placeholder = t("toolChest.mgr.searchPlaceholder");
  searchInput.setAttribute("aria-label", t("toolChest.mgr.searchLabel"));
  const keyHint = el("span", "mgr-search-kbd", "/");
  keyHint.setAttribute("aria-hidden", "true");
  searchWrap.append(searchIcon, searchInput, keyHint);
  searchInput.addEventListener("input", () => {
    ctx.setSearch(searchInput.value);
  });

  const types = TYPE_ORDER.filter((type) => typesPresent(set).includes(type));
  if (ctx.state.typeFilter !== "all") {
    ctx.state.typeFilter = normalizeTypeFilter(set, ctx.state.typeFilter);
  }
  const typeSelect = el("select", "mgr-pill-select mgr-type-filter") as HTMLSelectElement;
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
    `mgr-fav-toggle${ctx.state.favouritesOnly ? " is-active" : ""}`,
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

  const segmented = el("div", "mgr-segmented");
  segmented.setAttribute("role", "group");
  segmented.setAttribute("aria-label", t("toolChest.mgr.viewGroup"));
  for (const view of ["grid", "table"] as const) {
    const button = el(
      "button",
      `mgr-seg-btn${ctx.state.view === view ? " is-active" : ""}`,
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

  const sortSelect = el("select", "mgr-pill-select mgr-sort-select") as HTMLSelectElement;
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
