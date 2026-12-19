import type { RecentEntry } from "../model/types";
import { MAX_PROJECT_BYTES, MAX_SCHEDULE_CSV_BYTES, MAX_SOURCE_BYTES } from "./limits";
import { sha256Fallback } from "./sha256";
import { assertWritablePath } from "./writeGuard";
import { t } from "../i18n";

export const isTauri =
  typeof window !== "undefined" && ("__TAURI_INTERNALS__" in window || "__TAURI__" in window);

const RECENT_KEY = "gridscalr.recent.v1";

export interface SaveOptions {
  /** Absolute paths that must never be overwritten, such as source drawings. */
  forbiddenPaths?: readonly string[];
}

async function tauriInvoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(command, args);
}

function browserFilePicker(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.querySelector<HTMLInputElement>("#browser-file-input");
    if (!input) {
      resolve(null);
      return;
    }
    input.value = "";
    input.multiple = false;
    input.accept = accept;
    const cleanup = () => {
      input.removeEventListener("change", onChange);
      input.removeEventListener("cancel", onCancel);
    };
    const onChange = () => {
      const file = input.files?.[0] ?? null;
      cleanup();
      resolve(file);
    };
    const onCancel = () => {
      cleanup();
      resolve(null);
    };
    input.addEventListener("change", onChange, { once: true });
    input.addEventListener("cancel", onCancel, { once: true });
    input.click();
  });
}

export interface PickedPdf {
  name: string;
  path: string | null;
  bytes: Uint8Array;
}

/** Picks a drawing: PDF or a scanned TIF. */
export async function pickDrawing(): Promise<PickedPdf | null> {
  if (isTauri) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const path = await open({
      multiple: false,
      directory: false,
      filters: [
        { name: t("platform.drawingFilter"), extensions: ["pdf", "tif", "tiff"] },
        { name: "PDF", extensions: ["pdf"] },
        { name: t("platform.tiffFilter"), extensions: ["tif", "tiff"] },
      ],
    });
    if (!path || Array.isArray(path)) return null;
    const bytes = await readFileBytes(path);
    return { name: path.split(/[\\/]/).pop() ?? "Drawing.pdf", path, bytes };
  }
  const file = await browserFilePicker("application/pdf,.pdf,image/tiff,.tif,.tiff");
  if (!file) return null;
  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error(t("platform.drawingTooLarge", { size: formatBytes(MAX_SOURCE_BYTES) }));
  }
  return {
    name: file.name,
    path: null,
    bytes: new Uint8Array(await file.arrayBuffer()),
  };
}

export async function pickPdf(): Promise<PickedPdf | null> {
  if (isTauri) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const path = await open({
      multiple: false,
      directory: false,
      filters: [{ name: t("platform.pdfFilter"), extensions: ["pdf"] }],
    });
    if (!path || Array.isArray(path)) return null;
    const bytes = await readFileBytes(path);
    return { name: path.split(/[\\/]/).pop() ?? "Document.pdf", path, bytes };
  }
  const file = await browserFilePicker("application/pdf,.pdf");
  if (!file) return null;
  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error(t("platform.drawingTooLarge", { size: formatBytes(MAX_SOURCE_BYTES) }));
  }
  return {
    name: file.name,
    path: null,
    bytes: new Uint8Array(await file.arrayBuffer()),
  };
}

export interface PickedProject {
  name: string;
  path: string | null;
  text: string;
  /** SHA-256 over the raw project file bytes, for import provenance. */
  sha256: string;
  /** Raw project file size in bytes. */
  sizeBytes: number;
}

/**
 * Decodes a project file and fingerprints the exact bytes that were read.
 * Provenance uses this raw hash so it matches package and backup checksums;
 * hashing the decoded text would change with a BOM or a different read path.
 */
export async function projectFileIdentity(
  bytes: Uint8Array,
): Promise<{ text: string; sha256: string; sizeBytes: number }> {
  return {
    text: new TextDecoder().decode(bytes),
    sha256: await sha256Hex(bytes),
    sizeBytes: bytes.byteLength,
  };
}

