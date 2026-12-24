import type { Category } from "../../../model/types";
import { store } from "../../../state/store";
import { clear, el, option } from "../../../ui/dom";
import { toast } from "../../../ui/toast";
import { revalidateTargetNow } from "../../../ui/dialogs";
import { t } from "../../../i18n";

/** Measured-object delete confirmation and target revalidation for Objects. */
export interface ObjectDeleteHost {
  confirm: HTMLElement;
  /** Repaints the Objects list after a delete. */
  rerender: () => void;
}

export function createObjectDeleteActions(host: ObjectDeleteHost): {
  hideConfirm: () => void;
  requestCategoryDelete: (category: Category) => void;
} {
  const { confirm } = host;
  const hideConfirm = () => {
    confirm.hidden = true;
    clear(confirm);
  };

  const showConfirm = (
    message: string,
    extra: HTMLElement[],
    action: HTMLButtonElement,
    focus: HTMLElement,
  ) => {
    clear(confirm);
    confirm.hidden = false;
    confirm.append(el("p", "inline-confirm-text", message), ...extra);
    const actions = el("div", "inline-confirm-actions");
    const cancel = el("button", "d-btn is-small is-ghost", t("common.cancel"));
    cancel.type = "button";
    cancel.addEventListener("click", hideConfirm);
    actions.append(cancel, action);
    confirm.append(actions);
    focus.focus();
  };

  const requestCategoryDelete = (category: Category) => {
    const project = store.project;
    if (!project) return;
    if (project.categories.length <= 1) {
      toast(t("category.needsOne"), "warning");
      return;
    }
    const usage = store.categoryItemCount(category.id);
    const isDefault = project.settings.quantity.defaultCategoryId === category.id;
    if (usage === 0 && !isDefault) {
      const result = store.removeCategory(category.id);
      if (result.removed) {
        toast(t("category.deleteEmpty", { name: category.name }));
        host.rerender();
      }
      return;
    }

    const others = project.categories.filter((entry) => entry.id !== category.id);
    const preferred =
      others.find((entry) => entry.id === project.settings.quantity.defaultCategoryId) ?? others[0];
    const targetRow = el("label", "d-field");
    targetRow.append(el("span", "d-label", t("category.moveTo")));
    const targetSelect = el("select", "d-select");
    for (const entry of others) {
      targetSelect.append(option(entry.id, entry.name, entry.id === preferred.id));
    }
    targetRow.append(targetSelect);
    const remove = el("button", "d-btn is-small is-danger", t("category.deleteCategory"));
    remove.type = "button";
    remove.addEventListener("click", () => {
      const problem = revalidateTargetNow({
        kind: "category",
        id: category.id,
        name: category.name,
        resolve: () =>
          store.project?.categories.some((entry) => entry.id === category.id) ? category.id : null,
      });
      if (problem) {
        hideConfirm();
        toast(problem, "warning");
        return;
      }
      const result = store.removeCategory(category.id, targetSelect.value);
      if (!result.removed) {
        toast(t("category.deleteFailed"), "warning");
        return;
      }
      hideConfirm();
      toast(
        result.moved > 0
          ? t("category.deleteWithMoved", { name: category.name, count: result.moved })
          : t("category.deleteEmpty", { name: category.name }),
      );
      host.rerender();
    });
    showConfirm(
      usage > 0
        ? t("category.contains", { name: category.name, count: usage })
        : t("category.isDefault", { name: category.name }),
      [targetRow],
      remove,
      targetSelect,
    );
  };

  return { hideConfirm, requestCategoryDelete };
}
