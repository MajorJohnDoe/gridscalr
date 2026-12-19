import type { PDFDocument, PDFImage } from "pdf-lib";
import {
  RAW_SVG_EXPORT_DPI,
  collectVisibleRawSvgItems,
  exportRasterTarget,
  planRawSvgRenderGroups,
  rawSvgExportFailureMessage,
  rawSvgRasterController,
  renderRawSvgGroups,
  type RawSvgExportFailure,
} from "../../features/rawSvgRaster";
import type { ImageAsset, Project } from "../../model/types";
import { itemIsVisible } from "../../model/layers";
import { buildLayerHierarchy } from "../../model/layerHierarchy";
import { pageIdAt } from "../../model/pages";
import { rawSvgEmbeddedImageKey } from "./items/rawSvg";
import type { ExportImages } from "./types";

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
  const plan = planRawSvgRenderGroups(items, (entry, source) =>
    exportRasterTarget(entry.widthPt, entry.heightPt, RAW_SVG_EXPORT_DPI, {
      width: source.width,
      height: source.height,
    }),
  );
  const { rendered, failures: renderFailures } = await renderRawSvgGroups(
    plan.groups,
    rawSvgRasterController,
  );
  const failures: RawSvgExportFailure[] = [...plan.failures, ...renderFailures];
  for (const { group, outcome } of rendered) {
    if (!outcome.ok) continue;
    try {
      const image = await pdf.embedPng(outcome.entry.png);
      embedded.set(rawSvgEmbeddedImageKey(group.key), image);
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
