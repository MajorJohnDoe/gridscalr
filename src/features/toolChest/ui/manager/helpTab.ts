import { t, type MessageKey } from "../../../../i18n";
import { el } from "../../../../ui/dom";
import { icon } from "../../../../ui/icons";
import type { ManagerContext } from "./context";
import { homeIcon, homeLabel } from "./dom";

/**
 * Hjälp tab: the structural explanation (Hem → Set → Undergrupper → Verktyg),
 * two-home/copy rules, subgroup behaviour, types/modes, move/copy/delete
 * semantics, file limits with raw SVG fallback, import/export/package/storage
 * and keyboard/alternative paths. The inspector keeps only contextual `?`
 * tips; structural explanations live here.
 */

function iconSpan(name: string, size = 14): HTMLElement {
  const span = el("span") as HTMLElement;
  span.innerHTML = icon(name, size);
  span.setAttribute("aria-hidden", "true");
  return span;
}

function diagramBox(label: string, iconName?: string, tone?: "project" | "local"): HTMLElement {
  const toneClass =
    tone === "project" ? " is-project project" : tone === "local" ? " is-local local" : "";
  const box = el("div", `mgr-hd-box hd-box${toneClass}`);
  if (iconName) box.append(iconSpan(iconName, 14));
  box.append(el("span", "", label));
  return box;
}

function diagramColumn(kicker: string, boxes: HTMLElement[]): HTMLElement {
  const col = el("div", "mgr-hd-col hd-col");
  col.append(el("span", "mgr-hd-k hd-k", kicker), ...boxes);
  return col;
}

function arrow(): HTMLElement {
  const node = el("div", "mgr-hd-arrow hd-arrow", "→");
  node.setAttribute("aria-hidden", "true");
  return node;
}

function structureDiagram(): HTMLElement {
  const diagram = el("div", "mgr-help-diagram help-diagram");
  diagram.setAttribute("role", "group");
  diagram.setAttribute("aria-label", t("toolChest.mgr.help.diagramAria"));
  diagram.append(
    diagramColumn(t("toolChest.mgr.help.home"), [
      diagramBox(homeLabel("project"), homeIcon("project"), "project"),
      diagramBox(homeLabel("local"), homeIcon("local"), "local"),
    ]),
    arrow(),
    diagramColumn(t("toolChest.mgr.help.mainCategory"), [
      diagramBox(t("toolChest.mgr.help.setExample"), "toolbox"),
    ]),
    arrow(),
    diagramColumn(t("toolChest.mgr.help.innerCategories"), [
      diagramBox(t("toolChest.mgr.example.group1")),
      diagramBox(t("toolChest.mgr.example.group2")),
      diagramBox(t("toolChest.mgr.example.group3")),
    ]),
    arrow(),
    diagramColumn(t("toolChest.mgr.help.tools"), [
      diagramBox(t("toolChest.mgr.help.toolsExample")),
    ]),
  );
  return diagram;
}

function helpCard(
  iconName: string,
  titleKey: MessageKey,
  paragraphs: Array<{ key: MessageKey }>,
  bullets: MessageKey[] = [],
): HTMLElement {
  const card = el("article", "mgr-help-card help-card");
  const heading = el("h4");
  heading.append(iconSpan(iconName, 14), el("span", "", t(titleKey)));
  card.append(heading);
  for (const paragraph of paragraphs) card.append(el("p", "", t(paragraph.key)));
  if (bullets.length) {
    const list = el("ul");
    for (const bullet of bullets) list.append(el("li", "", t(bullet)));
    card.append(list);
  }
  return card;
}