export async function pickImage(): Promise<File | null> {
  if (isTauri) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const path = await open({
      multiple: false,
      directory: false,
      filters: [{ name: t("platform.imageFilter"), extensions: ["png", "jpg", "jpeg"] }],
    });
    if (!path || Array.isArray(path)) return null;
    const name = path.split(/[\\/]/).pop() ?? "Image.png";
    const mime = /\.png$/i.test(name) ? "image/png" : "image/jpeg";
    const bytes = await readFileBytes(path);
    return new File([new Uint8Array(bytes).buffer], name, { type: mime });
  }
  return browserFilePicker("image/png,image/jpeg,.png,.jpg,.jpeg");
}

function browserFilePickerMany(accept: string): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.querySelector<HTMLInputElement>("#browser-file-input");
    if (!input) {
      resolve([]);
      return;
    }
    input.value = "";
    input.multiple = true;
    input.accept = accept;
    const cleanup = () => {
      input.removeEventListener("change", onChange);
      input.removeEventListener("cancel", onCancel);
    };
    const onChange = () => {
      const files = [...(input.files ?? [])];
      cleanup();
      resolve(files);
    };
    const onCancel = () => {
      cleanup();
      resolve([]);
    };
    input.addEventListener("change", onChange, { once: true });
    input.addEventListener("cancel", onCancel, { once: true });
    input.click();
  });
}

/** Picks one or more PNG/JPEG files for Verktygslådan image tools. */
export async function pickImages(): Promise<File[]> {
  if (isTauri) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const chosen = await open({
      multiple: true,
      directory: false,
      filters: [{ name: t("platform.imageFilter"), extensions: ["png", "jpg", "jpeg"] }],
    });
    const paths = Array.isArray(chosen) ? chosen : chosen ? [chosen] : [];
    const files: File[] = [];
    for (const path of paths) {
      const name = path.split(/[\\/]/).pop() ?? "Image.png";
      const mime = /\.png$/i.test(name) ? "image/png" : "image/jpeg";
      const bytes = await readFileBytes(path);
      files.push(new File([new Uint8Array(bytes).buffer], name, { type: mime }));
    }
    return files;
  }
  return browserFilePickerMany("image/png,image/jpeg,.png,.jpg,.jpeg");
}

/** Picks one or more `.svg` files for Verktygslådan SVG tools. */
export async function pickSvgs(): Promise<File[]> {
  if (isTauri) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const chosen = await open({
      multiple: true,
      directory: false,
      filters: [{ name: t("platform.svgFilter"), extensions: ["svg"] }],
    });
    const paths = Array.isArray(chosen) ? chosen : chosen ? [chosen] : [];
    const files: File[] = [];
    for (const path of paths) {
      const name = path.split(/[\\/]/).pop() ?? "Artwork.svg";
      const bytes = await readFileBytes(path);
      files.push(new File([new Uint8Array(bytes).buffer], name, { type: "image/svg+xml" }));
    }
    return files;
  }
  return browserFilePickerMany("image/svg+xml,.svg");
}

/** Picks SVG, PNG or JPEG files for the Tool Chest manager file actions. */
export async function pickToolFiles(): Promise<File[]> {
  if (isTauri) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const chosen = await open({
      multiple: true,
      directory: false,
      filters: [
        {
          name: t("platform.toolFilesFilter"),
          extensions: ["svg", "png", "jpg", "jpeg"],
        },
      ],
    });
    const paths = Array.isArray(chosen) ? chosen : chosen ? [chosen] : [];
    const files: File[] = [];
    for (const path of paths) {
      const name = path.split(/[\\/]/).pop() ?? "File.png";
      const mimeName = name.toLowerCase();
      const mime = mimeName.endsWith(".svg")
        ? "image/svg+xml"
        : mimeName.endsWith(".png")
          ? "image/png"
          : "image/jpeg";
      const bytes = await readFileBytes(path);
      files.push(new File([new Uint8Array(bytes).buffer], name, { type: mime }));
    }
    return files;
  }
  return browserFilePickerMany("image/svg+xml,.svg,image/png,.png,image/jpeg,.jpg,.jpeg");
}

export async function pickProject(): Promise<PickedProject | null> {
  if (isTauri) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const path = await open({
      multiple: false,
      directory: false,
      filters: [{ name: t("platform.projectFilter"), extensions: ["gridscalr", "json"] }],
    });
    if (!path || Array.isArray(path)) return null;
    const bytes = await readFileBytes(path);
    return {
      name: path.split(/[\\/]/).pop() ?? "Project.gridscalr",
      path,
      ...(await projectFileIdentity(bytes)),
    };
  }
  const file = await browserFilePicker(".gridscalr,.json,application/json");
  if (!file) return null;
  if (file.size > MAX_PROJECT_BYTES) {
    throw new Error(t("platform.projectTooLarge", { size: formatBytes(MAX_PROJECT_BYTES) }));
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  return { name: file.name, path: null, ...(await projectFileIdentity(bytes)) };
}

