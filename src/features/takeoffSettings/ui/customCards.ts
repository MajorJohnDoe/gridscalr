import { countTypeLabel } from "../../../model/countTypes";
import { makeId } from "../../../model/calibration";
import type { CustomSummaryCard, CustomSummaryCardKind, Project } from "../../../model/types";
import { store } from "../../../state/store";
import { clear, el, option } from "../../../ui/dom";
import { t, type MessageKey } from "../../../i18n";
import { helpTip } from "../../helpTip";
import {
  addCustomSummaryCard,
  removeCustomSummaryCard,
  setCustomSummaryCardVisible,
} from "../model";

/**
 * The "your own key figures" editor of the Cards tab: one form for a new
 * derived card and the list of the stored ones. The same builder mounts in
 * the settings hub and in the takeoff workspace Cards lens, so a key figure
 * is created, shown/hidden and deleted by one editor everywhere —
 * each mutation one undo step through the store. Numbers are never typed
 * in here: a card only names its source kind and, for category and count
 * type cards, its source object.
 */

const KIND_IDS: readonly CustomSummaryCardKind[] = ["category", "countType", "spaces", "spaceArea"];

function kindLabel(kind: CustomSummaryCardKind): string {
  return t(`takeoffSettings.customCards.kind.${kind}` as MessageKey);
}

function sourceLabel(project: Project, card: CustomSummaryCard): string {
  if (card.kind === "category") {
    return project.categories.find((entry) => entry.id === card.sourceId)?.name ?? "";
  }
  if (card.kind === "countType") {
    return project.countTypes.some((entry) => entry.id === card.sourceId)
      ? countTypeLabel(project, card.sourceId)
      : "";
  }
  return "";
}

function metaFor(project: Project, card: CustomSummaryCard): string {
  const source = sourceLabel(project, card);
  if (card.kind === "category" || card.kind === "countType") {
    return source
      ? `${kindLabel(card.kind)} · ${source}`
      : `${kindLabel(card.kind)} · ${t("takeoffSettings.customCards.missingSource")}`;
  }
  return kindLabel(card.kind);
}

