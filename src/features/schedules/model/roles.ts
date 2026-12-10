import { isCategorySummaryRole, isCountSummaryRole } from "../../../model/summary";
import type { CategorySummaryRole, CountSummaryRole, Project } from "../../../model/types";

/**
 * Summary-role mutations. A role is optional and never inferred; the caller
 * owns the undo step, so changing a role is one action.
 */

export function setCategorySummaryRole(
  project: Project,
  categoryId: string,
  role: CategorySummaryRole | undefined,
): boolean {
  const category = project.categories.find((entry) => entry.id === categoryId);
  if (!category) return false;
  if (role === undefined) {
    delete category.summaryRole;
    return true;
  }
  if (!isCategorySummaryRole(role)) return false;
  category.summaryRole = role;
  return true;
}

export function setCountTypeSummaryRole(
  project: Project,
  countTypeId: string,
  role: CountSummaryRole | undefined,
): boolean {
  const type = project.countTypes.find((entry) => entry.id === countTypeId);
  if (!type) return false;
  if (role === undefined) {
    delete type.summaryRole;
    return true;
  }
  if (!isCountSummaryRole(role)) return false;
  type.summaryRole = role;
  return true;
}

/** Names of the standard wall category a new project starts with, per UI language. */
const STANDARD_WALL_CATEGORY_NAMES: ReadonlySet<string> = new Set(["wall", "vägg"]);
/** Labels of the standard door count type a new project starts with, per UI language. */
const STANDARD_DOOR_COUNT_TYPE_NAMES: ReadonlySet<string> = new Set(["door", "dörr"]);

/**
 * The standard sources one click may assign for a card: the category named
 * Wall/Vägg for Walls, the count type Door/Dörr (id `door` or that label) for
 * Doors. This is an explicit user action on an existing project — nothing
 * calls it during loading or migration, so a stored project never gains a
 * role silently. New projects receive the same roles at creation time.
 */
export function standardCardSourceIds(
  project: Pick<Project, "categories" | "countTypes">,
  cardId: "wallLength" | "doors",
): string[] {
  if (cardId === "wallLength") {
    return project.categories
      .filter((category) => STANDARD_WALL_CATEGORY_NAMES.has(category.name.trim().toLowerCase()))
      .map((category) => category.id);
  }
  return project.countTypes
    .filter(
      (type) =>
        type.id === "door" || STANDARD_DOOR_COUNT_TYPE_NAMES.has(type.label.trim().toLowerCase()),
    )
    .map((type) => type.id);
}

/**
 * Assigns the standard sources for one card and returns how many roles were
 * set. The caller owns the undo step, exactly like the role setters above.
 */
export function applyStandardCardSources(project: Project, cardId: "wallLength" | "doors"): number {
  const ids = standardCardSourceIds(project, cardId);
  let applied = 0;
  for (const id of ids) {
    const changed =
      cardId === "wallLength"
        ? setCategorySummaryRole(project, id, "wall")
        : setCountTypeSummaryRole(project, id, "door");
    if (changed) applied += 1;
  }
  return applied;
}

/** True when at least one category carries each role the cards read. */
export function summaryRolesPresent(project: Pick<Project, "categories" | "countTypes">): {
  wall: boolean;
  door: boolean;
} {
  return {
    wall: project.categories.some((category) => category.summaryRole === "wall"),
    door: project.countTypes.some((type) => type.summaryRole === "door"),
  };
}
