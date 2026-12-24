import { t } from "../../../../i18n";
import type { ToolSet } from "../../../../model/types";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import { helpTip } from "../../../helpTip";
import type { ToolChestSource } from "../../model/sourceFilter";
import { setsForHome } from "../../state";
import {
  copySetAction,
  createGroupAction,
  deleteSetAction,
  editSetAction,
  exportSetAction,
  updateCopyAction,
} from "./actions";
import type { ManagerContext } from "./context";
import { homeIcon, homeLabel, otherHome } from "./dom";
import { sectionTitle } from "./inspectorShared";

export function renderSetInspector(
  ctx: ManagerContext,
  host: HTMLElement,
  home: ToolChestSource,
  set: ToolSet,
): void {
  const readOnly = ctx.isReadOnly(home);
  const other = otherHome(home);

  const head = el("div", "ws-insp-head mgr-insp-head");
  const headMain = el("div", "mgr-insp-head-main");
  headMain.append(
    sectionTitle(
      t("toolChest.mgr.insp.setOverview"),
      helpTip(t("toolChest.mgr.help.contextHome"), t("toolChest.mgr.help.contextHomeText")),
    ),
  );
  head.append(headMain);

  const body = el("div", "ws-insp-body mgr-insp-body");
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
  copyLink.append(el("span", "", t("toolChest.mgr.insp.copySetTo", { home: homeLabel(other) })));
  copyLink.disabled = other === "project" && ctx.isReadOnly("project");
  copyLink.addEventListener("click", () => void copySetAction(ctx, home, set));
  hcText.append(copyLink);
  homeCard.append(hcIcon, hcText);
  body.append(homeCard);

  if (set.copiedFrom) {
    const original = setsForHome(set.copiedFrom.store).find(
      (entry) => entry.id === set.copiedFrom!.setId,
    );
    const origin = el("div", "mgr-insp-tip d-notice is-warn");
    const title = el(
      "strong",
      "",
      t("toolChest.mgr.insp.copyOfTitle", {
        name: original?.name ?? t("toolChest.mgr.insp.otherSet"),
      }),
    );
    const copyBody = el(
      "p",
      "",
      t("toolChest.mgr.insp.copyOfBody", {
        home: homeLabel(set.copiedFrom.store),
        revision: set.copiedFrom.revision,
      }),
    );
    origin.append(title, copyBody);
    if (original) {
      const update = el("button", "d-btn is-small") as HTMLButtonElement;
      update.type = "button";
      update.dataset.setAction = "update-copy";
      update.innerHTML = icon("refresh", 14);
      update.append(el("span", "", t("toolChest.mgr.setMenu.updateCopy")));
      update.disabled = readOnly;
      update.addEventListener("click", () => void updateCopyAction(ctx, home, set));
      origin.append(update);
    }
    body.append(sectionTitle(t("toolChest.mgr.insp.origin")), origin);
  }

  const hint = el("div", "mgr-insp-hint");
  const hintIcon = el("span", "mgr-insp-hint-ic") as HTMLElement;
  hintIcon.innerHTML = icon("eye", 16);
  hintIcon.setAttribute("aria-hidden", "true");
  hint.append(hintIcon, el("span", "", t("toolChest.mgr.insp.hint")));
  body.append(hint);

  const quick = el("div", "mgr-insp-actions");
  const mk = (
    label: string,
    iconName: string,
    run: () => void,
    disabled = false,
    danger = false,
  ): HTMLButtonElement => {
    const button = el(
      "button",
      `d-btn is-small ${danger ? "is-danger" : "is-outline"} mgr-insp-action`,
    ) as HTMLButtonElement;
    button.type = "button";
    button.innerHTML = icon(iconName, 14);
    button.append(el("span", "", label));
    button.disabled = disabled;
    button.addEventListener("click", run);
    return button;
  };
  quick.append(
    mk(t("toolChest.mgr.insp.editSet"), "pen", () => void editSetAction(ctx, home, set), readOnly),
    mk(
      t("toolChest.mgr.insp.newGroup"),
      "plus",
      () => void createGroupAction(ctx, home, set.id),
      readOnly,
    ),
  );
  const extras = el("div", "mgr-insp-actions mgr-insp-extras");
  extras.append(
    mk(t("toolChest.mgr.insp.exportSet"), "download", () => void exportSetAction(home, set.id)),
    mk(
      t("toolChest.mgr.insp.deleteSet"),
      "trash",
      () => void deleteSetAction(ctx, home, set),
      readOnly,
      true,
    ),
  );
  const footer = el("div", "ws-insp-actions");
  footer.append(sectionTitle(t("toolChest.mgr.insp.quickActions")), quick, extras);
  host.append(head, body, footer);
}
