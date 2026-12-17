import { t } from "../../i18n";
import { makeId } from "../../model/ids";
import type { ToolSet } from "../../model/types";
import { pickToolsFile, saveTextFile } from "../../io/platform";
import { sourceDocumentPaths } from "../../io/projectFile";
import { store } from "../../state/store";
import { showModal } from "../../ui/dialogs";
import { el } from "../../ui/dom";
import { toast } from "../../ui/toast";
import {
  copySetPlan,
  findCopyConflict,
  resolveConflictName,
  type CopyConflictChoice,
} from "./model/copyPlan";
import type { ToolChestSource } from "./model/sourceFilter";
import { parseToolsFile, serializeToolsFile, suggestedToolsFileName } from "./io/toolsFile";
import { nowIso, reportToolChestWriteFailure, setsForHome, withHomeSets } from "./state";

/**
 * Per-set `.gridscalr-tools` export/import and the package recipient prompt.
 * Export writes a file without touching the source set; import reads the
 * source read-only and copies into the chosen home. Nothing is imported
 * automatically from a project package.
 */

function homeLabel(home: ToolChestSource): string {
  return t(home === "project" ? "toolChest.sources.project" : "toolChest.sources.local");
}

/* ---------------- Export / import ---------------- */

function strippedForExport(set: ToolSet): { set: ToolSet; skipped: number } {
  const copy = structuredClone(set) as ToolSet;
  const before = copy.tools.length;
  copy.tools = copy.tools.filter((tool) => tool.type !== "templateRef");
  return { set: copy, skipped: before - copy.tools.length };
}

export async function exportSetFlow(home: ToolChestSource, setId: string): Promise<boolean> {
  const source = setsForHome(home).find((set) => set.id === setId);
  if (!source) return false;
  const { set, skipped } = strippedForExport(source);
  const text = await serializeToolsFile([set], {
    exportedWith: __APP_VERSION__,
    exportedAt: nowIso(),
    sourceHome: home,
  });
  const body = el("div", "form-stack");
  body.append(el("p", "modal-message", t("toolChest.exportCreated", { source: homeLabel(home) })));
  body.append(
    el(
      "p",
      "modal-message",
      t("toolChest.packageSetLine", {
        name: set.name,
        count: t("toolChest.toolCount", { count: set.tools.length }),
        size: `${Math.max(1, Math.round(new TextEncoder().encode(text).byteLength / 1024))} kB`,
      }),
    ),
  );
  const parsedPreview = await parseToolsFile(text);
  if (parsedPreview?.file.manifest.checksum) {
    body.append(
      el(
        "p",
        "settings-note",
        t("toolChest.exportChecksum", {
          checksum: parsedPreview.file.manifest.checksum.slice(0, 16),
        }),
      ),
    );
  }
  if (skipped > 0) {
    body.append(el("p", "modal-message", t("toolChest.templateRefsSkipped", { count: skipped })));
  }
  const result = await showModal({
    title: t("toolChest.exportSet"),
    body,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("toolChest.exportSet"), value: "export", primary: true },
    ],
  });
  if (result !== "export") return false;
  try {
    const project = store.project;
    const forbiddenPaths = [
      ...(store.projectPath ? [store.projectPath] : []),
      ...(project ? sourceDocumentPaths(project, store.projectPath) : []),
    ];
    const path = await saveTextFile(
      text,
      suggestedToolsFileName(set.name),
      [{ name: t("platform.toolChestFilter"), extensions: ["gridscalr-tools"] }],
      { forbiddenPaths },
    );
    if (path) toast(t("toolChest.exportCreated", { source: homeLabel(home) }), "success");
    return Boolean(path);
  } catch {
    toast(t("toolChest.exportFailed"), "warning");
    return false;
  }
}

/**
 * Plans and applies an imported set list into one home in a single write, so
 * a multi-set `.gridscalr-tools` import is one project undo step (and one
 * local-library save). Conflicts inside the target home resolve against the
 * simulated target list deterministically.
 */
export function applyImportedSets(
  toHome: ToolChestSource,
  importedSets: readonly ToolSet[],
  choice: CopyConflictChoice,
  exportedAt: string,
  sourceHome: "project" | "local" = "local",
): ToolSet[] {
  if (!importedSets.length) return [];
  const working = setsForHome(toHome).map((set) => structuredClone(set));
  const plans: ToolSet[] = [];
  const now = nowIso();
  for (const imported of importedSets) {
    const plan = copySetPlan(imported, {
      fromStore: sourceHome,
      newSetId: makeId("toolset"),
      createId: (prefix) => makeId(prefix),
      now,
      exportedAt: exportedAt || undefined,
    });
    const conflict = findCopyConflict(plan.set, working);
    if (conflict) {
      if (choice === "skip") continue;
      if (choice === "replace") {
        plan.set.id = conflict.existing.id;
        plan.set.name = conflict.existing.name;
      } else {
        plan.set.name = resolveConflictName(plan.set.name, working, "copy");
      }
    }
    const replaced = working.findIndex((entry) => entry.id === plan.set.id);
    if (replaced >= 0) working[replaced] = structuredClone(plan.set);
    else working.push(structuredClone(plan.set));
    plans.push(plan.set);
  }
  if (!plans.length) return [];
  const result = withHomeSets(toHome, (sets) => {
    for (const plan of plans) {
      const index = sets.findIndex((entry) => entry.id === plan.id);
      if (index >= 0) sets[index] = plan;
      else sets.push(plan);
    }
    return plans;
  });
  if (!result.ok) {
    reportToolChestWriteFailure(result.reason);
    return [];
  }
  return result.value;
}

