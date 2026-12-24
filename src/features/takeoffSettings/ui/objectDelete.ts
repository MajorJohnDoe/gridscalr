import { countTypeItemCount, isBuiltInCountType } from "../../../model/countTypes";
import type { Category } from "../../../model/types";
import { store } from "../../../state/store";
import { clear, el, option } from "../../../ui/dom";
import { toast } from "../../../ui/toast";
import { revalidateTargetNow } from "../../../ui/dialogs";
import { t } from "../../../i18n";
import { deleteCountType } from "../../countTypes";

/**
 * Delete confirmations for the shared Objects view. Empty categories and
 * unused custom count types delete immediately; used categories ask where to
 * move measurements and used count types confirm the move to Other. Both
 * revalidate the target before mutating, keeping every delete one undo step.
 */

export interface ObjectDeleteHost {
  confirm: HTMLElement;
  /** Repaints the Objects list after a delete. */
  rerender: () => void;
}

export function createObjectDeleteActions(host: ObjectDeleteHost): {
  hideConfirm: () => void;
  requestCategoryDelete: (category: Category) => void;
  requestCountTypeDelete: (id: string, label: string) => void;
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

  const requestCountTypeDelete = (id: string, label: string) => {
    const project = store.project;
    if (!project) return;
    if (isBuiltInCountType(id)) {
      toast(t("countTypeUi.builtInCannotDelete"), "warning");
      return;
    }
    const usage = countTypeItemCount(project, id);
    const removeNow = () => {
      const result = deleteCountType(id);
      if (!result.removed) {
        toast(t("countTypeUi.builtInCannotDelete"), "warning");
        return;
      }
      toast(
        result.reassigned > 0
          ? t("countTypeUi.deletedMoved", { name: label, count: result.reassigned })
          : t("countTypeUi.deleted", { name: label }),
      );
      host.rerender();
    };
    if (usage === 0) {
      removeNow();
      return;
    }
    const remove = el("button", "d-btn is-small is-danger", t("countTypeUi.deleteTitle"));
    remove.type = "button";
    remove.addEventListener("click", () => {
      const problem = revalidateTargetNow({
        kind: "countType",
        id,
        name: label,
        resolve: () => (store.project?.countTypes.some((entry) => entry.id === id) ? id : null),
      });
      hideConfirm();
      if (problem) {
        toast(problem, "warning");
        return;
      }
      removeNow();
    });
    showConfirm(t("countTypeUi.used", { name: label, count: usage }), [], remove, remove);
  };

  return { hideConfirm, requestCategoryDelete, requestCountTypeDelete };
}
