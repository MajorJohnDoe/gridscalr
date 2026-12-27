import { t, type MessageKey } from "../../../i18n";
import { makeId } from "../../../model/calibration";
import { countTypeLabel } from "../../../model/countTypes";
import { CUSTOM_SUMMARY_CARD_KINDS } from "../../../model/summary";
import type { CustomSummaryCardKind } from "../../../model/types";
import { store } from "../../../state/store";
import { clear, el, option } from "../../../ui/dom";
import { icon } from "../../../ui/icons";
import { helpTip } from "../../helpTip";
import {
  addCustomSummaryCard,
  removeCustomSummaryCard,
  setCustomSummaryCardVisible,
} from "../../takeoffSettings";
import { takeoffDefinitionerCustomCards, type TakeoffDefinitionerCustomCard } from "../model/cards";
import { cardVisibilityRow } from "./cardVisibility";

/**
 * Custom key figures section of the workspace Definitioner · Nyckeltal center.
 * One compact list with visibility, inline delete confirmation and the inline
 * add form; every mutation is one caller-owned store step and every render
 * re-applies the shared view-only gate.
 */
export interface DefinitionerCustomCardsOptions {
  applyViewOnly: () => void;
  onDataChange: () => void;
  getSelectedId?: () => string | null;
}

export interface DefinitionerCustomCards {
  element: HTMLElement;
  render: () => void;
  requestDelete: (id: string, trigger?: HTMLButtonElement | null) => boolean;
}