export async function importSetFlow(): Promise<boolean> {
  let picked;
  try {
    picked = await pickToolsFile();
  } catch {
    toast(t("toolChest.importFailed"), "warning");
    return false;
  }
  if (!picked) return false;
  const parsed = await parseToolsFile(picked.text);
  if (!parsed) {
    toast(t("toolChest.importInvalid"), "warning");
    return false;
  }
  const hasProject = Boolean(store.project) && !store.readOnly;
  const body = el("div", "form-stack");
  for (const set of parsed.file.sets) {
    body.append(
      el(
        "p",
        "modal-message",
        t("toolChest.packageSetLine", {
          name: set.name,
          count: t("toolChest.toolCount", { count: set.tools.length }),
          size: "",
        }),
      ),
    );
  }
  body.append(
    el(
      "p",
      "modal-message",
      parsed.checksumOk ? t("toolChest.importChecksumOk") : t("toolChest.importChecksumBad"),
    ),
  );
  const skippedRefs = parsed.file.sets.reduce(
    (total, set) => total + set.tools.filter((tool) => tool.type === "templateRef").length,
    0,
  );
  if (skippedRefs > 0) {
    body.append(
      el("p", "modal-message", t("toolChest.templateRefsSkipped", { count: skippedRefs })),
    );
  }
  const homeField = el("label", "field");
  const homeSelect = el("select", "select");
  homeSelect.setAttribute("aria-label", t("toolChest.setHome"));
  const projectOption = document.createElement("option");
  projectOption.value = "project";
  projectOption.textContent = t("toolChest.setHomeProject");
  projectOption.disabled = !hasProject;
  const localOption = document.createElement("option");
  localOption.value = "local";
  localOption.textContent = t("toolChest.setHomeLocal");
  homeSelect.append(projectOption, localOption);
  homeSelect.value = hasProject ? "project" : "local";
  homeField.append(el("span", "field-label", t("toolChest.setHome")), homeSelect);
  const choiceField = el("label", "field");
  const choiceSelect = el("select", "select");
  choiceSelect.setAttribute(
    "aria-label",
    t("toolChest.conflictTitle", { target: homeLabel("project") }),
  );
  for (const [value, labelKey] of [
    ["copy", "toolChest.conflictCopy"],
    ["replace", "toolChest.conflictReplace"],
    ["skip", "toolChest.conflictSkip"],
  ] as const) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = t(labelKey);
    choiceSelect.append(option);
  }
  choiceField.append(el("span", "field-label", t("toolChest.conflictChoice")), choiceSelect);
  const importNotice = el(
    "p",
    "modal-message",
    t("toolChest.importCreated", {
      target: homeSelect.value === "project" ? homeLabel("project") : homeLabel("local"),
    }),
  );
  homeSelect.addEventListener("change", () => {
    importNotice.textContent = t("toolChest.importCreated", {
      target: homeSelect.value === "project" ? homeLabel("project") : homeLabel("local"),
    });
  });
  body.append(homeField, choiceField, importNotice);

  const result = await showModal({
    title: t("toolChest.importPreviewTitle"),
    body,
    wide: true,
    actions: [
      { label: t("common.cancel"), value: "__cancel__", ghost: true },
      { label: t("toolChest.importSet"), value: "import", primary: true },
    ],
  });
  if (result !== "import") return false;
  const toHome = (homeSelect.value === "project" ? "project" : "local") as ToolChestSource;
  const choice = choiceSelect.value as CopyConflictChoice;
  const imported = applyImportedSets(
    toHome,
    parsed.file.sets,
    choice,
    parsed.file.exportedAt,
    parsed.file.sourceHome ?? "local",
  );
  if (imported.length > 0) {
    toast(t("toolChest.importCreated", { target: homeLabel(toHome) }), "success");
  }
  return imported.length > 0;
}

/* ---------------- Package recipient prompt ---------------- */

/**
 * After a package with bundled local sets is opened, the recipient chooses
 * per set: computer library, keep in project, or skip. Nothing is imported
 * automatically and the sets inside the package stay unchanged.
 */
export async function promptForPackagedToolSets(texts: readonly string[]): Promise<number> {
  let imported = 0;
  for (const text of texts) {
    const parsed = await parseToolsFile(text);
    if (!parsed) continue;
    for (const set of parsed.file.sets) {
      const body = el("div", "form-stack");
      body.append(
        el(
          "p",
          "modal-message",
          t("toolChest.packagePromptMessage", { count: parsed.file.sets.length }),
        ),
        el(
          "p",
          "modal-message",
          t("toolChest.packageSetLine", {
            name: set.name,
            count: t("toolChest.toolCount", { count: set.tools.length }),
            size: `${Math.max(1, Math.round(new TextEncoder().encode(text).byteLength / 1024))} kB`,
          }),
        ),
      );
      const result = await showModal({
        title: t("toolChest.packagePromptTitle"),
        body,
        actions: [
          { label: t("toolChest.packageSkip"), value: "skip", ghost: true },
          ...(store.project && !store.readOnly
            ? [{ label: t("toolChest.packageToProject"), value: "project" }]
            : []),
          { label: t("toolChest.packageToLocal"), value: "local", primary: true },
        ],
      });
      if (result === "local" || result === "project") {
        imported += applyImportedSets(
          result,
          [set],
          "copy",
          parsed.file.exportedAt,
          parsed.file.sourceHome ?? "local",
        ).length;
      }
    }
  }
  return imported;
}
