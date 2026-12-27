import { t } from "../../../i18n";
import { makeId } from "../../../model/calibration";
import type { FieldDefinition, FieldScope } from "../../../model/types";
import { store } from "../../../state/store";
import { clear, el, option } from "../../../ui/dom";
import { toast } from "../../../ui/toast";
import { openDlg, v5Search, type DlgNavigation, type DlgSection } from "../../dialogHost";
import {
  createField,
  emptyFieldDraft,
  fieldDraftFor,
  fieldSetsForScope,
  fieldsForScope,
  updateField,
  validateFieldDraft,
} from "../model";
import type { FieldDraft, FieldProblem } from "../model";
import { fieldForm } from "./fieldForm";
import { fieldList } from "./fieldList";
import { fieldSetsPanel } from "./fieldSets";

/** Optional deep link into the existing field editor. */
export interface OpenFieldsDialogOptions {
  /** Opens this field in the editor pane and its scope in the list. */
  fieldId?: string | null;
}

/** Project settings → Fields. Every mutation is one undo step. */

export function openFieldsDialog(options: OpenFieldsDialogOptions = {}): Promise<void> {
  const project = store.project;
  if (!project) return Promise.resolve();
  const targetId = typeof options.fieldId === "string" ? options.fieldId.trim() : "";
  const target = targetId
    ? project.fieldDefinitions.find((field) => field.id === targetId)
    : undefined;
  let scope: FieldScope = target?.scope ?? "measurement";
  let editing: FieldDraft | null = target ? fieldDraftFor(target) : null;
  let searchQuery = "";
  let navigation: DlgNavigation | undefined;
  let countPill: HTMLElement | null = null;
  const fieldsPanel = el("section", "d-stack fields-panel");
  const setsPanel = el("section", "d-stack fields-sets-panel");
  const sections: DlgSection[] = [
    { id: "fields", label: t("fields.listTitle"), panel: fieldsPanel, icon: "text" },
    { id: "sets", label: t("fields.setsTitle"), panel: setsPanel, icon: "layers" },
  ];

  const updateCounts = () => {
    const project = store.project;
    if (!project) return;
    const fieldCount = fieldsForScope(project, scope).length;
    if (countPill) {
      countPill.textContent = t("fields.listNote", { count: fieldCount });
    }
    if (!navigation) return;
    navigation.setCount("fields", String(fieldCount));
    navigation.setCount("sets", String(fieldSetsForScope(project, scope).length));
  };

  const scopeSelect = (onChange: (scope: FieldScope) => void): HTMLElement => {
    const select = el("select", "d-select fields-scope");
    select.setAttribute("aria-label", t("fields.scope"));
    select.append(
      option("measurement", t("fields.scope.measurement"), scope === "measurement"),
      option("space", t("fields.scope.space"), scope === "space"),
    );
    select.value = scope;
    select.addEventListener("change", () => {
      onChange(select.value as FieldScope);
    });
    const wrap = el("div", "d-field");
    wrap.append(el("span", "d-label", t("fields.scope")), select);
    return wrap;
  };

  const changeScope = (next: FieldScope): void => {
    scope = next;
    editing = null;
    renderAll();
  };

  const onSave = (draft: FieldDraft): FieldProblem[] => {
    const project = store.project;
    if (!project) return [{ code: "fieldNotFound" }];
    // A rejected save must not create an undo step or mark the project dirty.
    const problems = validateFieldDraft(project, draft);
    if (problems.length) return problems;
    let applied: FieldProblem[] = [];
    store.mutate((current) => {
      if (draft.id) {
        applied = updateField(current, draft);
        return;
      }
      applied = createField(current, draft, makeId("field")).problems;
    }, "change");
    return applied;
  };

  const listHost = el("div", "fields-list-host");
  const editorHost = el("div", "fields-editor-host");

  const renderList = (): void => {
    const project = store.project;
    if (!project) return;
    clear(listHost);
    listHost.append(
      fieldList({
        scope,
        query: searchQuery,
        selectedId: editing?.id,
        onEdit: (field: FieldDefinition) => {
          editing = fieldDraftFor(field);
          renderFields();
        },
        onChanged: () => {
          renderList();
          renderEditor();
          updateCounts();
        },
      }),
    );
  };

  const renderEditor = (): void => {
    const project = store.project;
    if (!project) return;
    if (editing?.id && !project.fieldDefinitions.some((entry) => entry.id === editing?.id)) {
      editing = null;
    }
    clear(editorHost);
    editorHost.hidden = !editing;
    if (!editing) return;
    editorHost.append(
      fieldForm({
        project,
        draft: editing,
        onSave,
        onCancel: () => {
          editing = null;
          renderFields();
        },
        onSaved: () => {
          const label = editing?.label.trim() ?? "";
          const created = editing?.id === undefined;
          editing = null;
          toast(
            created ? t("fields.created", { name: label }) : t("fields.updated", { name: label }),
          );
          renderAll();
        },
      }),
    );
  };

  const renderFields = (): void => {
    const project = store.project;
    if (!project) return;
    clear(fieldsPanel);
    const head = el("div", "d-head-row fields-head");
    const titles = el("div");
    titles.append(
      el("h3", "d-section-title", t("fields.listTitle")),
      el("p", "d-lead", t("fields.intro")),
    );
    const add = el("button", "d-btn is-primary is-small fields-add", t("fields.addField"));
    add.type = "button";
    add.addEventListener("click", () => {
      editing = emptyFieldDraft(scope);
      renderFields();
    });
    head.append(titles, add);
    fieldsPanel.append(head);

    const toolbar = el("div", "d-toolbar fields-toolbar");
    toolbar.append(scopeSelect(changeScope));
    countPill = el(
      "span",
      "d-pill fields-count",
      t("fields.listNote", { count: fieldsForScope(project, scope).length }),
    );
    toolbar.append(countPill);
    fieldsPanel.append(toolbar);

    const split = el("div", "d-split fields-split");
    const listCol = el("div", "d-stack fields-list-col");
    const search = v5Search(
      t("fields.searchAria"),
      t("fields.searchPlaceholder"),
      (value) => {
        searchQuery = value;
        renderList();
      },
      searchQuery,
    );
    search.element.classList.add("fields-search");
    listCol.append(search.element, listHost);
    split.append(listCol, editorHost);
    fieldsPanel.append(split);
    renderList();
    renderEditor();
  };

  const renderSets = (): void => {
    const project = store.project;
    if (!project) return;
    clear(setsPanel);
    const scopeRow = el("div", "fields-sets-scope");
    scopeRow.append(scopeSelect(changeScope));
    const host = el("div", "fields-sets-host");
    host.append(
      fieldSetsPanel({
        scope,
        onChanged: () => {
          renderSets();
          updateCounts();
        },
      }),
    );
    setsPanel.append(scopeRow, host);
  };

  const renderAll = (): void => {
    renderFields();
    renderSets();
    updateCounts();
  };

  renderAll();
  return openDlg({
    title: t("fields.dialogTitle"),
    subtitle: t("fields.dialogSubtitle"),
    icon: "text",
    archetype: "standard",
    className: "fields-dialog",
    sections,
    navMode: "tabs",
    navLabel: t("fields.tabsAria"),
    actions: [{ label: t("common.close"), value: "close" }],
    onMount: (_modal, _close, nav) => {
      navigation = nav;
      updateCounts();
      if (target) {
        const focusTarget = editorHost.querySelector<HTMLElement>("input, select, textarea");
        focusTarget?.setAttribute("data-dialog-autofocus", "true");
      }
    },
  }).then(() => undefined);
}
