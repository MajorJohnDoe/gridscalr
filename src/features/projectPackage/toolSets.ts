import { readFileText, joinPath } from "../../io/platform";
import { bytesToBase64 } from "../../io/base64";
import {
  getLocalToolSets,
  serializeToolsFile,
  suggestedToolsFileName,
  toolSetApproxBytes,
} from "../toolChest";
import type { PackageDataRequest } from "./ipc";
import type { PackageManifest, PackageOptions } from "./model";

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

export function localToolSetBytes(options: PackageOptions): number {
  return selectedLocalToolSets(options).reduce((total, set) => total + toolSetApproxBytes(set), 0);
}

export async function buildToolSetExports(options: PackageOptions): Promise<PackageDataRequest[]> {
  const additions: PackageDataRequest[] = [];
  const usedPaths = new Set<string>();
  for (const set of selectedLocalToolSets(options)) {
    const stripped = structuredClone(set);
    stripped.tools = stripped.tools.filter((tool) => tool.type !== "templateRef");
    const text = await serializeToolsFile([stripped], {
      exportedWith: __APP_VERSION__,
      exportedAt: new Date().toISOString(),
      sourceHome: "local",
    });
    const fileName = suggestedToolsFileName(set.name);
    let archivePath = `exports/tools/${fileName}`;
    let suffix = 2;
    while (usedPaths.has(archivePath.toLowerCase())) {
      const stem = fileName.replace(/\.gridscalr-tools$/, "");
      archivePath = `exports/tools/${stem}-${suffix}.gridscalr-tools`;
      suffix += 1;
    }
    usedPaths.add(archivePath.toLowerCase());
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
