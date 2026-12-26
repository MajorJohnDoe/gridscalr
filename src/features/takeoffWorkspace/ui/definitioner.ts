import { t, type MessageKey } from "../../../i18n";
import { store } from "../../../state/store";
import { clear, el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { disableEditingControls } from "../../viewOnly";
import { cardsSection, objectsSection } from "../../takeoffSettings";
import {
  TAKEOFF_DEFINITIONS_SECTIONS,
  type TakeoffDefinitionsSection,
  type TakeoffWorkspaceTarget,
} from "../model/navigation";
import { takeoffWorkspaceDefinitionsCounts } from "../model/summary";
import {
  createTakeoffFieldsFilter,
  type TakeoffFieldsFilter,
  type TakeoffObjectsFilter,
} from "../model/sessionFields";
import { fieldsWorkspaceSection } from "./definitionerFields";
/**
 * Definitioner view of the takeoff workspace: a section rail with Objekt,
 * Fält and Nyckeltal (no Schema tab) and the matching center builders.
 * Editors and commands stay in those builders; this module only mounts them,
 * applies view-only and keeps session filters in sync.
 */
const SECTION_ICONS: Record<TakeoffDefinitionsSection, string> = {
  objects: "layers",
  fields: "text",
  cards: "cards",
};

const SECTION_TITLE_KEYS: Record<TakeoffDefinitionsSection, MessageKey> = {
  objects: "takeoffSettings.tab.objects",
  fields: "takeoffSettings.tab.fields",
  cards: "takeoffSettings.tab.cards",
};

const SECTION_SUB_KEYS: Record<TakeoffDefinitionsSection, MessageKey> = {
  objects: "takeoffWorkspace.definitions.objectsSub",
  fields: "takeoffWorkspace.definitions.fieldsSub",
  cards: "takeoffWorkspace.definitions.cardsSub",
};

export interface DefinitionerViewOptions {
  reasonId: string;
  onSelectSection: (section: TakeoffDefinitionsSection) => void;
  onReturn: () => void;
  onObjectsFilterChange?: (filter: TakeoffObjectsFilter) => void;
  onFieldsFilterChange?: (filter: TakeoffFieldsFilter) => void;
}
export interface DefinitionerRenderOptions {
  target?: TakeoffWorkspaceTarget | null;
  readOnly: boolean;
  objectsFilter?: TakeoffObjectsFilter;
  fieldsFilter?: TakeoffFieldsFilter;
}
export interface DefinitionerView {
  rail: HTMLElement;
  center: HTMLElement;
  setSection: (section: TakeoffDefinitionsSection, options: DefinitionerRenderOptions) => void;
  updateMeta: () => void;
  currentSectionElement: () => HTMLElement | null;
  dispose: () => void;
}
export function createDefinitionerView(options: DefinitionerViewOptions): DefinitionerView {
  const rail = el("aside", "tws-rail tws-defs-rail");
  rail.setAttribute("aria-label", t("takeoffWorkspace.tab.definitions"));
  rail.dataset.twsMount = "definitions-rail";
  const pad = el("div", "rail-pad");
  const titleRow = el("div", "rail-title-row");
  titleRow.append(
    el("h2", "", t("takeoffWorkspace.tab.definitions")),
    el("span", "d-pill", t("takeoffWorkspace.definitions.parts")),
  );
  pad.append(titleRow, el("p", "rail-note", t("takeoffWorkspace.definitions.railNote")));

  const nav = el("nav", "defs-nav");
  nav.setAttribute("aria-label", t("takeoffWorkspace.definitions.sectionsAria"));
  const buttons = new Map<TakeoffDefinitionsSection, HTMLButtonElement>();
  const metas = new Map<TakeoffDefinitionsSection, HTMLElement>();
  for (const section of TAKEOFF_DEFINITIONS_SECTIONS) {
    const button = el("button", "defs-nav-item") as HTMLButtonElement;
    button.type = "button";
    button.dataset.defsSection = section;
    button.setAttribute("aria-pressed", "false");
    const mark = el("span", "defs-nav-icon");
    mark.innerHTML = icon(SECTION_ICONS[section], 14);
    const main = el("span", "defs-nav-main");
    const meta = el("span", "defs-nav-meta");
    metas.set(section, meta);
    main.append(
      el("span", "defs-nav-title", t(SECTION_TITLE_KEYS[section])),
      el("span", "defs-nav-sub", t(SECTION_SUB_KEYS[section])),
      meta,
    );
    button.append(mark, main);
    button.addEventListener("click", () => options.onSelectSection(section));
    nav.append(button);
    buttons.set(section, button);
  }
  pad.append(
    nav,
    el("div", "rail-spacer"),
    el("p", "rail-note", t("takeoffWorkspace.definitions.schemaNote")),
    el("p", "rail-note", t("takeoffWorkspace.definitions.sharedNote")),
  );
  rail.append(pad);

  const center = el("div", "tws-center tws-defs-center");
  center.dataset.twsMount = "definitions-center";
  let current: HTMLElement | null = null;

  const updateMeta = (): void => {
    const project = store.project;
    if (!project) return;
    const counts = takeoffWorkspaceDefinitionsCounts(project);
    const objects = metas.get("objects");
    if (objects) {
      objects.textContent = t("takeoffWorkspace.definitions.objectsMeta", {
        objects: counts.objects.total,
        measured: counts.objects.measured,
        counted: counts.objects.counted,
      });
    }
    const fields = metas.get("fields");
    if (fields) {
      fields.textContent = t("takeoffWorkspace.definitions.fieldsMeta", {
        fields: counts.fields.total,
        sets: counts.fields.sets,
      });
    }
    const cards = metas.get("cards");
    if (cards) {
      cards.textContent = t("takeoffWorkspace.definitions.cardsMeta", {
        builtIn: counts.cards.builtIn,
        custom: counts.cards.custom,
      });
    }
  };

  const mountSection = (
    section: TakeoffDefinitionsSection,
    render: DefinitionerRenderOptions,
  ): HTMLElement | null => {
    clear(center);
    const target = render.target ?? null;
    const rowOnly = target?.focusControl === "row";
    const builderFocus =
      target?.focusId && !target.focusControl && !render.readOnly
        ? target.focusId
        : rowOnly && !render.readOnly
          ? target?.focusId
          : undefined;
    let sectionRoot: HTMLElement;
    if (section === "objects") {
      sectionRoot = objectsSection(builderFocus, {
        mode: "workspace",
        focusControl: rowOnly ? "row" : "name",
        ...(target?.focusId ? { revealId: target.focusId } : {}),
        ...(render.objectsFilter ? { filter: render.objectsFilter } : {}),
        ...(render.readOnly ? { viewOnlyReasonId: options.reasonId } : {}),
        ...(options.onObjectsFilterChange ? { onFilterChange: options.onObjectsFilterChange } : {}),
      });
    } else if (section === "fields") {
      sectionRoot = fieldsWorkspaceSection({
        filter: render.fieldsFilter ?? createTakeoffFieldsFilter(),
        ...(render.readOnly ? { reasonId: options.reasonId } : {}),
        ...(options.onFieldsFilterChange ? { onFilterChange: options.onFieldsFilterChange } : {}),
        onReturn: () => options.onReturn(),
      });
    } else {
      sectionRoot = cardsSection(builderFocus);
    }
    const wrap = el("div", "tws-defs-content");
    wrap.append(sectionRoot);
    if (render.readOnly && section !== "fields") {
      applyViewOnlyToDefinitioner(sectionRoot, options.reasonId);
    }
    center.append(wrap);
    current = sectionRoot;
    return sectionRoot;
  };

  return {
    rail,
    center,
    setSection: (section, render) => {
      center.classList.toggle("is-objects", section === "objects");
      center.classList.toggle("is-fields", section === "fields");
      for (const [key, button] of buttons) {
        const active = key === section;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", String(active));
      }
      updateMeta();
      mountSection(section, render);
    },
    updateMeta,
    currentSectionElement: () => current,
    dispose: () => {
      buttons.clear();
      metas.clear();
      current = null;
    },
  };
}
/**
 * Disables editing controls in the mounted section while keeping search,
 * type filter and help-tip triggers usable, matching the existing lens rule.
 */
function applyViewOnlyToDefinitioner(root: HTMLElement, reasonId: string): void {
  disableEditingControls(root, true);
  const reason = t("viewOnly.disabled");
  const controls = root.querySelectorAll<
    HTMLInputElement | HTMLButtonElement | HTMLSelectElement | HTMLTextAreaElement
  >("input, select, textarea, button");
  for (const control of controls) {
    if (!control.disabled) continue;
    if (!control.title) control.title = reason;
    control.setAttribute("aria-describedby", reasonId);
  }
  const viewControls = root.querySelectorAll<HTMLElement>(
    ".takeoff-object-search input, .takeoff-object-segment button, .takeoff-object-clear-filter, .help-tip-trigger",
  );
  for (const control of viewControls) {
    (control as HTMLInputElement).disabled = false;
    control.removeAttribute("aria-describedby");
    if (control.title === reason) control.removeAttribute("title");
  }
  const heading = root.querySelector<HTMLElement>("h3, h4");
  if (heading && !heading.hasAttribute("tabindex")) heading.tabIndex = -1;
}
