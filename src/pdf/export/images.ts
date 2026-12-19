import type { PDFDocument, PDFImage } from "pdf-lib";
import {
  collectVisibleRawSvgItems,
  exportRasterTarget,
  normalizeRawSvgDefaultColor,
  rawSvgExportFailureMessage,
  rawSvgRasterController,
  rawSvgRasterKey,
  type RawSvgAssetSource,
  type RawSvgExportFailure,
  type RawSvgRasterTarget,
} from "../../features/rawSvgRaster";
import type { ImageAsset, Project } from "../../model/types";
import { itemIsVisible } from "../../model/layers";
import { buildLayerHierarchy } from "../../model/layerHierarchy";
import { pageIdAt } from "../../model/pages";
import { rawSvgEmbeddedImageKey } from "./items/rawSvg";
import type { ExportImages } from "./types";

interface RawSvgEmbedGroup {
  source: RawSvgAssetSource;
  target: RawSvgRasterTarget;
  color: string;
  names: string[];
}

async function embedRawSvgImages(
  pdf: PDFDocument,
  embedded: ExportImages,
  project: Project,
  selectedPages: ReadonlySet<string>,
  selectedLayers: ReadonlySet<string>,
): Promise<void> {
  const items = collectVisibleRawSvgItems(project, {
    pageIds: selectedPages,
    layerIds: selectedLayers,
  });
  if (!items.length) return;
  const failures: RawSvgExportFailure[] = [];
  const groups = new Map<string, RawSvgEmbedGroup>();
  for (const entry of items) {
    if (!entry.source) {
      failures.push({ name: entry.name, code: "rawSvgInvalidAsset" });
      continue;
    }
    const color = normalizeRawSvgDefaultColor(entry.defaultColor);
    if (!color) {
      failures.push({ name: entry.name, code: "svgInvalidColor" });
      continue;
    }
    const target = exportRasterTarget(entry.widthPt, entry.heightPt);
    const key = rawSvgRasterKey(
      entry.source.sha256,
      target.targetWidth,
      target.targetHeight,
      color,
    );
    if (!key) {
      failures.push({ name: entry.name, code: "svgOutputTooLarge", detail: "target" });
      continue;
    }
    const existing = groups.get(key);
    if (existing) {
      existing.names.push(entry.name);
      continue;
    }
    groups.set(key, { source: entry.source, target, color, names: [entry.name] });
  }
  const results = await Promise.all(
    [...groups.entries()].map(async ([key, group]) => ({
      key,
      group,
      outcome: await rawSvgRasterController.renderRaster({
        sha256: group.source.sha256,
        data: group.source.data,
        width: group.source.width,
        height: group.source.height,
        targetWidth: group.target.targetWidth,
        targetHeight: group.target.targetHeight,
        color: group.color,
      }),
    })),
  );
  for (const { key, group, outcome } of results) {
    if (!outcome.ok) {
      for (const name of group.names) {
        failures.push({ name, code: outcome.failure.code, detail: outcome.failure.detail });
      }
      continue;
    }
    try {
      const image = await pdf.embedPng(outcome.entry.png);
      embedded.set(rawSvgEmbeddedImageKey(key), image);
    } catch {
      for (const name of group.names) {
        failures.push({ name, code: "svgRenderFailed", detail: "embed" });
      }
    }
  }
  if (failures.length) throw new Error(rawSvgExportFailureMessage(failures));
}

export async function embedImages(
  pdf: PDFDocument,
  project: Project,
  pages: readonly number[],
  selectedLayers: ReadonlySet<string>,
): Promise<ExportImages> {
  const selectedPages = new Set(
    pages
      .map((page) => pageIdAt(project, page))
      .filter((pageId): pageId is string => Boolean(pageId)),
  );
  const embedded: ExportImages = new Map<string, PDFImage>();
  const assets = new Map<string, ImageAsset>();
  const hierarchy = buildLayerHierarchy(project.layers);
  for (const layer of project.layers) {
    if (!selectedLayers.has(layer.id)) continue;
    for (const item of layer.items) {
      if (item.kind !== "image" || !item.image || !itemIsVisible(item, layer, hierarchy)) continue;
      if (!selectedPages.has(item.pageId)) continue;
      const asset = project.assets[item.image.assetId];
      if (asset) assets.set(asset.id, asset);
    }
  }
  for (const asset of assets.values()) {
    if (
      !asset.data ||
      asset.kind === "svg" ||
      asset.kind === "rawSvg" ||
      asset.mime === "image/svg+xml"
    ) {
      continue;
    }
    try {
      embedded.set(
        asset.id,
        asset.mime === "image/png"
          ? await pdf.embedPng(asset.data)
          : await pdf.embedJpg(asset.data),
      );
    } catch {
      // A corrupt image must not abort the rest of the drawing export.
    }
  }
  await embedRawSvgImages(pdf, embedded, project, selectedPages, selectedLayers);
  return embedded;
}
