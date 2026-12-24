import { t } from "../../../../i18n";
import { formatBytes } from "../../../../io/platform";
import type { ToolSet } from "../../../../model/types";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import { toolSetApproxBytes } from "../../io/toolsFile";
import type { ToolChestSource } from "../../model/sourceFilter";
import { setsForHome } from "../../state";
import { editSetAction, toggleSetFavouriteAction } from "./actions";
import type { ManagerContext } from "./context";
import { dateLabel, homeBadge, homeLabel } from "./dom";
import { showAddMenu, showSetMenu } from "./menus";

/**
 * Set header hero: icon tile, name, home badge, description, canonical
 * metadata (counts, size, updated), tags, favourite toggle and the primary
 * Add menu, Edit and overflow set actions. The description, counts, size and
 * tags appear here once and are not repeated as inspector stat boxes.
 */

export function renderHero(
  ctx: ManagerContext,
  host: HTMLElement,
  home: ToolChestSource,
  set: ToolSet,
): void {
  host.replaceChildren();
  const readOnly = ctx.isReadOnly(home);
  const hero = el("div", "mgr-hero ws-hero") as HTMLElement;
  hero.dataset.setId = set.id;

  const main = el("div", "mgr-hero-main");
  const avatar = el("div", "mgr-set-avatar") as HTMLElement;
  avatar.style.setProperty("--set-color", set.color ?? "var(--accent)");
  avatar.innerHTML = icon(set.icon, 22);
  avatar.setAttribute("aria-hidden", "true");

  const titles = el("div", "mgr-set-titles");
  const titleLine = el("div", "mgr-set-title-line");
  titleLine.append(el("h3", "", set.name), homeBadge(home));
  const fav = el(
    "button",
    `mgr-star-btn d-iconbtn sm${set.favorite ? " is-fav" : ""}`,
  ) as HTMLButtonElement;
  fav.type = "button";
  fav.dataset.action = "hero-fav";
  fav.setAttribute("aria-pressed", String(set.favorite));
  const favLabel = t(
    set.favorite ? "toolChest.mgr.hero.favouriteRemove" : "toolChest.mgr.hero.favouriteAdd",
  );
  fav.title = favLabel;
  fav.setAttribute("aria-label", favLabel);
  fav.disabled = readOnly;
  fav.innerHTML = icon(set.favorite ? "starFilled" : "star", 15);
  fav.addEventListener("click", () => toggleSetFavouriteAction(ctx, home, set));
  titleLine.append(fav);
  titles.append(titleLine);

  if (set.description) titles.append(el("p", "mgr-set-desc", set.description));
  if (set.copiedFrom) {
    const original = setsForHome(set.copiedFrom.store).find(
      (entry) => entry.id === set.copiedFrom!.setId,
    );
    const copyLine = el("div", "mgr-set-copy-line");
    copyLine.innerHTML = icon("copy", 12);
    copyLine.append(
      el(
        "span",
        "",
        t("toolChest.mgr.hero.copyOf", {
          name: original?.name ?? t("toolChest.mgr.hero.original"),
          home: homeLabel(set.copiedFrom.store),
          revision: set.copiedFrom.revision,
        }),
      ),
    );
    titles.append(copyLine);
  }

  const meta = el("p", "mgr-set-meta-line");
  const favouriteCount = set.tools.filter((tool) => tool.favorite).length;
  const metaParts = [
    t("toolChest.toolCount", { count: set.tools.length }),
    t("toolChest.mgr.groupCount", { count: (set.groups ?? []).length }),
    t("toolChest.mgr.hero.favourites", { count: favouriteCount }),
    formatBytes(toolSetApproxBytes(set)),
    t("toolChest.mgr.hero.metaUpdated", { date: dateLabel(set.updatedAt) }),
  ];
  metaParts.forEach((part, index) => {
    if (index > 0) meta.append(el("span", "mgr-dot-sep", "·"));
    meta.append(el("span", "", part));
  });
  titles.append(meta);

  if (set.tags.length) {
    const tags = el("div", "mgr-set-tags");
    for (const tag of set.tags) tags.append(el("span", "mgr-tag-chip d-tag", tag));
    titles.append(tags);
  }
  if (readOnly && home === "project") {
    titles.append(el("p", "mgr-readonly-note", t("toolChest.viewOnly")));
  }
  main.append(avatar, titles);

  const actions = el("div", "mgr-set-actions");
  const addButton = el("button", "d-btn is-primary is-small mgr-add-btn") as HTMLButtonElement;
  addButton.type = "button";
  addButton.dataset.action = "add-tool";
  addButton.innerHTML = icon("plus", 14);
  addButton.append(el("span", "", t("toolChest.mgr.hero.add")));
  const caret = el("span", "mgr-add-caret") as HTMLElement;
  caret.innerHTML = icon("chevronDown", 12);
  caret.setAttribute("aria-hidden", "true");
  addButton.append(caret);
  addButton.disabled = readOnly;
  addButton.addEventListener("click", () => showAddMenu(addButton, ctx, home, set));

  const editButton = el("button", "d-btn is-small mgr-edit-set-btn") as HTMLButtonElement;
  editButton.type = "button";
  editButton.dataset.action = "edit-set";
  editButton.innerHTML = icon("pen", 14);
  editButton.append(el("span", "", t("toolChest.mgr.hero.edit")));
  editButton.disabled = readOnly;
  editButton.addEventListener("click", () => void editSetAction(ctx, home, set));

  const more = el("button", "d-btn is-small is-icon mgr-set-more-btn") as HTMLButtonElement;
  more.type = "button";
  more.dataset.action = "set-menu";
  more.title = t("toolChest.mgr.hero.moreSet");
  more.setAttribute("aria-label", t("toolChest.mgr.hero.moreSet"));
  more.innerHTML = icon("moreHorizontal", 15);
  more.addEventListener("click", () => showSetMenu(more, ctx, home, set));

  actions.append(addButton, editButton, more);
  hero.append(main, actions);
  host.append(hero);
}
