import { t } from "../../../../i18n";
import { formatBytes, isTauri } from "../../../../io/platform";
import type { ToolSet } from "../../../../model/types";
import { store } from "../../../../state/store";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import { toolSetApproxBytes, toolSetForExport } from "../../io/toolsFile";
import { toolChestCreateProjectPackage } from "../../uiHost";
import type { ManagerContext } from "./context";
import { homeBadge } from "./dom";

/**
 * Project package tab: project sets are always included; local sets are
 * opt-in and off by default (chosen in the package dialog). Shows each set's
 * tool/subgroup counts and approximate size without adding any package
 * selection state to the manager. The real package action reuses the existing
 * package flow/host seam when the shell binds it.
 */

function intro(iconName: string, text: string): HTMLElement {
  const row = el("div", "mgr-secondary-intro");
  const ic = el("span", "mgr-intro-ic") as HTMLElement;
  ic.innerHTML = icon(iconName, 14);
  ic.setAttribute("aria-hidden", "true");
  row.append(ic, el("span", "", text));
  return row;
}

function setTile(set: ToolSet): HTMLElement {
  const tile = el("span", "mgr-set-icon") as HTMLElement;
  tile.style.setProperty("--set-color", set.color ?? "var(--accent)");
  tile.innerHTML = icon(set.icon, 16);
  tile.setAttribute("aria-hidden", "true");
  return tile;
}

function setMeta(set: ToolSet): string {
  return `${t("toolChest.toolCount", { count: set.tools.length })} · ${t(
    "toolChest.mgr.groupCount",
    { count: (set.groups ?? []).length },
  )}`;
}

function setSize(set: ToolSet): string {
  return formatBytes(toolSetApproxBytes(toolSetForExport(set).set));
}

function packageRow(set: ToolSet, local: boolean): HTMLElement {
  const row = el("div", `mgr-pkg-row${local ? " is-optional" : " is-locked"}`);
  const mark = el("span", local ? "mgr-pkg-optin-mark" : "mgr-pkg-check is-locked");
  mark.innerHTML = icon(local ? "info" : "check", 12);
  mark.setAttribute("aria-hidden", "true");
  const info = el("div", "mgr-pkg-info");
  info.append(el("strong", "", set.name), el("span", "mgr-muted", setMeta(set)));
  row.append(mark, setTile(set), info, el("span", "mgr-pkg-size", setSize(set)));
  return row;
}

function card(
  title: string,
  hint: string,
  badge: HTMLElement,
): {
  card: HTMLElement;
  body: HTMLElement;
} {
  const root = el("section", "mgr-panel-card");
  const head = el("div", "mgr-panel-card-head");
  const text = el("div", "mgr-panel-card-title");
  text.append(el("h3", "", title), el("p", "", hint));
  head.append(text);
  if (badge) head.append(badge);
  const body = el("div", "mgr-panel-card-body");
  root.append(head, body);
  return { card: root, body };
}

type PackageGuidance = "menu" | "desktop" | "project" | "desktop-project";

function packageAction(): HTMLElement | null {
  const createPackage = toolChestCreateProjectPackage();
  if (!createPackage || !store.project || !isTauri) return null;
  const row = el("div", "mgr-package-actions");
  const button = el("button", "btn btn-primary mgr-package-create") as HTMLButtonElement;
  button.type = "button";
  button.dataset.action = "create-project-package";
  button.innerHTML = icon("package", 14);
  button.append(el("span", "", t("toolChest.mgr.package.createAction")));
  button.addEventListener("click", () => createPackage());
  row.append(button);
  return row;
}

function packageGuidanceReason(): PackageGuidance {
  const desktop = isTauri;
  const hasProject = Boolean(store.project);
  if (!desktop && !hasProject) return "desktop-project";
  if (!desktop) return "desktop";
  if (!hasProject) return "project";
  return "menu";
}

function menuGuidance(reason: PackageGuidance): HTMLElement {
  const text =
    reason === "desktop-project"
      ? t("toolChest.mgr.package.requiresProjectDesktop")
      : reason === "desktop"
        ? t("package.desktopOnly")
        : reason === "project"
          ? t("toolChest.mgr.package.requiresProject")
          : t("toolChest.mgr.package.menuGuidance", {
              menu: t("menu.file"),
              group: t("menu.file.shareGroup"),
              action: t("menu.file.package"),
            });
  return el("p", "mgr-field-help mgr-package-guidance", text);
}

export function renderPackageTab(ctx: ManagerContext, host: HTMLElement): void {
  host.replaceChildren();
  const panel = el("div", "mgr-secondary");
  panel.setAttribute("role", "tabpanel");
  panel.id = "mgr-panel-package";
  panel.setAttribute("aria-labelledby", "mgr-tab-package");
  const action = packageAction();
  const head = el("div", "mgr-package-head");
  head.append(intro("package", t("toolChest.mgr.package.intro")));
  if (action) head.append(action);
  panel.append(head);
  if (!action) panel.append(menuGuidance(packageGuidanceReason()));

  const grid = el("div", "mgr-secondary-grid");
  const projectSets = ctx.setsFor("project");
  const localSets = ctx.setsFor("local");

  const projectCard = card(
    t("toolChest.mgr.package.alwaysHeading"),
    t("toolChest.mgr.package.alwaysHint"),
    homeBadge("project"),
  );
  if (!projectSets.length) {
    projectCard.body.append(el("p", "mgr-muted", t("toolChest.mgr.package.projectEmpty")));
  } else {
    const rows = el("div", "mgr-pkg-rows");
    for (const set of projectSets) rows.append(packageRow(set, false));
    projectCard.body.append(rows);
  }

  const localCard = card(
    t("toolChest.mgr.package.localHeading"),
    t("toolChest.mgr.package.localHint"),
    homeBadge("local"),
  );
  if (!localSets.length) {
    localCard.body.append(el("p", "mgr-muted", t("toolChest.mgr.package.localEmpty")));
  } else {
    const rows = el("div", "mgr-pkg-rows");
    for (const set of localSets) rows.append(packageRow(set, true));
    localCard.body.append(rows);
  }
  const summary = el("div", "mgr-summary-line");
  summary.append(
    el("span", "", t("toolChest.mgr.package.optInNote")),
    el("span", "mgr-muted", t("toolChest.mgr.package.unchanged")),
  );
  localCard.body.append(summary);

  grid.append(projectCard.card, localCard.card);
  panel.append(grid);
  host.append(panel);
}