export interface PickedCsv {
  name: string;
  path: string | null;
  bytes: Uint8Array;
}

/**
 * Picks one schedule CSV. The 10 MB bound is checked against the file size
 * before the bytes are read, so an oversized file is refused with a clear
 * message instead of being buffered.
 */
export async function pickCsv(): Promise<PickedCsv | null> {
  if (isTauri) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const path = await open({
      multiple: false,
      directory: false,
      filters: [{ name: t("platform.csvFilter"), extensions: ["csv"] }],
    });
    if (!path || Array.isArray(path)) return null;
    const size = await fileSize(path);
    if (size !== null && size > MAX_SCHEDULE_CSV_BYTES) {
      throw new Error(t("platform.csvTooLarge", { size: formatBytes(MAX_SCHEDULE_CSV_BYTES) }));
    }
    const bytes = await readFileBytes(path);
    if (bytes.byteLength > MAX_SCHEDULE_CSV_BYTES) {
      throw new Error(t("platform.csvTooLarge", { size: formatBytes(MAX_SCHEDULE_CSV_BYTES) }));
    }
    return { name: path.split(/[\\/]/).pop() ?? "schedule.csv", path, bytes };
  }
  const file = await browserFilePicker("text/csv,.csv");
  if (!file) return null;
  if (file.size > MAX_SCHEDULE_CSV_BYTES) {
    throw new Error(t("platform.csvTooLarge", { size: formatBytes(MAX_SCHEDULE_CSV_BYTES) }));
  }
  return { name: file.name, path: null, bytes: new Uint8Array(await file.arrayBuffer()) };
}

export interface PickedToolsFile {
  name: string;
  path: string | null;
  text: string;
}

/**
 * Picks one `.gridscalr-tools` exchange file. The 20 MB cap is checked
 * before the body is handed on; callers re-validate the parsed form.
 */
export async function pickToolsFile(): Promise<PickedToolsFile | null> {
  const maxBytes = 20 * 1024 * 1024;
  if (isTauri) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const path = await open({
      multiple: false,
      directory: false,
      filters: [{ name: t("platform.toolChestFilter"), extensions: ["gridscalr-tools", "json"] }],
    });
    if (!path || Array.isArray(path)) return null;
    const size = await fileSize(path);
    if (size !== null && size > maxBytes) {
      throw new Error(t("platform.projectTooLarge", { size: formatBytes(maxBytes) }));
    }
    const text = await readFileText(path);
    return { name: path.split(/[\\/]/).pop() ?? "tools.gridscalr-tools", path, text };
  }
  const file = await browserFilePicker(".gridscalr-tools,application/json");
  if (!file) return null;
  if (file.size > maxBytes) {
    throw new Error(t("platform.projectTooLarge", { size: formatBytes(maxBytes) }));
  }
  return { name: file.name, path: null, text: await file.text() };
}

export async function readFileBytes(path: string): Promise<Uint8Array> {
  if (!isTauri) throw new Error(t("platform.noDirectAccess"));
  const result = await tauriInvoke<ArrayBuffer | number[]>("read_binary", { path });
  if (result instanceof ArrayBuffer) return new Uint8Array(result);
  if (ArrayBuffer.isView(result)) {
    return new Uint8Array(result.buffer, result.byteOffset, result.byteLength);
  }
  if (Array.isArray(result)) return new Uint8Array(result);
  throw new Error(t("platform.unexpectedResponse"));
}

export async function readFileText(path: string): Promise<string> {
  if (!isTauri) throw new Error(t("platform.noDirectAccess"));
  return tauriInvoke<string>("read_text", { path });
}

