import { t } from "../../i18n";
import type { ToolSet } from "../../model/types";
import { formatBytes, pickToolsFile, saveTextFile, type PickedToolsFile } from "../../io/platform";
import { sourceDocumentPaths } from "../../io/projectFile";
import { store } from "../../state/store";
import { showModal } from "../../ui/dialogs";
import { el } from "../../ui/dom";
import { toast } from "../../ui/toast";
import type { CopyConflictChoice } from "./model/copyPlan";
import type { ToolChestSource } from "./model/sourceFilter";
import { parseToolsFile, serializeToolsFile, suggestedToolsFileName } from "./io/toolsFile";
import {
  applyImportedSets,
  importedResourceSummary,
  resourcePreviewSummary,
  resourcesForExport,
} from "./flowsResources";
import { nowIso, setsForHome } from "./state";

export { applyImportedSets } from "./flowsResources";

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

function exportErrorMessage(error: unknown): string {
  const code = error instanceof Error ? error.message : "";
  if (code === "missingToolResource") return t("toolChest.exportMissingResource");
  if (code === "toolsFileTooLarge") return t("toolChest.exportTooLarge");
  return t("toolChest.exportFailed");
}

export async function exportSetFlow(home: ToolChestSource, setId: string): Promise<boolean> {
  const source = setsForHome(home).find((set) => set.id === setId);
  if (!source) return false;
  const { set, skipped } = strippedForExport(source);
  const resources = resourcesForExport(home, set);
  let text: string;
  try {
    text = await serializeToolsFile([set], {
      exportedWith: __APP_VERSION__,
      exportedAt: nowIso(),
      sourceHome: home,
      resources,
    });
  } catch (error) {
    toast(exportErrorMessage(error), "warning");
    return false;
  }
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
  const resourceSummary = resourcePreviewSummary(set, resources);
  if (resourceSummary.count > 0) {
    body.append(
      el(
        "p",
        "settings-note",
        t("toolChest.exportResources", {
          count: resourceSummary.count,
          size: formatBytes(resourceSummary.bytes),
        }),
      ),
    );
  }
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

export interface ImportSetFlowOptions {
  /** Pre-parsed file content (for example a dropped `.gridscalr-tools` file). */
  picked?: PickedToolsFile;
  /** Preferred target home selected in the preview; still changeable there. */
  preferredHome?: ToolChestSource;
}

export async function importSetFlow(options: ImportSetFlowOptions = {}): Promise<boolean> {
  let picked: PickedToolsFile | null = options.picked ?? null;
  if (!picked) {
    try {
      picked = await pickToolsFile();
    } catch {
      toast(t("toolChest.importFailed"), "warning");
      return false;
    }
  }
  if (!picked) return false;
  let parsed;
  try {
    parsed = await parseToolsFile(picked.text);
  } catch {
    parsed = null;
  }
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
  const resourceSummary = importedResourceSummary(parsed.resources);
  if (resourceSummary.count > 0) {
    body.append(
      el(
        "p",
        "settings-note",
        t("toolChest.importResources", {
          count: resourceSummary.count,
          size: formatBytes(resourceSummary.bytes),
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
  homeSelect.value = options.preferredHome === "local" || !hasProject ? "local" : "project";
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
    parsed.resources,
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
      const resourceSummary = resourcePreviewSummary(set, parsed.resources);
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
      if (resourceSummary.count > 0) {
        body.append(
          el(
            "p",
            "settings-note",
            t("toolChest.importResources", {
              count: resourceSummary.count,
              size: formatBytes(resourceSummary.bytes),
            }),
          ),
        );
      }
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
          parsed.resources,
        ).length;
      }
    }
  }
  return imported;
}