export function renderHelpTab(_ctx: ManagerContext, host: HTMLElement): void {
  host.replaceChildren();
  const panel = el("div", "mgr-secondary mgr-help-tab");
  panel.setAttribute("role", "tabpanel");
  panel.id = "mgr-panel-help";
  panel.setAttribute("aria-labelledby", "mgr-tab-help");
  // This pane scrolls without buttons or links of its own, so the region
  // itself is keyboard-focusable for Page Up/Down and arrow scrolling.
  panel.tabIndex = 0;

  const hero = el("div", "mgr-help-hero help-hero");
  const heroIcon = el("div", "mgr-hh-ic hh-ic") as HTMLElement;
  heroIcon.innerHTML = icon("library", 22);
  heroIcon.setAttribute("aria-hidden", "true");
  const heroText = el("div");
  heroText.append(
    el("h3", "", t("toolChest.mgr.help.title")),
    el("p", "", t("toolChest.mgr.help.intro")),
  );
  hero.append(heroIcon, heroText);
  panel.append(hero, structureDiagram());

  const grid = el("div", "mgr-help-grid help-grid");
  grid.append(
    helpCard("folder", "toolChest.mgr.help.homesTitle", [
      { key: "toolChest.mgr.help.homesBody1" },
      { key: "toolChest.mgr.help.homesBody2" },
    ]),
    helpCard(
      "layers",
      "toolChest.mgr.help.groupsTitle",
      [{ key: "toolChest.mgr.help.groupsBody1" }],
      [
        "toolChest.mgr.help.groupsBullet1",
        "toolChest.mgr.help.groupsBullet2",
        "toolChest.mgr.help.groupsBullet3",
        "toolChest.mgr.help.groupsBullet4",
      ],
    ),
    helpCard(
      "shapes",
      "toolChest.mgr.help.typesTitle",
      [{ key: "toolChest.mgr.help.typesBody" }],
      [
        "toolChest.mgr.help.typesBulletProps",
        "toolChest.mgr.help.typesBulletCopy",
        "toolChest.mgr.help.typesBulletApply",
        "toolChest.mgr.help.typesBulletPlace",
      ],
    ),
    helpCard("move", "toolChest.mgr.help.moveTitle", [
      { key: "toolChest.mgr.help.moveBody1" },
      { key: "toolChest.mgr.help.moveBody2" },
    ]),
    helpCard(
      "image",
      "toolChest.mgr.help.filesTitle",
      [{ key: "toolChest.mgr.help.filesBody" }],
      [
        "toolChest.mgr.help.filesBulletSvg",
        "toolChest.mgr.help.filesBulletImage",
        "toolChest.mgr.help.filesBulletRejected",
        "toolChest.mgr.help.filesBulletDedup",
      ],
    ),
    helpCard("package", "toolChest.mgr.help.exchangeTitle", [
      { key: "toolChest.mgr.help.exchangeBody" },
      { key: "toolChest.mgr.help.exchangeBody2" },
    ]),
  );
  panel.append(grid);

  const shortcuts = el("section", "mgr-panel-card panel-card");
  const head = el("div", "mgr-panel-card-head panel-card-head");
  const title = el("div", "mgr-panel-card-title");
  title.append(
    el("h3", "", t("toolChest.mgr.help.shortcutsTitle")),
    el("p", "", t("toolChest.mgr.help.shortcutsBody")),
  );
  head.append(title);
  const body = el("div", "mgr-panel-card-body panel-card-body");
  const rows = el("div", "mgr-help-shortcuts help-shortcuts");
  const shortcutsList: Array<{ label: MessageKey; value: string; key: boolean }> = [
    { label: "toolChest.mgr.help.shortcutSearch", value: "/", key: true },
    { label: "toolChest.mgr.help.shortcutClose", value: "Esc", key: true },
    { label: "toolChest.mgr.help.shortcutOpen", value: "Enter", key: true },
    { label: "toolChest.mgr.help.shortcutToggle", value: "Space", key: true },
    {
      label: "toolChest.mgr.help.shortcutRange",
      value: t("toolChest.mgr.help.keyShiftClick"),
      key: true,
    },
    {
      label: "toolChest.mgr.help.shortcutShowAll",
      value: t("toolChest.mgr.help.keyClickSet"),
      key: false,
    },
  ];
  for (const shortcut of shortcutsList) {
    const row = el("div", "mgr-help-shortcut-row");
    row.append(
      el("span", "", t(shortcut.label)),
      shortcut.key
        ? el("kbd", "mgr-kbd", shortcut.value)
        : el("span", "mgr-help-shortcut-alt", shortcut.value),
    );
    rows.append(row);
  }
  const note = el("div", "mgr-simple-note");
  const noteIcon = el("span", "mgr-note-ic") as HTMLElement;
  noteIcon.innerHTML = icon("info", 14);
  noteIcon.setAttribute("aria-hidden", "true");
  note.append(noteIcon, el("span", "", t("toolChest.mgr.help.noDragNote")));
  body.append(rows, note);
  shortcuts.append(head, body);
  panel.append(shortcuts);

  host.append(panel);
}
