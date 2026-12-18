import { t } from "../../i18n";
import { cloneValue } from "../../model/fieldApplyContent";
import type { FieldApplyConflictChoice } from "../../model/fieldApplyTypes";
import { makeId } from "../../model/ids";
import type { ToolChestTool } from "../../model/types";
import { store } from "../../state/store";
import { toast } from "../../ui/toast";
import { addToolToSet, findToolSet, upsertToolSet } from "./model/apply";
import { buildFieldSetToolSnapshot } from "./model/fieldSetSnapshot";
import {
  buildFieldSetTool,
  executeFieldSetToolApply,
  previewFieldSetToolApply,
  type FieldSetToolApplyPreview,
  type FieldSetToolExecuteResult,
} from "./model/fieldSetTool";
import { createToolSet } from "./model/set";
import type { ToolChestSource } from "./model/sourceFilter";
import { initializeLocalLibrary, localLibrarySnapshotView } from "./io/localLibrary";
import { nowIso, reportToolChestWriteFailure, selectToolChestSet, withHomeSets } from "./state";

/**
 * Field-set tool controller (Phase 2D): save a project field set as an
 * apply-mode Tool Chest snapshot in the project, the computer library or
 * both; preview and apply a stored snapshot to the project through the
 * shared field-conflict engine. Project writes are one store mutation (one
 * undo step); local writes are app-local and confirmed by the dialog. The
 * source project is never mutated by a local save, and applying only adds
 * missing field definitions and field sets.
 */

export interface SaveFieldSetToolRequest {
  fieldSetId: string;
  name: string;
  /** One home, or both (two independent copies). */
  homes: ToolChestSource[];
  /** Existing set per home, or absent to create a new set from `newSetName`. */
  setIds: Partial<Record<ToolChestSource, string>>;
  newSetName?: string;
}

async function ensureLocalReady(home: ToolChestSource): Promise<void> {
  if (home !== "local" || localLibrarySnapshotView().initialized) return;
  await initializeLocalLibrary();
}

/** Saves one project field set as a tool into the requested homes. */
export async function saveFieldSetTool(
  request: SaveFieldSetToolRequest,
): Promise<Partial<Record<ToolChestSource, string>> | null> {
  const project = store.project;
  if (!project) return null;
  if (!request.name.trim()) return null;
  const snapshot = buildFieldSetToolSnapshot(project, request.fieldSetId);
  if (!snapshot) return null;
  const created: Partial<Record<ToolChestSource, string>> = {};
  const handled = new Set<ToolChestSource>();
  for (const home of request.homes) {
    if (handled.has(home)) continue;
    handled.add(home);
    if (home === "project" && store.readOnly) continue;
    await ensureLocalReady(home);
    const now = nowIso();
    const tool = buildFieldSetTool(cloneValue(snapshot), {
      id: makeId("tool"),
      name: request.name,
      now,
    });
    if (!tool) continue;
    let createdSetId: string | undefined;
    const written = withHomeSets(home, (sets) => {
      let setId = request.setIds[home];
      if (!setId || !findToolSet(sets, setId)) {
        const set = createToolSet(
          { id: makeId("toolset"), name: request.newSetName ?? request.name, now },
          sets.length,
        );
        upsertToolSet(sets, set);
        setId = set.id;
        createdSetId = set.id;
      }
      return addToolToSet(sets, setId, tool, now);
    });
    if (!written.ok) {
      reportToolChestWriteFailure(written.reason);
      continue;
    }
    if (written.value) {
      created[home] = tool.id;
      if (createdSetId) selectToolChestSet({ kind: "set", source: home, setId: createdSetId });
    }
  }
  return Object.keys(created).length ? created : null;
}

/** Preview for the current project; null when there is no project or tool. */
export function previewFieldSetToolForProject(
  tool: ToolChestTool,
  conflictChoices: Readonly<Record<string, FieldApplyConflictChoice>> = {},
): FieldSetToolApplyPreview | null {
  const project = store.project;
  if (!project || tool.type !== "fieldSet" || tool.mode !== "apply") return null;
  return previewFieldSetToolApply(project, tool.payload?.fieldSet, { conflictChoices });
}

export type FieldSetApplyFailure = "viewOnly" | "blocked" | "unsupported";

export interface FieldSetApplyOutcome {
  applied: boolean;
  changed: boolean;
  failure?: FieldSetApplyFailure;
}

/**
 * Applies a field-set tool's confirmed snapshot in one store mutation (one
 * undo step). Refused in view-only mode; unresolved conflicts, an invalid
 * snapshot or the 500-field project cap leave the project untouched.
 */
export function applyFieldSetToolToProject(
  tool: ToolChestTool,
  conflictChoices: Readonly<Record<string, FieldApplyConflictChoice>> = {},
): FieldSetApplyOutcome {
  if (!store.project) return { applied: false, changed: false, failure: "unsupported" };
  if (store.readOnly) {
    toast(t("viewOnly.disabled"), "warning");
    return { applied: false, changed: false, failure: "viewOnly" };
  }
  if (tool.type !== "fieldSet" || tool.mode !== "apply") {
    return { applied: false, changed: false, failure: "unsupported" };
  }
  let executed: FieldSetToolExecuteResult | undefined;
  const wrote = store.mutateIfChanged((project) => {
    executed = executeFieldSetToolApply(project, tool.payload?.fieldSet, { conflictChoices });
    return executed.applied && executed.changed;
  }, "change");
  if (!executed?.applied) {
    toast(t("toolChest.fieldSet.cannotApply"), "warning");
    return { applied: false, changed: false, failure: "blocked" };
  }
  toast(
    t(wrote ? "toolChest.fieldSet.applied" : "toolChest.fieldSet.appliedNothing"),
    wrote ? "success" : "info",
  );
  return { applied: true, changed: wrote };
}
