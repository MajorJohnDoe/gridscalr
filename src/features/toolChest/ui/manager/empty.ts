import { t } from "../../../../i18n";
import type { ToolSet } from "../../../../model/types";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import type { ToolChestSource } from "../../model/sourceFilter";
import { createGroupAction, importSetAction } from "./actions";
import type { ManagerContext } from "./context";
import { homeBadge } from "./dom";
import { chooseToolFiles } from "./fileIntake";
import { openSaveToolDialog } from "../saveDialog";

/**
 * Empty-set teaching state and no-results state. The empty set shows a drop
 * zone, primary/secondary file and selection actions, a limits note and empty
 * subgroup chips. Empty groups accept dropped files wherever they appear.
 */

function pickFiles(
  ctx: ManagerContext,
  home: ToolChestSource,
  set: ToolSet,
  kind: "svg" | "image" | "any",
  explicitGroupId?: string,
): void {
  const filter = ctx.state.groupFilter;
  const groupId =
    explicitGroupId ??
    (filter &&
    filter !== "all" &&
    filter !== "__ungrouped" &&
    (set.groups ?? []).some((group) => group.id === filter)
      ? filter
      : undefined);
  void chooseToolFiles(home, set.id, kind, groupId).then((changed) => {
    if (changed) ctx.refresh();
  });
}

export function renderEmptySet(
  ctx: ManagerContext,
  host: HTMLElement,
  home: ToolChestSource,
  set: ToolSet,
): void {
  host.replaceChildren();
  const root = el("div", "mgr-empty-state");
  const readOnly = ctx.isReadOnly(home);
  const zone = el("div", "mgr-empty-dropzone d-empty") as HTMLElement;
  zone.dataset.dropHome = home;
  zone.dataset.dropSetId = set.id;
  zone.dataset.dropGroupId = "";
  const edIcon = el("div", "mgr-ed-icon d-empty-icon") as HTMLElement;
  edIcon.innerHTML = icon("upload", 22);
  edIcon.setAttribute("aria-hidden", "true");
  const title = el("h3", "", t("toolChest.mgr.emptyTitle"));
  const intro = el("p", "mgr-empty-intro");
  intro.append(el("span", "", t("toolChest.mgr.emptyIntro", { name: set.name })), homeBadge(home));
  const actions = el("div", "mgr-empty-actions");
  const pickAny = el("button", "d-btn is-primary") as HTMLButtonElement;
  pickAny.type = "button";
  pickAny.dataset.pick = "any";
  pickAny.innerHTML = icon("upload", 14);
  pickAny.append(el("span", "", t("toolChest.mgr.pickFiles")));
  pickAny.addEventListener("click", (event) => {
    event.stopPropagation();
    if (!readOnly) pickFiles(ctx, home, set, "any");
  });
  const pickSvg = el("button", "d-btn") as HTMLButtonElement;
  pickSvg.type = "button";
  pickSvg.dataset.pick = "svg";
  pickSvg.textContent = t("toolChest.mgr.pickSvg");
  pickSvg.addEventListener("click", (event) => {
    event.stopPropagation();
    if (!readOnly) pickFiles(ctx, home, set, "svg");
  });
  const pickImage = el("button", "d-btn") as HTMLButtonElement;
  pickImage.type = "button";
  pickImage.dataset.pick = "image";
  pickImage.textContent = t("toolChest.mgr.pickImage");
  pickImage.addEventListener("click", (event) => {
    event.stopPropagation();
    if (!readOnly) pickFiles(ctx, home, set, "image");
  });
  pickAny.disabled = readOnly;
  pickSvg.disabled = readOnly;
  pickImage.disabled = readOnly;
  actions.append(pickAny, pickSvg, pickImage);
  const limit = el("p", "mgr-limit-note d-hint", t("toolChest.mgr.emptyLimits"));
  zone.append(edIcon, title, intro, actions, limit);
  const openPicker = () => {
    if (!readOnly) pickFiles(ctx, home, set, "any");
  };
  zone.addEventListener("click", (event) => {
    if ((event.target as Element | null)?.closest("button")) return;
    openPicker();
  });
  root.append(zone);

  const links = el("div", "mgr-empty-links");
  const saveSelection = el("button", "d-btn is-ghost is-small") as HTMLButtonElement;
  saveSelection.type = "button";
  saveSelection.dataset.action = "empty-save-selection";
  saveSelection.innerHTML = icon("copy", 14);
  saveSelection.append(el("span", "", t("toolChest.mgr.emptySaveSelection")));
  saveSelection.disabled = readOnly;
  saveSelection.addEventListener("click", () => {
    void openSaveToolDialog().then((changed) => {
      if (changed) ctx.refresh();
    });
  });
  const addGroup = el("button", "d-btn is-ghost is-small") as HTMLButtonElement;
  addGroup.type = "button";
  addGroup.dataset.action = "empty-add-group";
  addGroup.innerHTML = icon("plus", 14);
  addGroup.append(el("span", "", t("toolChest.mgr.emptyGroupAction")));
  addGroup.disabled = readOnly;
  addGroup.addEventListener("click", () => void createGroupAction(ctx, home, set.id));
  const importButton = el("button", "d-btn is-ghost is-small") as HTMLButtonElement;
  importButton.type = "button";
  importButton.dataset.action = "empty-import";
  importButton.innerHTML = icon("download", 14);
  importButton.append(el("span", "", t("toolChest.mgr.emptyImport")));
  importButton.addEventListener("click", () => void importSetAction(ctx));
  links.append(saveSelection, addGroup, importButton);
  root.append(links);

  if ((set.groups ?? []).length) {
    const groups = el("div", "mgr-empty-groups");
    groups.setAttribute("role", "group");
    for (const group of set.groups ?? []) {
      const chip = el("button", "mgr-empty-group-chip") as HTMLButtonElement;
      chip.type = "button";
      chip.disabled = readOnly;
      chip.dataset.dropHome = home;
      chip.dataset.dropSetId = set.id;
      chip.dataset.dropGroupId = group.id;
      chip.append(
        el("span", "mgr-empty-group-name", group.name),
        el("span", "mgr-muted", t("toolChest.mgr.emptyGroupChipHint")),
      );
      chip.title = t("toolChest.mgr.emptyGroupChipHint");
      chip.addEventListener("click", (event) => {
        event.stopPropagation();
        if (!readOnly) pickFiles(ctx, home, set, "any", group.id);
      });
      groups.append(chip);
    }
    root.append(groups);
  }
  host.append(root);
}

export function renderNoResults(ctx: ManagerContext, host: HTMLElement, set: ToolSet): void {
  const root = el("div", "mgr-no-results d-empty");
  const glyph = el("div", "mgr-nr-icon d-empty-icon") as HTMLElement;
  glyph.innerHTML = icon("search", 22);
  glyph.setAttribute("aria-hidden", "true");
  const clear = el("button", "d-btn is-small") as HTMLButtonElement;
  clear.type = "button";
  clear.dataset.action = "clear-filters";
  clear.textContent = t("toolChest.mgr.clearFilters");
  clear.addEventListener("click", () => ctx.clearToolFilters());
  root.append(
    glyph,
    el("strong", "", t("toolChest.mgr.noResultsTitle")),
    el(
      "p",
      "",
      `${t("toolChest.mgr.noResultsHint")} ${t("toolChest.toolCount", { count: set.tools.length })}`,
    ),
    clear,
  );
  host.append(root);
}
