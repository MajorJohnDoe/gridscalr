import { t } from "../../../../i18n";
import { formatBytes } from "../../../../io/platform";
import type { ToolChestTool, ToolSet } from "../../../../model/types";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import { helpTip } from "../../../helpTip";
import { orderedGroups } from "../../model/groups";
import { toolDimensionsLabel, toolSizeBytes } from "../../model/manager";
import type { ToolChestSource } from "../../model/sourceFilter";
import {
  addTagAction,
  assignToolsGroupAction,
  changeGroupAction,
  deleteToolsAction,
  moveToolsBeforeAction,
  renameToolAction,
  toggleFavouriteAction,
  transferToolsAction,
} from "./actions";
import type { ManagerContext } from "./context";
import {
  dateLabel,
  homeIcon,
  homeLabel,
  modeHint,
  modeLabel,
  otherHome,
  toolTypeIcon,
  toolTypeLabel,
} from "./dom";
import {
  clearLink,
  copyTargetAvailable,
  inspectorHomePill,
  kvRow,
  sectionTitle,
} from "./inspectorShared";
import { showToolMenu } from "./menus";
import { toolPreviewElement } from "../thumbnails";

export function renderToolInspector(
  ctx: ManagerContext,
  host: HTMLElement,
  home: ToolChestSource,
  set: ToolSet,
  tool: ToolChestTool,
): void {
  const readOnly = ctx.isReadOnly(home);
  const canMoveBefore = set.tools.some((entry) => entry.id !== tool.id);

  const head = el("div", "ws-insp-head mgr-insp-head");
  const headMain = el("div", "mgr-insp-head-main");
  headMain.append(sectionTitle(t("toolChest.mgr.insp.selectedTool"), clearLink(ctx)));
  const nameRow = el("div", "mgr-insp-name-row");
  nameRow.append(el("strong", "mgr-insp-name", tool.name));
  const star = el(
    "button",
    `mgr-star-btn d-iconbtn sm${tool.favorite ? " is-fav" : ""}`,
  ) as HTMLButtonElement;
  star.type = "button";
  star.setAttribute("aria-pressed", String(tool.favorite));
  const favAction = t(
    tool.favorite
      ? "toolChest.mgr.toolMenu.favouriteRemove"
      : "toolChest.mgr.toolMenu.favouriteAdd",
  );
  star.title = t("toolChest.mgr.favouriteToggleNamed", { action: favAction, name: tool.name });
  star.setAttribute("aria-label", star.title);
  star.disabled = readOnly;
  star.innerHTML = icon(tool.favorite ? "starFilled" : "star", 15);
  star.addEventListener("click", () => toggleFavouriteAction(ctx, home, set.id, [tool]));
  const more = el("button", "d-iconbtn sm mgr-icon-btn mgr-insp-more") as HTMLButtonElement;
  more.type = "button";
  more.title = t("toolChest.mgr.moreTool", { name: tool.name });
  more.setAttribute("aria-label", more.title);
  more.innerHTML = icon("moreHorizontal", 15);
  more.addEventListener("click", () => showToolMenu(more, ctx, home, set.id, tool));
  nameRow.append(star, more);
  headMain.append(nameRow);
  head.append(headMain);

  const body = el("div", "ws-insp-body mgr-insp-body");
  const preview = el("div", "mgr-insp-preview ws-insp-preview");
  preview.append(toolPreviewElement(tool, home));

  const badges = el("div", "mgr-badge-row");
  const typePill = el("span", "mgr-pill d-pill is-accent") as HTMLElement;
  typePill.innerHTML = icon(toolTypeIcon(tool), 11);
  typePill.append(el("span", "", toolTypeLabel(tool)));
  badges.append(
    typePill,
    el("span", "mgr-pill d-pill", modeLabel(tool.mode)),
    inspectorHomePill(home),
  );

  const savedTitle = sectionTitle(
    t("toolChest.mgr.insp.savedIn"),
    helpTip(t("toolChest.mgr.help.contextHome"), t("toolChest.mgr.help.contextHomeText")),
  );
  const other = otherHome(home);
  const homeCard = el("div", `mgr-home-card d-card is-${home === "project" ? "project" : "local"}`);
  const hcIcon = el("span", "mgr-hc-ic") as HTMLElement;
  hcIcon.innerHTML = icon(homeIcon(home), 16);
  hcIcon.setAttribute("aria-hidden", "true");
  const hcText = el("div", "mgr-hc-text");
  hcText.append(
    el("strong", "", homeLabel(home)),
    el(
      "p",
      "",
      t(home === "project" ? "toolChest.mgr.home.projectNote" : "toolChest.mgr.home.localNote"),
    ),
  );
  const copyLink = el("button", "mgr-link-btn mgr-home-link d-link small") as HTMLButtonElement;
  copyLink.type = "button";
  copyLink.innerHTML = icon("copy", 12);
  copyLink.append(el("span", "", t("toolChest.mgr.insp.copyToHome", { home: homeLabel(other) })));
  copyLink.disabled = !copyTargetAvailable(ctx, home);
  copyLink.addEventListener("click", () => void transferToolsAction(ctx, "copy", [tool]));
  hcText.append(copyLink);
  homeCard.append(hcIcon, hcText);

  const groups = orderedGroups(set.groups);
  const groupControl =
    groups.length > 0
      ? (() => {
          const select = el("select", "mgr-insp-select d-select") as HTMLSelectElement;
          select.setAttribute(
            "aria-label",
            t("toolChest.mgr.groupSelectLabel", { name: tool.name }),
          );
          const none = document.createElement("option");
          none.value = "";
          none.textContent = t("toolChest.mgr.ungroupedShort");
          select.append(none);
          for (const group of groups) {
            const option = document.createElement("option");
            option.value = group.id;
            option.textContent = group.name;
            select.append(option);
          }
          const current = groups.some((group) => group.id === tool.groupId)
            ? (tool.groupId ?? "")
            : "";
          select.value = current;
          select.disabled = readOnly;
          select.addEventListener("change", () => {
            assignToolsGroupAction(ctx, home, set.id, [tool.id], select.value || null);
          });
          return select;
        })()
      : el("span", "mgr-muted", t("toolChest.mgr.insp.noGroups"));

  const detailsTitle = sectionTitle(
    t("toolChest.mgr.insp.details"),
    helpTip(t("toolChest.mgr.help.contextGroup"), t("toolChest.mgr.help.contextGroupText")),
  );
  const kv = el("div", "mgr-kv ws-meta-list");
  for (const row of [
    kvRow(t("toolChest.mgr.insp.type"), toolTypeLabel(tool)),
    kvRow(t("toolChest.mgr.insp.mode"), modeLabel(tool.mode), modeHint(tool.mode)),
    kvRow(t("toolChest.mgr.insp.group"), groupControl),
    kvRow(
      t("toolChest.mgr.insp.size"),
      formatBytes(toolSizeBytes(tool)),
      toolDimensionsLabel(tool) || undefined,
    ),
    kvRow(
      t("toolChest.mgr.insp.changed"),
      dateLabel(tool.updatedAt),
      t("toolChest.mgr.insp.created", { date: dateLabel(tool.createdAt) }),
    ),
  ]) {
    kv.append(row);
  }

  const tagsTitle = sectionTitle(t("toolChest.mgr.insp.tags"));
  const tags = el("div", "mgr-insp-tags");
  if (tool.tags.length) {
    for (const tag of tool.tags) tags.append(el("span", "mgr-tag-chip d-tag", `#${tag}`));
  } else tags.append(el("span", "mgr-muted", t("toolChest.mgr.insp.noTags")));
  const addTag = el("button", "mgr-tag-chip mgr-tag-add d-tag") as HTMLButtonElement;
  addTag.type = "button";
  addTag.dataset.toolAction = "add-tag";
  addTag.textContent = t("toolChest.mgr.insp.addTag");
  addTag.disabled = readOnly;
  addTag.addEventListener("click", () => {
    void addTagAction(ctx, home, set.id, tool);
  });
  tags.append(addTag);
  body.append(preview, badges, savedTitle, homeCard, detailsTitle, kv, tagsTitle, tags);

  const actions = el("div", "mgr-insp-actions");
  const mk = (
    label: string,
    iconName: string,
    run: () => void,
    disabled = false,
  ): HTMLButtonElement => {
    const button = el("button", "d-btn is-small is-outline mgr-insp-action") as HTMLButtonElement;
    button.type = "button";
    button.innerHTML = icon(iconName, 14);
    button.append(el("span", "", label));
    button.disabled = disabled;
    button.addEventListener("click", run);
    return button;
  };
  actions.append(
    mk(
      t("toolChest.mgr.toolMenu.move"),
      "move",
      () => void transferToolsAction(ctx, "move", [tool]),
      readOnly,
    ),
    mk(
      t("toolChest.mgr.toolMenu.moveBefore"),
      "list",
      () => void moveToolsBeforeAction(ctx, home, set.id, [tool]),
      readOnly || !canMoveBefore,
    ),
    mk(
      t("toolChest.mgr.toolMenu.copy"),
      "copy",
      () => void transferToolsAction(ctx, "copy", [tool]),
      !copyTargetAvailable(ctx, home),
    ),
    mk(
      t("toolChest.mgr.toolMenu.rename"),
      "pen",
      () => void renameToolAction(ctx, home, set.id, tool),
      readOnly,
    ),
    mk(
      t("toolChest.mgr.toolMenu.group"),
      "layers",
      () => void changeGroupAction(ctx, home, set.id, [tool]),
      readOnly,
    ),
  );
  const danger = el("div", "mgr-insp-danger");
  const del = el("button", "d-btn is-small is-danger mgr-insp-delete") as HTMLButtonElement;
  del.type = "button";
  del.innerHTML = icon("trash", 14);
  del.append(el("span", "", t("toolChest.mgr.insp.deleteTool")));
  del.disabled = readOnly;
  del.addEventListener("click", () => void deleteToolsAction(ctx, home, set.id, [tool]));
  danger.append(del);

  const footer = el("div", "ws-insp-actions");
  footer.append(actions, danger);
  host.append(head, body, footer);
}
