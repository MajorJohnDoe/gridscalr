import { t } from "../../../../i18n";
import { formatBytes } from "../../../../io/platform";
import type { ToolChestTool, ToolSet } from "../../../../model/types";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import { leadTool, toolSizeBytes } from "../../model/manager";
import type { ToolChestSource } from "../../model/sourceFilter";
import {
  changeGroupAction,
  deleteToolsAction,
  exportPreviewAction,
  moveToolsBeforeAction,
  toggleFavouriteAction,
  transferToolsAction,
} from "./actions";
import type { ManagerContext } from "./context";
import { toolTypeIcon, toolTypeLabel, typeLabel } from "./dom";
import {
  clearLink,
  copyTargetAvailable,
  inspectorHomePill,
  kvRow,
  sectionTitle,
} from "./inspectorShared";

export function renderMultiInspector(
  ctx: ManagerContext,
  host: HTMLElement,
  home: ToolChestSource,
  set: ToolSet,
  tools: readonly ToolChestTool[],
): void {
  const readOnly = ctx.isReadOnly(home);
  const canMoveBefore = set.tools.some((entry) => !tools.some((tool) => tool.id === entry.id));
  const lead = leadTool(set, ctx.state) ?? tools[0];
  const totalBytes = tools.reduce((sum, tool) => sum + toolSizeBytes(tool), 0);
  const typeSet = new Set(tools.map((tool) => tool.type));
  const typeText =
    typeSet.size === 1 ? typeLabel([...typeSet][0]) : t("toolChest.mgr.insp.mixedTypes");
  const groupNames = new Set(
    tools.map((tool) => {
      if (!tool.groupId) return t("toolChest.mgr.ungrouped");
      return (
        (set.groups ?? []).find((group) => group.id === tool.groupId)?.name ??
        t("toolChest.mgr.ungrouped")
      );
    }),
  );
  const groupText =
    groupNames.size === 1
      ? [...groupNames][0]
      : t("toolChest.mgr.insp.groupSummary", { count: groupNames.size });
  const allFavourite = tools.every((tool) => tool.favorite);

  const head = el("div", "ws-insp-head mgr-insp-head");
  const headMain = el("div", "mgr-insp-head-main");
  headMain.append(sectionTitle(t("toolChest.mgr.insp.selection"), clearLink(ctx)));
  const multiHead = el("div", "mgr-insp-multi-head");
  const headText = el("div", "mgr-insp-multi-head-text");
  headText.append(
    el("strong", "", t("toolChest.mgr.insp.selectedCount", { count: tools.length })),
    inspectorHomePill(home),
  );
  multiHead.append(
    el("span", "mgr-insp-multi-count d-pill is-accent", String(tools.length)),
    headText,
  );
  headMain.append(multiHead);
  head.append(headMain);

  const body = el("div", "ws-insp-body mgr-insp-body");
  const list = el("div", "mgr-insp-multi-list d-list");
  const shown = tools.slice(0, 8);
  for (const tool of shown) {
    const row = el(
      "div",
      `d-list-row mgr-insp-multi-item${tool.id === lead?.id ? " is-lead" : ""}`,
    );
    const dot = el("span", "mgr-insp-multi-dot") as HTMLElement;
    dot.style.setProperty("--set-color", set.color ?? "var(--accent)");
    dot.innerHTML = icon(toolTypeIcon(tool), 12);
    row.append(
      dot,
      el("span", "mgr-insp-multi-name", tool.name),
      el("span", "mgr-muted", toolTypeLabel(tool)),
    );
    if (tool.id === lead?.id) {
      row.append(el("span", "mgr-lead-badge d-pill is-accent", t("toolChest.mgr.insp.lead")));
    }
    list.append(row);
  }
  if (tools.length > shown.length) {
    list.append(
      el(
        "div",
        "d-list-row mgr-insp-multi-item is-more",
        t("toolChest.mgr.insp.andMore", { count: tools.length - shown.length }),
      ),
    );
  }
  body.append(list);

  body.append(sectionTitle(t("toolChest.mgr.insp.shared")));
  const kv = el("div", "mgr-kv ws-meta-list");
  for (const row of [
    kvRow(t("toolChest.mgr.insp.type"), typeText),
    kvRow(t("toolChest.mgr.insp.group"), groupText),
    kvRow(t("toolChest.mgr.insp.size"), formatBytes(totalBytes)),
  ]) {
    kv.append(row);
  }
  body.append(kv);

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
      () => void transferToolsAction(ctx, "move", [...tools]),
      readOnly,
    ),
    mk(
      t("toolChest.mgr.toolMenu.moveBefore"),
      "list",
      () => void moveToolsBeforeAction(ctx, home, set.id, [...tools]),
      readOnly || !canMoveBefore,
    ),
    mk(
      t("toolChest.mgr.toolMenu.copy"),
      "copy",
      () => void transferToolsAction(ctx, "copy", [...tools]),
      !copyTargetAvailable(ctx, home),
    ),
    mk(
      t("toolChest.mgr.toolMenu.group"),
      "layers",
      () => void changeGroupAction(ctx, home, set.id, [...tools]),
      readOnly,
    ),
    mk(
      allFavourite
        ? t("toolChest.mgr.insp.unmarkFavourite")
        : t("toolChest.mgr.insp.markFavourite"),
      allFavourite ? "starFilled" : "star",
      () => toggleFavouriteAction(ctx, home, set.id, [...tools]),
      readOnly,
    ),
    mk(
      t("toolChest.mgr.toolMenu.exportPreview"),
      "download",
      () => void exportPreviewAction(ctx, home, set.id, [...tools]),
    ),
  );
  const danger = el("div", "mgr-insp-danger");
  const del = el("button", "d-btn is-small is-danger mgr-insp-delete") as HTMLButtonElement;
  del.type = "button";
  del.innerHTML = icon("trash", 14);
  del.append(el("span", "", t("toolChest.mgr.insp.deleteMany", { count: tools.length })));
  del.disabled = readOnly;
  del.addEventListener("click", () => void deleteToolsAction(ctx, home, set.id, [...tools]));
  danger.append(del);

  const footer = el("div", "ws-insp-actions");
  footer.append(sectionTitle(t("toolChest.mgr.insp.bulkActions")), actions, danger);
  host.append(head, body, footer);
}
