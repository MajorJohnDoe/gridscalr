import type { ToolChestSource } from "../../model/sourceFilter";
import { addImageFilesWithDialog, openAddImageToolsFlow } from "../imageToolDialog";
import { addSvgFilesWithDialog, openAddSvgToolsFlow } from "../svgToolDialog";
import { pickToolFiles } from "../../../../io/platform";

/**
 * Manager file intake for dropped or chosen SVG/PNG/JPEG files. The existing
 * controller intake paths do all validation, limits, content-addressed dedup,
 * per-file rejection reasons and the explicit raw SVG fallback flow; this
 * module only classifies the file list and forwards the target subgroup. No
 * file is ever sent anywhere and source files are never modified.
 */

export interface ManagerFileInput {
  name: string;
  /** Browser File/Blob when the drop came through the DOM fallback. */
  file?: File | Blob;
  /** Native path when the drop came through the Tauri shell. */
  path?: string | null;
}

function normalizeInput(entry: File | ManagerFileInput): ManagerFileInput {
  if (typeof File !== "undefined" && entry instanceof File) {
    return { name: entry.name, file: entry };
  }
  if (typeof Blob !== "undefined" && entry instanceof Blob) {
    const name = "name" in entry && typeof entry.name === "string" ? entry.name : "file";
    return { name, file: entry };
  }
  return entry;
}

export function classifyToolFile(name: string, type?: string): "svg" | "image" | "other" {
  const lower = name.toLowerCase();
  const ext = lower.includes(".") ? lower.slice(lower.lastIndexOf(".")) : "";
  if (ext === ".svg" || type === "image/svg+xml") return "svg";
  if (
    ext === ".png" ||
    ext === ".jpg" ||
    ext === ".jpeg" ||
    type === "image/png" ||
    type === "image/jpeg"
  ) {
    return "image";
  }
  return "other";
}

export function filesFromDataTransfer(transfer: DataTransfer | null): File[] {
  if (!transfer) return [];
  const files: File[] = [];
  if (transfer.files && transfer.files.length) {
    files.push(...Array.from(transfer.files));
  }
  if (!files.length && transfer.items) {
    for (const item of Array.from(transfer.items)) {
      if (item.kind !== "file") continue;
      const file = item.getAsFile();
      if (file) files.push(file);
    }
  }
  return files;
}

/** Runs the existing SVG and image intake paths for a dropped/chosen batch. */
export async function addManagerFiles(
  home: ToolChestSource,
  setId: string,
  files: readonly (File | ManagerFileInput)[],
  groupId?: string,
): Promise<boolean> {
  if (!files.length) return false;
  const svg: ManagerFileInput[] = [];
  const images: ManagerFileInput[] = [];
  const others: ManagerFileInput[] = [];
  for (const raw of files) {
    const file = normalizeInput(raw);
    const type =
      file.file && "type" in file.file && typeof file.file.type === "string"
        ? file.file.type
        : undefined;
    const kind = classifyToolFile(file.name, type);
    const entry: ManagerFileInput = { ...file, name: file.name || "file" };
    if (kind === "svg") svg.push(entry);
    else if (kind === "image") images.push(entry);
    else others.push(entry);
  }
  let changed = false;
  if (svg.length) {
    changed = (await addSvgFilesWithDialog(home, setId, svg, { groupId })) || changed;
  }
  // Unknown files travel through the image intake path so the existing
  // localized "not a PNG or JPEG" rejection is reported with the batch.
  const imageBatch = [...images, ...others];
  if (imageBatch.length) {
    changed = (await addImageFilesWithDialog(home, setId, imageBatch, { groupId })) || changed;
  }
  return changed;
}

export async function chooseToolFiles(
  home: ToolChestSource,
  setId: string,
  kind: "svg" | "image" | "any",
  groupId?: string,
): Promise<boolean> {
  if (kind === "svg") return openAddSvgToolsFlow(home, setId, groupId);
  if (kind === "image") return openAddImageToolsFlow(home, setId, groupId);
  let files: File[];
  try {
    files = await pickToolFiles();
  } catch {
    return false;
  }
  if (!files.length) return false;
  return addManagerFiles(home, setId, files, groupId);
}
