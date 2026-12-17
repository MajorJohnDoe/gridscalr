import { readFileText, joinPath } from "../../io/platform";
import { bytesToBase64 } from "../../io/base64";
import {
  collectSetAssetHashes,
  getLocalLibraryResources,
  getLocalToolSets,
  resourceApproxPayloadBytes,
  resourcesForHashes,
  serializeToolsFile,
  suggestedToolsFileName,
  toolSetApproxBytes,
  toolSetForExport,
} from "../toolChest";
import type { PackageDataRequest } from "./ipc";
import { uniqueArchiveName, type PackageManifest, type PackageOptions } from "./model";

/**
 * Optional Verktygslådan local sets in a project package (ADR 0018 §7):
 * off unless ticked in the package dialog, written as per-set
 * `.gridscalr-tools` files with template references stripped, and read back
 * for the recipient prompt without changing the source package.
 */

function selectedLocalToolSets(options: PackageOptions) {
  if (!options.includeLocalToolSets || !options.localToolSetIds?.length) return [];
  const wanted = new Set(options.localToolSetIds);
  return getLocalToolSets().filter((set) => wanted.has(set.id));
}

/** Export bytes for one local set, including its referenced v2 resources once. */
export function localSetExportSize(set: ReturnType<typeof toolSetForExport>["set"]): number {
  const summary = toolSetForExport(set);
  const resources = resourcesForHashes(
    collectSetAssetHashes(summary.set),
    getLocalLibraryResources(),
  );
  return (
    toolSetApproxBytes(summary.set) +
    resources.reduce((total, resource) => total + resourceApproxPayloadBytes(resource), 0)
  );
}

/** What each local set will actually contribute to a package. */
export interface LocalToolSetPackageSummary {
  id: string;
  name: string;
  toolCount: number;
  sizeBytes: number;
  skippedTemplateRefs: number;
}

export function localToolSetOptions(): LocalToolSetPackageSummary[] {
  return getLocalToolSets().map((set) => {
    const summary = toolSetForExport(set);
    return {
      id: set.id,
      name: set.name,
      toolCount: summary.toolCount,
      sizeBytes: localSetExportSize(set),
      skippedTemplateRefs: summary.skippedTemplateRefs,
    };
  });
}

export function localToolSetBytes(options: PackageOptions): number {
  return selectedLocalToolSets(options).reduce((total, set) => total + localSetExportSize(set), 0);
}

export async function buildToolSetExports(options: PackageOptions): Promise<PackageDataRequest[]> {
  const additions: PackageDataRequest[] = [];
  const usedPaths = new Set<string>();
  for (const set of selectedLocalToolSets(options)) {
    const stripped = toolSetForExport(set).set;
    const resources = resourcesForHashes(
      collectSetAssetHashes(stripped),
      getLocalLibraryResources(),
    );
    const text = await serializeToolsFile([stripped], {
      exportedWith: __APP_VERSION__,
      exportedAt: new Date().toISOString(),
      sourceHome: "local",
      resources,
    });
    // Package archives allow exactly one leaf under `exports/` (Rust
    // `validate_archive_name` and the TS manifest validator both reject a
    // nested folder), so tool sets use a flat `exports/tool-<name>` entry.
    const base = suggestedToolsFileName(set.name).replace(/\.gridscalr-tools$/, "");
    const leaf = uniqueArchiveName(`tool-${base}`, ".gridscalr-tools", usedPaths, "Toolset");
    const archivePath = `exports/${leaf}`;
    additions.push({
      archivePath,
      kind: "tool-set",
      dataBase64: bytesToBase64(new TextEncoder().encode(text)),
    });
  }
  return additions;
}

/** Reads the optional tool-set files from an extracted package folder. */
export async function packagedToolSetTexts(
  manifest: PackageManifest,
  extractedTo: string,
): Promise<string[]> {
  const texts: string[] = [];
  for (const file of manifest.exports) {
    if (file.kind !== "tool-set" || !file.file.endsWith(".gridscalr-tools")) continue;
    try {
      texts.push(await readFileText(joinPath(extractedTo, file.file)));
    } catch {
      // A missing optional tool export never blocks opening the project.
    }
  }
  return texts;
}
