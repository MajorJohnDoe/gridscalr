import { isBuiltInCountType } from "../../../model/countTypes";
import type { Category, CountTypeDef, Project } from "../../../model/types";
import { categoryContent, countTypeContent, labelEquals } from "./applyContent";
import type {
  TakeoffTemplateConflict,
  TakeoffTemplateConflictChoice,
  TakeoffTemplateReuse,
} from "./applyTypes";
import { cloneValue, sameContent, uniqueLabel } from "./clone";

/**
 * Category and count-type step of the apply plan.
 *
 * Matching identity, never localized text:
 * - category by stable `id`, then by slot `key` (built-in defaults carry one),
 *   then a same-label conflict; a slot match reuses the project's category
 *   (keeping its name) and proposes its waste/rounding/summary-role settings
 *   as an update row;
 * - count type by stable `id` (built-ins keep theirs), then a same-label
 *   conflict; a same-id match that differs only in `summaryRole` reuses and
 *   proposes the role as an update row, so a factory template can wire the
 *   built-in door to the Doors card without a conflict.
 *
 * A conflict answer of `existing` maps the snapshot id to the project
 * definition; `create` clones under a fresh id with an auto-unique label.
 * Without an answer the conflict stays in the plan and blocks execution.
 */

export interface CategoryPlanContext {
  project: Project;
  categories: readonly Category[];
  countTypes: readonly CountTypeDef[];
  freshId: (kind: "category" | "countType", prefix: string) => string;
  choiceFor: (
    kind: "category" | "countType",
    snapshotId: string,
  ) => TakeoffTemplateConflictChoice | undefined;
}

export interface CategoryPlanResult {
  reuse: TakeoffTemplateReuse[];
  conflicts: TakeoffTemplateConflict[];
  createdCategories: Category[];
  createdCountTypes: CountTypeDef[];
  categoryUpdates: Category[];
  countTypeUpdates: CountTypeDef[];
  idMap: { categories: Record<string, string>; countTypes: Record<string, string> };
}

const CATEGORY_NAME_MAX = 40;
const COUNT_TYPE_LABEL_MAX = 60;