export async function pathExists(path: string): Promise<boolean> {
  if (!isTauri) return false;
  try {
    return await tauriInvoke<boolean>("path_exists", { path });
  } catch {
    return false;
  }
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function chooseSavePath(
  filename: string,
  filters: { name: string; extensions: string[] }[],
): Promise<string | null> {
  if (!isTauri) return filename;
  const { save } = await import("@tauri-apps/plugin-dialog");
  return save({ defaultPath: filename, filters });
}

/** Picks an existing folder, such as a package extraction destination. */
export async function chooseDirectory(): Promise<string | null> {
  if (!isTauri) return null;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const path = await open({ directory: true, multiple: false });
  return path && !Array.isArray(path) ? path : null;
}

/** Picks a `.gridscalr.zip` package without reading it into the browser. */
export async function pickProjectPackage(): Promise<string | null> {
  if (!isTauri) return null;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const path = await open({
    multiple: false,
    directory: false,
    filters: [{ name: t("platform.packageFilter"), extensions: ["zip"] }],
  });
  return path && !Array.isArray(path) ? path : null;
}

/** Joins a folder and a child name with the separator used by the folder. */
export function joinPath(folder: string, name: string): string {
  const separator = folder.includes("\\") && !folder.includes("/") ? "\\" : "/";
  return `${folder.replace(/[\\/]+$/, "")}${separator}${name}`;
}

export async function writeTextFile(
  path: string,
  contents: string,
  options: SaveOptions = {},
): Promise<void> {
  assertWritablePath(path, options.forbiddenPaths ?? []);
  if (!isTauri) {
    downloadBlob(new Blob([contents], { type: "text/plain;charset=utf-8" }), path);
    return;
  }
  await tauriInvoke("write_text", {
    path,
    contents,
    protectedPaths: options.forbiddenPaths ?? [],
  });
}

export async function saveTextFile(
  contents: string,
  filename: string,
  filters: { name: string; extensions: string[] }[],
  options: SaveOptions = {},
): Promise<string | null> {
  const path = await chooseSavePath(filename, filters);
  if (!path) return null;
  assertWritablePath(path, options.forbiddenPaths ?? []);
  await writeTextFile(path, contents, options);
  return path;
}

export async function saveBinaryFile(
  bytes: Uint8Array,
  filename: string,
  filters: { name: string; extensions: string[] }[],
  mime = "application/octet-stream",
  options: SaveOptions = {},
): Promise<string | null> {
  if (isTauri) {
    const path = await chooseSavePath(filename, filters);
    if (!path) return null;
    assertWritablePath(path, options.forbiddenPaths ?? []);
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    await tauriInvoke("write_binary_base64", {
      path,
      data: btoa(binary),
      protectedPaths: options.forbiddenPaths ?? [],
    });
    return path;
  }
  assertWritablePath(filename, options.forbiddenPaths ?? []);
  downloadBlob(new Blob([new Uint8Array(bytes).buffer], { type: mime }), filename);
  return filename;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  if (globalThis.crypto?.subtle) {
    try {
      const data = new Uint8Array(bytes).buffer;
      const digest = await crypto.subtle.digest("SHA-256", data);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    } catch {
      // Web Crypto is unavailable outside a secure context in some browsers.
    }
  }
  return sha256Fallback(bytes);
}

export function getRecent(): RecentEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecentEntry[];
    return Array.isArray(parsed) ? parsed.filter((e) => e && typeof e.path === "string") : [];
  } catch {
    return [];
  }
}

export function addRecent(entry: RecentEntry): void {
  if (!entry.path) return;
  try {
    const entries = getRecent().filter((e) => e.path !== entry.path || e.kind !== entry.kind);
    entries.unshift(entry);
    localStorage.setItem(RECENT_KEY, JSON.stringify(entries.slice(0, 10)));
  } catch {
    // Recent files are a convenience only.
  }
}

export function removeRecent(path: string, kind: RecentEntry["kind"]): void {
  try {
    const entries = getRecent().filter((entry) => entry.path !== path || entry.kind !== kind);
    if (entries.length) localStorage.setItem(RECENT_KEY, JSON.stringify(entries));
    else localStorage.removeItem(RECENT_KEY);
  } catch {
    // Recent files are a convenience only.
  }
}

export function clearRecent(): void {
  try {
    localStorage.removeItem(RECENT_KEY);
  } catch {
    // Ignore.
  }
}

/** Current byte length of a source file, or null when it cannot be read. */
export async function fileSize(path: string): Promise<number | null> {
  if (!isTauri) return null;
  try {
    return await tauriInvoke<number | null>("file_size", { path });
  } catch {
    return null;
  }
}

export function basename(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