export function customCardsSection(): HTMLElement {
  const root = el("div", "takeoff-custom-cards");
  root.append(el("h4", "d-section-title", t("takeoffSettings.customCards.title")));
  root.append(el("p", "settings-note d-settings-desc", t("takeoffSettings.customCards.intro")));

  const confirm = el("div", "inline-confirm");
  confirm.hidden = true;
  const hideConfirm = () => {
    confirm.hidden = true;
    clear(confirm);
  };

  const list = el("ul", "takeoff-custom-card-list");
  const empty = el("p", "takeoff-custom-card-empty", t("takeoffSettings.customCards.empty"));

  const renderList = () => {
    const project = store.project;
    if (!project) return;
    hideConfirm();
    clear(list);
    const cards = project.customSummaryCards ?? [];
    for (const card of cards) list.append(cardRow(project, card));
    empty.hidden = cards.length > 0;
  };

  function cardRow(project: Project, card: CustomSummaryCard): HTMLLIElement {
    const row = el("li", "takeoff-card takeoff-custom-card d-card");
    row.dataset.customCardId = card.id;
    row.tabIndex = -1;
    const headingId = `takeoff-custom-card-${card.id.replace(/[^A-Za-z0-9_-]+/g, "-")}`;
    row.setAttribute("aria-labelledby", headingId);

    const head = el("div", "takeoff-card-head d-card-head");
    const title = el("h5", "", card.name);
    title.id = headingId;
    const toggle = el("label", "takeoff-card-toggle d-check");
    const input = el("input");
    input.type = "checkbox";
    input.checked = card.visible !== false;
    input.disabled = store.readOnly;
    input.setAttribute("aria-label", t("takeoffSettings.cards.visibleAria", { card: card.name }));
    input.addEventListener("change", () => {
      store.mutate((current) => {
        setCustomSummaryCardVisible(current, card.id, input.checked);
      }, "change");
      renderList();
    });
    toggle.append(input, el("span", "", t("takeoffSettings.cards.visible")));
    head.append(title, toggle);
    row.append(head);
    row.append(el("p", "takeoff-card-feed-note d-row-help", metaFor(project, card)));

    const remove = el("button", "d-btn is-small is-danger takeoff-custom-card-delete");
    remove.type = "button";
    remove.disabled = store.readOnly;
    remove.textContent = t("common.delete");
    remove.setAttribute(
      "aria-label",
      t("takeoffSettings.customCards.deleteAria", { card: card.name }),
    );
    remove.addEventListener("click", () => requestDelete(card));
    row.append(remove);
    return row;
  }

  const requestDelete = (card: CustomSummaryCard) => {
    if (store.readOnly) return;
    const confirmRemove = el("button", "d-btn is-small is-danger");
    confirmRemove.type = "button";
    confirmRemove.textContent = t("common.delete");
    confirmRemove.addEventListener("click", () => {
      let removed = false;
      store.mutate((current) => {
        removed = removeCustomSummaryCard(current, card.id);
      }, "change");
      if (removed) renderList();
      else hideConfirm();
    });
    const cancel = el("button", "d-btn is-small is-ghost", t("common.cancel"));
    cancel.type = "button";
    cancel.addEventListener("click", hideConfirm);
    const actions = el("div", "inline-confirm-actions");
    actions.append(cancel, confirmRemove);
    clear(confirm);
    confirm.hidden = false;
    confirm.append(
      el(
        "p",
        "inline-confirm-text",
        t("takeoffSettings.customCards.deleteMessage", {
          name: card.name,
        }),
      ),
      actions,
    );
    confirmRemove.focus();
  };

  // New key figure form.
  const form = el("form", "takeoff-custom-card-form");
  form.addEventListener("submit", (event) => event.preventDefault());

  const nameInput = el("input", "d-input takeoff-custom-card-name");
  nameInput.type = "text";
  nameInput.disabled = store.readOnly;
  nameInput.setAttribute("aria-label", t("takeoffSettings.customCards.nameLabel"));
  const nameField = el("label", "takeoff-custom-card-field d-field");
  const nameLabel = el(
    "span",
    "takeoff-custom-card-field-label d-label",
    t("takeoffSettings.customCards.nameLabel"),
  );
  nameLabel.append(
    helpTip(t("takeoffSettings.customCards.nameLabel"), t("takeoffDialog.help.customName")),
  );
  nameField.append(nameLabel, nameInput);

  const kindSelect = el("select", "d-select takeoff-custom-card-kind");
  kindSelect.disabled = store.readOnly;
  kindSelect.setAttribute("aria-label", t("takeoffSettings.customCards.kindLabel"));
  for (const kind of KIND_IDS)
    kindSelect.append(option(kind, kindLabel(kind), kind === "countType"));
  kindSelect.value = "countType";
  const kindField = el("label", "takeoff-custom-card-field d-field");
  const kindLabelEl = el(
    "span",
    "takeoff-custom-card-field-label d-label",
    t("takeoffSettings.customCards.kindLabel"),
  );
  kindLabelEl.append(
    helpTip(t("takeoffSettings.customCards.kindLabel"), t("takeoffDialog.help.customKind")),
  );
  kindField.append(kindLabelEl, kindSelect);

  const sourceSelect = el("select", "d-select takeoff-custom-card-source");
  sourceSelect.disabled = store.readOnly;
  sourceSelect.setAttribute("aria-label", t("takeoffSettings.customCards.sourceLabel"));
  const sourceField = el("label", "takeoff-custom-card-field d-field");
  const sourceLabelEl = el(
    "span",
    "takeoff-custom-card-field-label d-label",
    t("takeoffSettings.customCards.sourceLabel"),
  );
  sourceLabelEl.append(
    helpTip(t("takeoffSettings.customCards.sourceLabel"), t("takeoffDialog.help.customSource")),
  );
  sourceField.append(sourceLabelEl, sourceSelect);

  const fillSources = () => {
    const project = store.project;
    if (!project) return;
    const kind = kindSelect.value as CustomSummaryCardKind;
    clear(sourceSelect);
    if (kind === "category") {
      for (const category of project.categories) {
        sourceSelect.append(option(category.id, category.name));
      }
    } else if (kind === "countType") {
      for (const type of project.countTypes) {
        sourceSelect.append(option(type.id, countTypeLabel(project, type.id)));
      }
    }
    const hasSource = kind === "category" || kind === "countType";
    sourceSelect.disabled = store.readOnly || !hasSource;
    sourceField.hidden = !hasSource;
  };
  kindSelect.addEventListener("change", fillSources);

  const visibleInput = el("input", "takeoff-custom-card-visible");
  visibleInput.type = "checkbox";
  visibleInput.checked = true;
  visibleInput.disabled = store.readOnly;
  visibleInput.setAttribute("aria-label", t("takeoffSettings.customCards.visibleLabel"));
  const visibleField = el("label", "d-check takeoff-custom-card-field");
  visibleField.append(
    visibleInput,
    el("span", "", t("takeoffSettings.cards.visible")),
    helpTip(t("takeoffSettings.cards.visible"), t("takeoffDialog.help.visible")),
  );

  const error = el("p", "takeoff-custom-card-error");
  error.setAttribute("role", "alert");
  error.hidden = true;

  const add = el("button", "d-btn is-primary is-small takeoff-custom-card-add");
  add.type = "button";
  add.disabled = store.readOnly;
  add.textContent = t("takeoffSettings.customCards.add");
  add.addEventListener("click", () => {
    const kind = kindSelect.value as CustomSummaryCardKind;
    const showError = (key: MessageKey) => {
      error.textContent = t(key);
      error.hidden = false;
    };
    if (!nameInput.value.trim()) {
      showError("takeoffSettings.customCards.nameRequired");
      nameInput.focus();
      return;
    }
    if ((kind === "category" || kind === "countType") && !sourceSelect.value) {
      showError("takeoffSettings.customCards.sourceRequired");
      sourceSelect.focus();
      return;
    }
    let added = false;
    store.mutate((current) => {
      added = Boolean(
        addCustomSummaryCard(
          current,
          {
            name: nameInput.value,
            kind,
            sourceId: sourceSelect.value || undefined,
            visible: visibleInput.checked,
          },
          makeId("customcard"),
        ),
      );
    }, "change");
    if (!added) {
      showError("takeoffSettings.customCards.sourceRequired");
      return;
    }
    error.hidden = true;
    nameInput.value = "";
    visibleInput.checked = true;
    renderList();
    nameInput.focus();
  });

  // Flat v8 layout (#565): the Name/Kind/Source fields in one grid row, then
  // the visible checkbox and the add button on their own row; the error
  // line keeps its place below them.
  const fieldsRow = el("div", "takeoff-custom-card-fields");
  fieldsRow.append(nameField, kindField, sourceField);
  const actionsRow = el("div", "takeoff-custom-card-actions");
  actionsRow.append(visibleField, add);
  form.append(fieldsRow, actionsRow, error);
  fillSources();

  root.append(list, empty, confirm, form);
  renderList();
  return root;
}