export function planCategoriesAndCountTypes(context: CategoryPlanContext): CategoryPlanResult {
  const { project } = context;
  const reuse: TakeoffTemplateReuse[] = [];
  const conflicts: TakeoffTemplateConflict[] = [];
  const createdCategories: Category[] = [];
  const createdCountTypes: CountTypeDef[] = [];
  const categoryUpdates: Category[] = [];
  const countTypeUpdates: CountTypeDef[] = [];
  const idMap = {
    categories: {} as Record<string, string>,
    countTypes: {} as Record<string, string>,
  };

  function conflict(
    kind: "category" | "countType",
    snapshotId: string,
    reason: TakeoffTemplateConflict["reason"],
    label: string,
    projectId?: string,
  ): void {
    conflicts.push({
      kind,
      snapshotId,
      ...(projectId ? { projectId } : {}),
      label,
      reason,
    });
  }

  function categoryKeyTaken(key: string | undefined, exceptId?: string): boolean {
    if (!key) return false;
    return (
      project.categories.some((entry) => entry.key === key && entry.id !== exceptId) ||
      createdCategories.some((entry) => entry.key === key)
    );
  }

  function createCategoryClone(snapshotCategory: Category, forceUniqueName: boolean): void {
    const clone = cloneValue(snapshotCategory);
    clone.id = context.freshId("category", "cat");
    if (forceUniqueName) {
      clone.name = uniqueLabel(
        [...project.categories.map((entry) => entry.name), ...createdCategories.map((e) => e.name)],
        clone.name,
        CATEGORY_NAME_MAX,
      );
    }
    if (categoryKeyTaken(clone.key)) delete clone.key;
    createdCategories.push(clone);
    idMap.categories[snapshotCategory.id] = clone.id;
  }

  const mappedCategoryIds = new Set<string>();

  for (const snapshotCategory of context.categories) {
    const byId = project.categories.find((entry) => entry.id === snapshotCategory.id);
    if (byId && sameContent(categoryContent(byId), categoryContent(snapshotCategory))) {
      reuse.push({ kind: "category", snapshotId: snapshotCategory.id, projectId: byId.id });
      idMap.categories[snapshotCategory.id] = byId.id;
      mappedCategoryIds.add(byId.id);
      continue;
    }
    if (byId) {
      const choice = context.choiceFor("category", snapshotCategory.id);
      if (choice === "existing") {
        reuse.push({ kind: "category", snapshotId: snapshotCategory.id, projectId: byId.id });
        idMap.categories[snapshotCategory.id] = byId.id;
        mappedCategoryIds.add(byId.id);
      } else if (choice === "create") {
        createCategoryClone(snapshotCategory, true);
      } else {
        conflict(
          "category",
          snapshotCategory.id,
          "same-id-different-content",
          snapshotCategory.name,
          byId.id,
        );
      }
      continue;
    }
    const byKey = snapshotCategory.key
      ? project.categories.find(
          (entry) => entry.key === snapshotCategory.key && !mappedCategoryIds.has(entry.id),
        )
      : undefined;
    if (byKey) {
      reuse.push({ kind: "category", snapshotId: snapshotCategory.id, projectId: byKey.id });
      idMap.categories[snapshotCategory.id] = byKey.id;
      mappedCategoryIds.add(byKey.id);
      const differs =
        byKey.wastePercent !== snapshotCategory.wastePercent ||
        byKey.roundingStep !== snapshotCategory.roundingStep ||
        byKey.summaryRole !== snapshotCategory.summaryRole;
      if (differs) {
        const update: Category = { ...byKey };
        if (snapshotCategory.wastePercent === undefined) delete update.wastePercent;
        else update.wastePercent = snapshotCategory.wastePercent;
        if (snapshotCategory.roundingStep === undefined) delete update.roundingStep;
        else update.roundingStep = snapshotCategory.roundingStep;
        if (snapshotCategory.summaryRole === undefined) delete update.summaryRole;
        else update.summaryRole = snapshotCategory.summaryRole;
        categoryUpdates.push(update);
      }
      continue;
    }
    const byLabel =
      project.categories.find((entry) => labelEquals(entry.name, snapshotCategory.name)) ??
      createdCategories.find((entry) => labelEquals(entry.name, snapshotCategory.name));
    if (byLabel) {
      const choice = context.choiceFor("category", snapshotCategory.id);
      if (choice === "existing") {
        reuse.push({ kind: "category", snapshotId: snapshotCategory.id, projectId: byLabel.id });
        idMap.categories[snapshotCategory.id] = byLabel.id;
      } else if (choice === "create") {
        createCategoryClone(snapshotCategory, true);
      } else {
        conflict(
          "category",
          snapshotCategory.id,
          "same-label-different-content",
          snapshotCategory.name,
          byLabel.id,
        );
      }
    } else {
      createCategoryClone(snapshotCategory, false);
    }
  }

  function createCountTypeClone(snapshotType: CountTypeDef, forceUniqueLabel: boolean): void {
    const clone = cloneValue(snapshotType);
    if (!isBuiltInCountType(snapshotType.id) || forceUniqueLabel) {
      clone.id = context.freshId("countType", "count");
    }
    if (forceUniqueLabel) {
      clone.label = uniqueLabel(
        [
          ...project.countTypes.map((entry) => entry.label),
          ...createdCountTypes.map((e) => e.label),
        ],
        clone.label,
        COUNT_TYPE_LABEL_MAX,
      );
    }
    createdCountTypes.push(clone);
    idMap.countTypes[snapshotType.id] = clone.id;
  }

  for (const snapshotType of context.countTypes) {
    const byId = project.countTypes.find((entry) => entry.id === snapshotType.id);
    if (byId && sameContent(countTypeContent(byId), countTypeContent(snapshotType))) {
      reuse.push({ kind: "countType", snapshotId: snapshotType.id, projectId: byId.id });
      idMap.countTypes[snapshotType.id] = byId.id;
      continue;
    }
    if (byId) {
      const roleOnly =
        labelEquals(byId.label, snapshotType.label) && byId.glyph === snapshotType.glyph;
      if (roleOnly) {
        reuse.push({ kind: "countType", snapshotId: snapshotType.id, projectId: byId.id });
        idMap.countTypes[snapshotType.id] = byId.id;
        const update: CountTypeDef = { ...byId };
        if (snapshotType.summaryRole === undefined) delete update.summaryRole;
        else update.summaryRole = snapshotType.summaryRole;
        countTypeUpdates.push(update);
        continue;
      }
      const choice = context.choiceFor("countType", snapshotType.id);
      if (choice === "existing") {
        reuse.push({ kind: "countType", snapshotId: snapshotType.id, projectId: byId.id });
        idMap.countTypes[snapshotType.id] = byId.id;
      } else if (choice === "create") {
        createCountTypeClone(snapshotType, true);
      } else {
        conflict(
          "countType",
          snapshotType.id,
          "same-id-different-content",
          snapshotType.label,
          byId.id,
        );
      }
      continue;
    }
    const byLabel =
      project.countTypes.find((entry) => labelEquals(entry.label, snapshotType.label)) ??
      createdCountTypes.find((entry) => labelEquals(entry.label, snapshotType.label));
    if (byLabel) {
      const choice = context.choiceFor("countType", snapshotType.id);
      if (choice === "existing") {
        reuse.push({ kind: "countType", snapshotId: snapshotType.id, projectId: byLabel.id });
        idMap.countTypes[snapshotType.id] = byLabel.id;
      } else if (choice === "create") {
        createCountTypeClone(snapshotType, true);
      } else {
        conflict(
          "countType",
          snapshotType.id,
          "same-label-different-content",
          snapshotType.label,
          byLabel.id,
        );
      }
    } else {
      createCountTypeClone(snapshotType, false);
    }
  }

  return {
    reuse,
    conflicts,
    createdCategories,
    createdCountTypes,
    categoryUpdates,
    countTypeUpdates,
    idMap,
  };
}
