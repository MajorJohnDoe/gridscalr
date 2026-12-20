import { t } from "../../../../i18n";
import { formatBytes } from "../../../../io/platform";
import type { ToolSet } from "../../../../model/types";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import { toolSetApproxBytes, toolSetForExport } from "../../io/toolsFile";
import type { ToolChestSource } from "../../model/sourceFilter";
import type { ManagerContext } from "./context";
import { homeBadge } from "./dom";

/**
 * Project package tab: project sets are always included; local sets are
 * opt-in and off by default (chosen in the package dialog). Shows each set's
 * tool/subgroup counts and approximate size without adding any package
 * selection state to the manager.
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

function packageRow(home: ToolChestSource, set: ToolSet, local: boolean): HTMLElement {
  const row = el("div", `mgr-pkg-row${local ? "" : " is-locked"}`);
  const check = local
    ? (el("button", "mgr-pkg-check") as HTMLButtonElement)
    : (el("span", "mgr-pkg-check is-locked") as HTMLElement);
  if (check instanceof HTMLButtonElement) {
    check.type = "button";
    check.setAttribute("role", "checkbox");
    check.setAttribute("aria-checked", "false");
    check.setAttribute("aria-disabled", "true");
    check.title = t("toolChest.mgr.package.optInNote");
    check.setAttribute("aria-label", t("toolChest.mgr.package.includeLabel", { name: set.name }));
  } else {
    check.innerHTML = icon("check", 12);
    check.setAttribute("aria-hidden", "true");
  }
  const info = el("div", "mgr-pkg-info");
  info.append(
    el("strong", "", set.name),
    el(
      "span",
      "mgr-muted",
      local
        ? t("toolChest.mgr.package.localMeta", {
            tools: t("toolChest.toolCount", { count: set.tools.length }),
            size: setSize(set),
          })
        : setMeta(set),
    ),
  );
  row.append(check, setTile(set), info, el("span", "mgr-pkg-size", setSize(set)));
  void home;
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

export function renderPackageTab(ctx: ManagerContext, host: HTMLElement): void {
  host.replaceChildren();
  const panel = el("div", "mgr-secondary");
  panel.setAttribute("role", "tabpanel");
  panel.id = "mgr-panel-package";
  panel.setAttribute("aria-labelledby", "mgr-tab-package");
  panel.append(intro("package", t("toolChest.mgr.package.intro")));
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
    for (const set of projectSets) rows.append(packageRow("project", set, false));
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
    for (const set of localSets) rows.append(packageRow("local", set, true));
    localCard.body.append(rows);
  }
  const summary = el("div", "mgr-summary-line");
  summary.append(
    el("span", "", t("toolChest.mgr.package.optInNote")),
    el("span", "mgr-muted", t("toolChest.mgr.package.unchanged")),
  );
  localCard.body.append(summary);

  const note = el("div", "mgr-simple-note");
  const ic = el("span", "mgr-note-ic") as HTMLElement;
  ic.innerHTML = icon("info", 14);
  ic.setAttribute("aria-hidden", "true");
  note.append(ic, el("span", "", t("toolChest.manager.packageNote")));
  projectCard.body.append(note);

  grid.append(projectCard.card, localCard.card);
  panel.append(grid);
  host.append(panel);
}