export function createCustomCards(
  options: DefinitionerCustomCardsOptions,
): DefinitionerCustomCards {
  const root = el("div", "takeoff-custom-cards is-workspace");
  const head = el("div", "defs-custom-head");
  const title = el("h4", "", t("takeoffSettings.customCards.title"));
  const addButton = el("button", "d-btn is-small tws-cards-add") as HTMLButtonElement;
  addButton.type = "button";
  addButton.setAttribute("aria-expanded", "false");
  addButton.setAttribute("aria-controls", "tws-cards-add-form");
  const addIcon = el("span", "tws-cards-add-icon");
  addIcon.setAttribute("aria-hidden", "true");
  addIcon.innerHTML = icon("plus", 13);
  addButton.append(addIcon, el("span", "", t("takeoffWorkspace.definitions.cards.addCustom")));
  head.append(title, addButton);

  const list = el("ul", "takeoff-custom-card-list tws-cards-custom-list");
  const empty = el(
    "p",
    "takeoff-custom-card-empty tws-cards-custom-empty",
    t("takeoffSettings.customCards.empty"),
  );
  const confirm = el("div", "inline-confirm tws-cards-confirm");
  confirm.hidden = true;
  let confirmTrigger: HTMLButtonElement | null = null;

  const hideConfirm = (): void => {
    confirm.hidden = true;
    clear(confirm);
  };
  const findCard = (id: string): HTMLElement | null =>
    [...list.querySelectorAll<HTMLElement>("[data-custom-card-id]")].find(
      (node) => node.dataset.customCardId === id,
    ) ?? null;

  const requestDelete = (
    row: TakeoffDefinitionerCustomCard,
    trigger: HTMLButtonElement | null,
  ): void => {
    if (store.readOnly) return;
    confirmTrigger = trigger;
    const cancel = el("button", "d-btn is-small is-ghost", t("common.cancel"));
    cancel.type = "button";
    cancel.addEventListener("click", () => {
      const restore = confirmTrigger;
      confirmTrigger = null;
      hideConfirm();
      options.applyViewOnly();
      if (restore?.isConnected && !restore.disabled && !restore.closest("[inert], [hidden]")) {
        restore.focus({ preventScroll: true });
      }
      if (document.activeElement !== restore && !addButton.disabled) {
        addButton.focus({ preventScroll: true });
      }
    });
    const confirmDelete = el("button", "d-btn is-small is-danger", t("common.delete"));
    confirmDelete.type = "button";
    confirmDelete.addEventListener("click", () => {
      if (store.readOnly) {
        hideConfirm();
        options.applyViewOnly();
        return;
      }
      const live = store.project?.customSummaryCards?.some((card) => card.id === row.id) ?? false;
      if (!live) {
        hideConfirm();
        options.applyViewOnly();
        if (!addButton.disabled) addButton.focus({ preventScroll: true });
        return;
      }
      let removed = false;
      store.mutate((current) => {
        removed = removeCustomSummaryCard(current, row.id);
      }, "change");
      if (!removed) {
        hideConfirm();
        options.applyViewOnly();
        if (!addButton.disabled) addButton.focus({ preventScroll: true });
        return;
      }
      confirmTrigger = null;
      renderList();
      options.onDataChange();
      if (!addButton.disabled) addButton.focus({ preventScroll: true });
    });
    const actions = el("div", "inline-confirm-actions");
    actions.append(cancel, confirmDelete);
    clear(confirm);
    confirm.append(
      el(
        "p",
        "inline-confirm-text",
        t("takeoffSettings.customCards.deleteMessage", { name: row.name }),
      ),
      actions,
    );
    confirm.hidden = false;
    options.applyViewOnly();
    confirmDelete.focus({ preventScroll: true });
    confirm.scrollIntoView?.({ block: "nearest" });
  };

  const requestDeleteById = (id: string, trigger: HTMLButtonElement | null = null): boolean => {
    if (store.readOnly) return false;
    const project = store.project;
    if (!project) return false;
    const row = takeoffDefinitionerCustomCards(project).find((entry) => entry.id === id);
    if (!row) return false;
    const cardTrigger =
      trigger ??
      findCard(id)?.querySelector<HTMLButtonElement>("[data-custom-card-delete]") ??
      null;
    requestDelete(row, cardTrigger);
    return true;
  };

  const cardRow = (row: TakeoffDefinitionerCustomCard): HTMLLIElement => {
    const selected = options.getSelectedId?.() === row.id;
    const item = el("li", `d-card defs-kpi-card defs-custom-card${selected ? " is-selected" : ""}`);
    item.dataset.customCardId = row.id;
    item.tabIndex = 0;
    item.setAttribute("aria-current", String(selected));
    const headingId = `tws-custom-card-${row.id.replace(/[^A-Za-z0-9_-]+/g, "-")}`;
    item.setAttribute("aria-labelledby", headingId);
    const main = el("div", "defs-custom-main");
    const cardHead = el("div", "defs-kpi-head");
    const cardTitle = el("h5", "defs-kpi-title", row.name);
    cardTitle.id = headingId;
    cardHead.append(
      cardTitle,
      el("span", "d-pill is-accent", t("takeoffWorkspace.definitions.cards.customBadge")),
    );
    main.append(cardHead, el("p", "defs-kpi-sub", row.meta));

    const remove = el("button", "d-btn is-small is-ghost tws-cards-delete") as HTMLButtonElement;
    remove.type = "button";
    remove.dataset.customCardDelete = row.id;
    remove.setAttribute(
      "aria-label",
      t("takeoffSettings.customCards.deleteAria", { card: row.name }),
    );
    const trash = el("span", "tws-cards-delete-icon");
    trash.setAttribute("aria-hidden", "true");
    trash.innerHTML = icon("trash", 13);
    remove.append(trash, el("span", "", t("common.delete")));
    remove.addEventListener("click", () => requestDelete(row, remove));

    const visibility = cardVisibilityRow(row.name, row.visible, (input) => {
      if (store.readOnly) {
        renderList();
        return;
      }
      store.mutate((current) => {
        setCustomSummaryCardVisible(current, row.id, input.checked);
      }, "change");
      renderList();
      const next = findCard(row.id)?.querySelector<HTMLInputElement>('input[type="checkbox"]');
      next?.focus({ preventScroll: true });
    });
    const actions = el("div", "defs-custom-actions");
    actions.append(visibility, remove);
    item.append(main, actions);
    return item;
  };

  const renderList = (): void => {
    const project = store.project;
    if (!project) return;
    hideConfirm();
    clear(list);
    const rows = takeoffDefinitionerCustomCards(project);
    for (const row of rows) list.append(cardRow(row));
    empty.hidden = rows.length > 0;
    options.applyViewOnly();
  };

  const field = (
    labelKey: MessageKey,
    topicKey: MessageKey,
    helpKey: MessageKey,
    control: HTMLElement,
    className: string,
  ): HTMLElement => {
    const wrap = el("label", `takeoff-custom-card-field d-field ${className}`);
    const label = el("span", "takeoff-custom-card-field-label d-label", t(labelKey));
    label.append(helpTip(t(topicKey), t(helpKey)));
    wrap.append(label, control);
    return wrap;
  };

  const form = el("form", "takeoff-custom-card-form tws-cards-add-form") as HTMLFormElement;
  form.id = "tws-cards-add-form";
  form.hidden = true;
  form.addEventListener("submit", (event) => event.preventDefault());

  const nameInput = el("input", "d-input takeoff-custom-card-name") as HTMLInputElement;
  nameInput.type = "text";
  nameInput.setAttribute("aria-label", t("takeoffSettings.customCards.nameLabel"));
  const nameField = field(
    "takeoffSettings.customCards.nameLabel",
    "takeoffSettings.customCards.nameLabel",
    "takeoffDialog.help.customName",
    nameInput,
    "takeoff-custom-card-name-field",
  );

  const kindSelect = el("select", "d-select takeoff-custom-card-kind") as HTMLSelectElement;
  kindSelect.setAttribute("aria-label", t("takeoffSettings.customCards.kindLabel"));
  for (const kind of CUSTOM_SUMMARY_CARD_KINDS) {
    kindSelect.append(
      option(
        kind,
        t(`takeoffSettings.customCards.kind.${kind}` as MessageKey),
        kind === "countType",
      ),
    );
  }
  kindSelect.value = "countType";
  const kindField = field(
    "takeoffSettings.customCards.kindLabel",
    "takeoffSettings.customCards.kindLabel",
    "takeoffDialog.help.customKind",
    kindSelect,
    "takeoff-custom-card-kind-field",
  );

  const sourceSelect = el("select", "d-select takeoff-custom-card-source") as HTMLSelectElement;
  sourceSelect.setAttribute("aria-label", t("takeoffSettings.customCards.sourceLabel"));
  const sourceField = field(
    "takeoffSettings.customCards.sourceLabel",
    "takeoffSettings.customCards.sourceLabel",
    "takeoffDialog.help.customSource",
    sourceSelect,
    "takeoff-custom-card-source-field",
  );

  const fillSources = (): void => {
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
    options.applyViewOnly();
  };
  kindSelect.addEventListener("change", fillSources);

  const visibleInput = el("input", "takeoff-custom-card-visible") as HTMLInputElement;
  visibleInput.type = "checkbox";
  visibleInput.checked = true;
  visibleInput.setAttribute("aria-label", t("takeoffSettings.customCards.visibleLabel"));
  const visibleField = el("label", "d-check takeoff-custom-card-field");
  visibleField.append(
    visibleInput,
    el("span", "", t("takeoffSettings.cards.visible")),
    helpTip(t("takeoffSettings.cards.visible"), t("takeoffDialog.help.visible")),
  );

  const error = el("p", "takeoff-custom-card-error tws-cards-error");
  error.setAttribute("role", "alert");
  error.hidden = true;

  const submit = el("button", "d-btn is-small is-primary takeoff-custom-card-add");
  submit.type = "button";
  submit.textContent = t("takeoffSettings.customCards.add");
  submit.addEventListener("click", () => {
    if (store.readOnly) return;
    const kind = kindSelect.value as CustomSummaryCardKind;
    const showError = (key: MessageKey): void => {
      error.textContent = t(key);
      error.hidden = false;
    };
    if (!nameInput.value.trim()) {
      showError("takeoffSettings.customCards.nameRequired");
      nameInput.focus({ preventScroll: true });
      return;
    }
    if ((kind === "category" || kind === "countType") && !sourceSelect.value) {
      showError("takeoffSettings.customCards.sourceRequired");
      sourceSelect.focus({ preventScroll: true });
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
    error.textContent = "";
    nameInput.value = "";
    visibleInput.checked = true;
    renderList();
    options.onDataChange();
    if (!nameInput.disabled) nameInput.focus({ preventScroll: true });
  });

  const fieldsRow = el("div", "takeoff-custom-card-fields");
  fieldsRow.append(nameField, kindField, sourceField);
  const actionsRow = el("div", "takeoff-custom-card-actions");
  actionsRow.append(visibleField, submit);
  form.append(fieldsRow, actionsRow, error);

  addButton.addEventListener("click", () => {
    if (store.readOnly) return;
    const open = form.hidden;
    form.hidden = !open;
    addButton.setAttribute("aria-expanded", String(open));
    if (open) nameInput.focus({ preventScroll: true });
  });

  root.append(head, list, empty, confirm, form);
  fillSources();

  return {
    element: root,
    render: renderList,
    requestDelete: requestDeleteById,
  };
}
