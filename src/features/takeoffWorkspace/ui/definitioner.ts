import { t, type MessageKey } from "../../../i18n";
import { store } from "../../../state/store";
import { clear, el } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { openFieldsDialog } from "../../fields";
import { objectsSection } from "../../takeoffSettings";
import {
  TAKEOFF_DEFINITIONS_SECTIONS,
  type TakeoffDefinitionsSection,
  type TakeoffWorkspaceTarget,
  type TakeoffWorkspaceTargetInput,
} from "../model/navigation";
import {
  definitionerFieldExists,
  definitionerObjectExists,
  filterTakeoffDefinitionerFields,
  filterTakeoffDefinitionerObjects,
  resolveDefinitionerSelection,
} from "../model/fields";
import {
  resolveTakeoffDefinitionerCardSelection,
  takeoffDefinitionerOpenSpacesTarget,
} from "../model/cards";
import { takeoffWorkspaceDefinitionsCounts } from "../model/summary";
import {
  createTakeoffFieldsFilter,
  createTakeoffObjectsFilter,
  type TakeoffFieldsFilter,
  type TakeoffObjectsFilter,
} from "../model/sessionFields";
import { fieldsWorkspaceSection } from "./definitionerFields";
import { cardsWorkspaceSection, type DefinitionerCardsSection } from "./definitionerCards";
import { createDefinitionerInspector } from "./definitionerInspector";
import {
  applyDefinitionerViewOnly,
  CARDS_CENTER_VIEW_CONTROLS,
  DEFINITIONS_CENTER_VIEW_CONTROLS,
} from "./definitionerViewOnly";
/**
 * Definitioner view of the takeoff workspace: a section rail with Objekt,
 * Fält and Nyckeltal (no Schema tab), the matching center builders and the
 * shared right Definitions inspector. Editors and commands stay in those
 * builders; this module only mounts them, applies view-only and keeps session
 * filters and Objekt/Fält selection in sync.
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
  onObjectSelectionChange?: (id: string | null) => void;
  onFieldSelectionChange?: (id: string | null) => void;
  onCardSelectionChange?: (id: string | null) => void;
  onNavigate?: (target: TakeoffWorkspaceTargetInput) => void;
}
export interface DefinitionerRenderOptions {
  target?: TakeoffWorkspaceTarget | null;
  readOnly: boolean;
  objectsFilter?: TakeoffObjectsFilter;
  fieldsFilter?: TakeoffFieldsFilter;
  objectSelection?: string | null;
  fieldSelection?: string | null;
  cardSelection?: string | null;
}
export interface DefinitionerView {
  rail: HTMLElement;
  center: HTMLElement;
  inspector: HTMLElement;
  setSection: (section: TakeoffDefinitionsSection, options: DefinitionerRenderOptions) => void;
  updateMeta: () => void;
  syncLive: () => void;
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
  let currentSection: TakeoffDefinitionsSection = "objects";
  let objectsFilter: TakeoffObjectsFilter = createTakeoffObjectsFilter();
  let fieldsFilter: TakeoffFieldsFilter = createTakeoffFieldsFilter();
  let objectSelection: string | null = null;
  let fieldSelection: string | null = null;
  let cardSelection: string | null = null;
  let cardsSection: DefinitionerCardsSection | null = null;
  let lastReadOnly = false;

  const editObjectRow = (id: string): void => {
    if (store.readOnly || currentSection !== "objects" || !current) return;
    const find = (selector: string, key: string): HTMLElement | null =>
      [...current!.querySelectorAll<HTMLElement>(selector)].find(
        (entry) => (entry.dataset as Record<string, string | undefined>)[key] === id,
      ) ?? null;
    let row = find("tr[data-object-id]", "objectId");
    if (!row) return;
    let editRow = find("tr[data-edit-for]", "editFor");
    if (!editRow || editRow.hidden) {
      const editButton = row.querySelector<HTMLButtonElement>('[data-object-control="edit"]');
      if (!editButton || editButton.disabled) return;
      editButton.click();
      row = find("tr[data-object-id]", "objectId");
      editRow = find("tr[data-edit-for]", "editFor");
    }
    const target =
      editRow?.querySelector<HTMLElement>('[data-object-control="name"], input, select') ??
      editRow ??
      row;
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView?.({ block: "nearest" });
  };

  const inspector = createDefinitionerInspector({
    onEditObject: (id) => editObjectRow(id),
    onEditField: (id) => {
      if (store.readOnly) return;
      void openFieldsDialog({ fieldId: id }).then(() => options.onReturn());
    },
    onShowInSpaces: () =>
      options.onNavigate?.({ view: "spaces", focusControl: "customFields", pulse: true }),
    onOpenSpaces: () => options.onNavigate?.(takeoffDefinitionerOpenSpacesTarget()),
    onDeleteCard: (id, trigger) => {
      if (store.readOnly) return;
      cardsSection?.requestDeleteCustomCard(id, trigger);
    },
  });

  const renderInspector = (): void => {
    inspector.render({
      section: currentSection,
      project: store.project,
      objectsFilter,
      fieldsFilter,
      objectSelection,
      fieldSelection,
      cardSelection,
      ...(lastReadOnly ? { reasonId: options.reasonId } : {}),
    });
  };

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

  const handleObjectSelection = (id: string | null): void => {
    if (objectSelection === id) return;
    objectSelection = id;
    options.onObjectSelectionChange?.(id);
    if (currentSection === "objects") renderInspector();
  };
  const handleFieldSelection = (id: string | null): void => {
    if (fieldSelection === id) return;
    fieldSelection = id;
    options.onFieldSelectionChange?.(id);
    if (currentSection === "fields") renderInspector();
  };
  const handleCardSelection = (id: string | null): void => {
    if (cardSelection === id) return;
    cardSelection = id;
    options.onCardSelectionChange?.(id);
    if (currentSection === "cards") renderInspector();
  };
  const handleObjectsFilter = (filter: TakeoffObjectsFilter): void => {
    objectsFilter = filter;
    options.onObjectsFilterChange?.(filter);
    if (currentSection === "objects") renderInspector();
  };
  const handleFieldsFilter = (filter: TakeoffFieldsFilter): void => {
    fieldsFilter = filter;
    options.onFieldsFilterChange?.(filter);
    if (currentSection === "fields") renderInspector();
  };
  const handleObjectDataChange = (): void => {
    updateMeta();
    if (currentSection === "objects") renderInspector();
  };

  const mountSection = (
    section: TakeoffDefinitionsSection,
    render: DefinitionerRenderOptions,
  ): HTMLElement | null => {
    clear(center);
    cardsSection = null;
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
        filter: objectsFilter,
        selectedId: objectSelection,
        ...(render.readOnly ? { viewOnlyReasonId: options.reasonId } : {}),
        onFilterChange: handleObjectsFilter,
        onSelectionChange: handleObjectSelection,
        onDataChange: handleObjectDataChange,
      });
    } else if (section === "fields") {
      sectionRoot = fieldsWorkspaceSection({
        filter: fieldsFilter,
        selectedId: fieldSelection,
        ...(target?.focusId && !target.focusControl ? { focusId: target.focusId } : {}),
        ...(render.readOnly ? { reasonId: options.reasonId } : {}),
        onFilterChange: handleFieldsFilter,
        onSelectionChange: handleFieldSelection,
        onReturn: () => options.onReturn(),
      });
    } else {
      const resolved = resolveTakeoffDefinitionerCardSelection(store.project, cardSelection);
      if (resolved !== cardSelection) {
        cardSelection = resolved;
        options.onCardSelectionChange?.(resolved);
      }
      const cards = cardsWorkspaceSection({
        selectedId: cardSelection,
        ...(target?.focusId && !target.focusControl ? { focusId: target.focusId } : {}),
        ...(render.readOnly ? { reasonId: options.reasonId } : {}),
        onSelectionChange: handleCardSelection,
        onOpenSpaces: () => options.onNavigate?.(takeoffDefinitionerOpenSpacesTarget()),
        onDataChange: () => {
          updateMeta();
          if (currentSection === "cards") renderInspector();
        },
      });
      cardsSection = cards;
      sectionRoot = cards.element;
    }
    const wrap = el("div", "tws-defs-content");
    wrap.append(sectionRoot);
    if (render.readOnly) {
      applyDefinitionerViewOnly(
        sectionRoot,
        options.reasonId,
        section === "cards" ? CARDS_CENTER_VIEW_CONTROLS : DEFINITIONS_CENTER_VIEW_CONTROLS,
      );
    }
    center.append(wrap);
    current = sectionRoot;
    renderInspector();
    return sectionRoot;
  };

  const syncLive = (): void => {
    const project = store.project;
    if (!project) return;
    if (currentSection === "objects") {
      const rows = filterTakeoffDefinitionerObjects(project, objectsFilter);
      const valid = objectSelection && definitionerObjectExists(project, objectSelection);
      if (!valid) {
        handleObjectSelection(resolveDefinitionerSelection(rows, null));
      } else if (rows.length && !rows.some((row) => row.id === objectSelection)) {
        handleObjectSelection(rows[0]?.id ?? null);
      }
    } else if (currentSection === "fields") {
      const rows = filterTakeoffDefinitionerFields(project, fieldsFilter);
      const valid = fieldSelection && definitionerFieldExists(project, fieldSelection);
      if (!valid) {
        handleFieldSelection(resolveDefinitionerSelection(rows, null));
      } else if (rows.length && !rows.some((row) => row.id === fieldSelection)) {
        handleFieldSelection(rows[0]?.id ?? null);
      }
    } else if (currentSection === "cards") {
      const resolved = resolveTakeoffDefinitionerCardSelection(project, cardSelection);
      if (resolved !== cardSelection) {
        cardSelection = resolved;
        options.onCardSelectionChange?.(resolved);
        cardsSection?.setSelectedId(resolved);
      }
    }
    renderInspector();
  };

  return {
    rail,
    center,
    inspector: inspector.element,
    setSection: (section, render) => {
      currentSection = section;
      lastReadOnly = render.readOnly;
      objectsFilter = render.objectsFilter ?? createTakeoffObjectsFilter();
      fieldsFilter = render.fieldsFilter ?? createTakeoffFieldsFilter();
      objectSelection = render.objectSelection ?? null;
      fieldSelection = render.fieldSelection ?? null;
      cardSelection = render.cardSelection ?? null;
      center.classList.toggle("is-objects", section === "objects");
      center.classList.toggle("is-fields", section === "fields");
      center.classList.toggle("is-cards", section === "cards");
      for (const [key, button] of buttons) {
        const active = key === section;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", String(active));
      }
      updateMeta();
      mountSection(section, render);
    },
    updateMeta,
    syncLive,
    currentSectionElement: () => current,
    dispose: () => {
      buttons.clear();
      metas.clear();
      current = null;
      cardsSection = null;
      inspector.dispose();
    },
  };
}
