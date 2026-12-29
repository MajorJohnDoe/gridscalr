import { isMeasurementKind } from "./layers";
import { derivedPdfCacheIsCurrent, isDerivedPdfCacheRef } from "./derivedPdf";
import { layerHierarchyIssues } from "./layerHierarchy";
import { isValidRawSvgAssetFields } from "./rawSvg";
import { validateSchema28 } from "./schema28Integrity";
import { validateSchema29 } from "./schema29Integrity";
import { validateSchema30 } from "./schema30Integrity";
import { validateSchema31 } from "./schema31Integrity";
import { validateSchema34 } from "./schema34Integrity";
import { isPendingPdfExcerpt } from "./documentSource";
import type { ImageAsset, MarkupItem, PageRecord, Project } from "./types";

/**
 * Shared referential-integrity rules for a project.
 *
 * The validator is pure: it never mutates, drops or rewrites data. Codes are
 * stable technical identifiers; the user-facing text is translated from the
 * code by the project-integrity feature. Messages stay lowercase technical
 * English so the i18n gate does not mistake them for interface prose.
 */

export type ProjectIssueSeverity = "error" | "warning";

export interface ProjectIssueEntity {
  kind: string;
  id?: string;
}

export interface ProjectIssue {
  severity: ProjectIssueSeverity;
  code: string;
  message: string;
  entity?: ProjectIssueEntity;
}

const SHA256_PATTERN = /^[0-9a-f]{64}$/i;

function issue(
  severity: ProjectIssueSeverity,
  code: string,
  entity?: ProjectIssueEntity,
  message = code,
): ProjectIssue {
  return entity ? { severity, code, message, entity } : { severity, code, message };
}

function isFinitePoint(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false;
  const point = value as { x?: unknown; y?: unknown };
  return (
    typeof point.x === "number" &&
    Number.isFinite(point.x) &&
    typeof point.y === "number" &&
    Number.isFinite(point.y)
  );
}

function isIsoTimestamp(value: string): boolean {
  return !Number.isNaN(Date.parse(value));
}

function checkUnique(
  issues: ProjectIssue[],
  seen: Set<string>,
  id: string,
  kind: string,
  code: string,
): void {
  if (seen.has(id)) {
    issues.push(issue("error", code, { kind, id }));
    return;
  }
  seen.add(id);
}

function validateAsset(asset: ImageAsset, key: string, issues: ProjectIssue[]): void {
  if (asset.kind === "rawSvg") {
    // Schema 33 raw SVG assets store bounded opaque raw bytes (ADR 0021) and
    // never artwork. Kind/mime pairing is checked by schema31Integrity; the
    // data-URL channel, byte size equality and intrinsic size are checked here
    // for the validated raw SVG mime only (a wrong-mime rawSvg is reported as
    // invalidAssetKind and preserved for the doctor).
    if (
      asset.mime === "image/svg+xml" &&
      !isValidRawSvgAssetFields({
        data: asset.data,
        byteSize: asset.byteSize,
        width: asset.width,
        height: asset.height,
      })
    ) {
      issues.push(issue("error", "invalidRawSvgAsset", { kind: "asset", id: key }));
    }
    return;
  }
  if (asset.mime === "image/svg+xml") {
    // Schema 31 normalized SVG assets carry artwork instead of a data URL.
    if (asset.data !== "") {
      issues.push(issue("error", "invalidSvgAssetData", { kind: "asset", id: key }));
    }
  } else {
    const prefix =
      asset.mime === "image/png" ? "data:image/png;base64," : "data:image/jpeg;base64,";
    if (asset.mime !== "image/png" && asset.mime !== "image/jpeg") {
      issues.push(issue("error", "assetInvalidMime", { kind: "asset", id: key }));
    } else if (!asset.data.startsWith(prefix) || asset.data.length <= prefix.length) {
      issues.push(issue("error", "assetMimeMismatch", { kind: "asset", id: key }));
    }
  }
  if (
    typeof asset.width !== "number" ||
    !Number.isFinite(asset.width) ||
    asset.width <= 0 ||
    typeof asset.height !== "number" ||
    !Number.isFinite(asset.height) ||
    asset.height <= 0
  ) {
    issues.push(issue("error", "assetInvalidSize", { kind: "asset", id: key }));
  }
}

function validateItemGeometry(item: MarkupItem, issues: ProjectIssue[]): void {
  if (!item.points.length || !item.points.every(isFinitePoint)) {
    issues.push(issue("error", "invalidItemGeometry", { kind: "item", id: item.id }));
    return;
  }
  if (item.kind === "polyline" && item.points.length > 500) {
    issues.push(issue("error", "invalidItemGeometry", { kind: "item", id: item.id }));
  }
  if (item.kind === "image" || item.kind === "textbox") {
    const [first, second] = item.points;
    if (!first || !second) {
      issues.push(issue("error", "invalidItemGeometry", { kind: "item", id: item.id }));
      return;
    }
    const minimum = item.kind === "image" ? 0.5 : 2;
    if (Math.abs(second.x - first.x) < minimum || Math.abs(second.y - first.y) < minimum) {
      issues.push(
        issue("error", item.kind === "image" ? "invalidImageGeometry" : "invalidTextboxGeometry", {
          kind: "item",
          id: item.id,
        }),
      );
    }
  }
}

function validatePageProvenance(page: PageRecord, issues: ProjectIssue[]): void {
  const provenance = page.provenance;
  if (!provenance) return;
  if (
    !provenance.sourceProjectId ||
    !provenance.sourcePageId ||
    !SHA256_PATTERN.test(provenance.sourceRevisionSha256) ||
    !Number.isFinite(provenance.sourceRevisionSize) ||
    provenance.sourceRevisionSize < 0 ||
    !provenance.importedAt ||
    !isIsoTimestamp(provenance.importedAt) ||
    !provenance.appVersion
  ) {
    issues.push(issue("warning", "invalidPageProvenance", { kind: "page", id: page.id }));
  }
}

/**
 * Validates every persistent reference and identity in a project.
 *
 * Zero documents and zero pages are valid from schema 24 onward. The checks do
 * not require every document to own a page: superseded documents and managed
 * sources with no remaining pages are valid.
 */
export function validateProject(project: Project): ProjectIssue[] {
  const issues: ProjectIssue[] = [];
  const documentIds = new Set<string>();
  const pageIds = new Set<string>();
  const layerIds = new Set<string>();
  const itemIds = new Set<string>();
  const categoryIds = new Set<string>();
  const countTypeIds = new Set<string>();
  const lineTypeIds = new Set<string>();
  const presetIds = new Set<string>();
  const viewIds = new Set<string>();

  for (const document of project.documents) {
    checkUnique(issues, documentIds, document.id, "document", "duplicateDocumentId");
    if (!Number.isInteger(document.pageCount) || document.pageCount < 1) {
      issues.push(
        issue("error", "invalidDocumentPageCount", { kind: "document", id: document.id }),
      );
    }
    if (
      document.storage !== undefined &&
      document.storage !== "reference" &&
      document.storage !== "managed"
    ) {
      issues.push(
        issue("warning", "invalidDocumentStorage", { kind: "document", id: document.id }),
      );
    }
    if (document.storage === "managed" && document.kind === "pdf" && !document.relativePath) {
      issues.push(
        issue("error", "managedSourceMissingRelativePath", { kind: "document", id: document.id }),
      );
    }
    if (document.originalSha256 !== undefined && !SHA256_PATTERN.test(document.originalSha256)) {
      issues.push(
        issue("warning", "invalidOriginalSourceHash", { kind: "document", id: document.id }),
      );
    }
    if (document.kind === "pdf" && document.embeddedPdf && !isPendingPdfExcerpt(document)) {
      issues.push(
        issue("warning", "embeddedExcerptWithPath", { kind: "document", id: document.id }),
      );
    }
    if (document.kind === "tiff") {
      // A cache marker is a promise about a file, never a source of truth. A
      // stale or malformed marker is reported and then rebuilt; it is never
      // dropped here and never trusted.
      if (!document.embeddedPdf && !document.derivedPdf) {
        issues.push(
          issue("error", "tiffDocumentWithoutDerivedPdf", { kind: "document", id: document.id }),
        );
      }
      if (document.derivedPdf && !isDerivedPdfCacheRef(document.derivedPdf)) {
        issues.push(
          issue("warning", "invalidDerivedPdfCache", { kind: "document", id: document.id }),
        );
      } else if (
        document.derivedPdf &&
        !derivedPdfCacheIsCurrent(document.derivedPdf, {
          sourceSha256: document.sha256,
          pageCount: document.pageCount,
        })
      ) {
        issues.push(
          issue("warning", "derivedPdfCacheStale", { kind: "document", id: document.id }),
        );
      }
    }
    for (const excluded of document.excludedPages ?? []) {
      if (!Number.isInteger(excluded) || excluded < 1 || excluded > document.pageCount) {
        issues.push(issue("warning", "invalidExcludedPage", { kind: "document", id: document.id }));
      }
    }
    if (document.copiedFrom) {
      const source = project.documents.find(
        (entry) => entry.id === document.copiedFrom?.documentId,
      );
      if (!source) {
        issues.push(
          issue("warning", "missingCopiedFromDocument", { kind: "document", id: document.id }),
        );
      } else if (
        !Number.isInteger(document.copiedFrom.page) ||
        document.copiedFrom.page < 1 ||
        document.copiedFrom.page > source.pageCount
      ) {
        issues.push(
          issue("warning", "invalidCopiedFromPage", { kind: "document", id: document.id }),
        );
      }
    }
  }

  for (const page of project.pages) {
    checkUnique(issues, pageIds, page.id, "page", "duplicatePageId");
    const document = project.documents.find((entry) => entry.id === page.documentId);
    if (!document) {
      issues.push(issue("error", "missingPageDocument", { kind: "page", id: page.id }));
    } else if (
      !Number.isInteger(page.localPage) ||
      page.localPage < 1 ||
      page.localPage > document.pageCount
    ) {
      issues.push(issue("error", "pageLocalPageOutOfRange", { kind: "page", id: page.id }));
    }
    const ocr = page.state?.ocr;
    if (ocr) {
      if (document && ocr.documentSha256 !== document.sha256) {
        issues.push(issue("warning", "ocrDocumentMismatch", { kind: "page", id: page.id }));
      }
      if (
        !Number.isInteger(ocr.sourcePage) ||
        ocr.sourcePage < 1 ||
        ocr.sourcePage !== page.localPage
      ) {
        issues.push(issue("warning", "ocrSourcePageMismatch", { kind: "page", id: page.id }));
      }
    }
    validatePageProvenance(page, issues);
  }

  for (const category of project.categories) {
    checkUnique(issues, categoryIds, category.id, "category", "duplicateCategoryId");
  }
  for (const countType of project.countTypes) {
    checkUnique(issues, countTypeIds, countType.id, "countType", "duplicateCountTypeId");
  }
  for (const lineType of project.lineTypes) {
    checkUnique(issues, lineTypeIds, lineType.id, "lineType", "duplicateLineTypeId");
  }
  if (!categoryIds.has(project.settings.quantity.defaultCategoryId)) {
    issues.push(
      issue("error", "missingDefaultCategory", {
        kind: "settings",
        id: "quantity.defaultCategoryId",
      }),
    );
  }

  for (const layer of project.layers) {
    checkUnique(issues, layerIds, layer.id, "layer", "duplicateLayerId");
    if (layer.kind !== "measure" && layer.kind !== "draw") {
      issues.push(issue("error", "invalidLayerKind", { kind: "layer", id: layer.id }));
    }
    if (
      layer.parentId !== undefined &&
      (typeof layer.parentId !== "string" || !layer.parentId.trim())
    ) {
      issues.push(issue("error", "invalidLayerParent", { kind: "layer", id: layer.id }));
    }
    if (layer.homePageId && !pageIds.has(layer.homePageId)) {
      issues.push(issue("error", "missingLayerHomePage", { kind: "layer", id: layer.id }));
    }
    for (const key of Object.keys(layer.pageState ?? {})) {
      if (!pageIds.has(key)) {
        issues.push(issue("error", "missingLayerPageState", { kind: "layer", id: layer.id }));
      }
    }
    for (const item of layer.items) {
      checkUnique(issues, itemIds, item.id, "item", "duplicateItemId");
      if (!pageIds.has(item.pageId)) {
        issues.push(issue("error", "missingItemPage", { kind: "item", id: item.id }));
      }
      if (layer.kind === "measure" ? !isMeasurementKind(item.kind) : isMeasurementKind(item.kind)) {
        issues.push(issue("error", "itemLayerKindMismatch", { kind: "item", id: item.id }));
      }
      if (isMeasurementKind(item.kind)) {
        if (!item.categoryId || !categoryIds.has(item.categoryId)) {
          issues.push(issue("error", "missingItemCategory", { kind: "item", id: item.id }));
        }
        if (item.kind === "count" && (!item.countType || !countTypeIds.has(item.countType))) {
          issues.push(issue("error", "missingItemCountType", { kind: "item", id: item.id }));
        }
        if (item.lineTypeId && !lineTypeIds.has(item.lineTypeId)) {
          issues.push(issue("error", "missingItemLineType", { kind: "item", id: item.id }));
        }
      } else if (item.categoryId) {
        issues.push(issue("warning", "unexpectedItemCategory", { kind: "item", id: item.id }));
      }
      if (item.kind === "polyline" && item.lineTypeId && !lineTypeIds.has(item.lineTypeId)) {
        issues.push(issue("error", "missingItemLineType", { kind: "item", id: item.id }));
      }
      if (item.kind === "image") {
        const assetId = item.image?.assetId;
        const asset = assetId ? project.assets[assetId] : undefined;
        if (!asset) {
          issues.push(issue("error", "missingImageAsset", { kind: "item", id: item.id }));
        } else if (
          (asset.kind === "svg" || asset.kind === "rawSvg" || asset.mime === "image/svg+xml") &&
          item.image?.mode === "background"
        ) {
          // Reported, never silently rewritten: rendering always treats an SVG
          // image item as annotation/draw-layer content (ADR 0020).
          issues.push(issue("warning", "invalidSvgImageMode", { kind: "item", id: item.id }));
        }
      }
      validateItemGeometry(item, issues);
    }
  }

  if (!layerIds.has(project.activeLayerId)) {
    issues.push(
      issue("error", "missingActiveLayer", { kind: "settings", id: project.activeLayerId }),
    );
  } else {
    const active = project.layers.find((layer) => layer.id === project.activeLayerId);
    if (active && active.kind !== "measure" && active.kind !== "draw") {
      issues.push(issue("error", "invalidActiveLayerKind", { kind: "layer", id: active.id }));
    }
  }

  // A hierarchy reference is reported and preserved. The validator never
  // reparents or removes a layer to fix a missing parent or a cycle.
  for (const hierarchyIssue of layerHierarchyIssues(project.layers)) {
    issues.push(issue("error", hierarchyIssue.code, { kind: "layer", id: hierarchyIssue.layerId }));
  }

  for (const [key, asset] of Object.entries(project.assets)) {
    validateAsset(asset, key, issues);
  }
  if (project.reportLogoAssetId) {
    const asset = project.assets[project.reportLogoAssetId];
    if (!asset) {
      issues.push(
        issue("warning", "missingReportLogo", { kind: "asset", id: project.reportLogoAssetId }),
      );
    } else if (asset.mime !== "image/png" && asset.mime !== "image/jpeg") {
      issues.push(
        issue("warning", "invalidReportLogoMime", { kind: "asset", id: project.reportLogoAssetId }),
      );
    }
  }

  for (const preset of project.countPresets) {
    checkUnique(issues, presetIds, preset.id, "countPreset", "duplicateCountPresetId");
    if (!categoryIds.has(preset.categoryId)) {
      issues.push(
        issue("error", "missingCountPresetCategory", { kind: "countPreset", id: preset.id }),
      );
    }
    if (!countTypeIds.has(preset.countType)) {
      issues.push(issue("error", "missingCountPresetType", { kind: "countPreset", id: preset.id }));
    }
  }

  for (const view of project.markupsViews) {
    checkUnique(issues, viewIds, view.id, "markupsView", "duplicateMarkupsViewId");
    if (view.categoryId && !categoryIds.has(view.categoryId)) {
      issues.push(
        issue("warning", "missingMarkupsViewCategory", { kind: "markupsView", id: view.id }),
      );
    }
    if (view.countType && !countTypeIds.has(view.countType)) {
      issues.push(
        issue("warning", "missingMarkupsViewCountType", { kind: "markupsView", id: view.id }),
      );
    }
  }

  issues.push(...validateSchema28(project));
  issues.push(...validateSchema29(project));
  issues.push(...validateSchema30(project));
  issues.push(...validateSchema31(project));
  issues.push(...validateSchema34(project));
  return issues;
}

export interface ProjectShape {
  documents: number;
  pages: number;
  layers: number;
  items: number;
  assets: number;
  categories: number;
  countTypes: number;
  lineTypes: number;
  countPresets: number;
  markupsViews: number;
  fieldDefinitions: number;
  fieldSets: number;
  spaces: number;
  schedules: number;
  takeoffTemplates: number;
  customSummaryCards: number;
  toolChestSets: number;
  toolChestTools: number;
  toolChestGroups: number;
  dynamicTexts: number;
  customValues: number;
}

export function projectShape(project: Project): ProjectShape {
  const items = project.layers.flatMap((layer) => layer.items);
  return {
    documents: project.documents.length,
    pages: project.pages.length,
    layers: project.layers.length,
    items: items.length,
    assets: Object.keys(project.assets).length,
    categories: project.categories.length,
    countTypes: project.countTypes.length,
    lineTypes: project.lineTypes.length,
    countPresets: project.countPresets.length,
    markupsViews: project.markupsViews.length,
    fieldDefinitions: project.fieldDefinitions.length,
    fieldSets: project.fieldSets.length,
    spaces: project.spaces.length,
    schedules: project.schedules.length,
    takeoffTemplates: (project.takeoffTemplates ?? []).length,
    customSummaryCards: (project.customSummaryCards ?? []).length,
    toolChestSets: (project.toolChest?.sets ?? []).length,
    toolChestTools: (project.toolChest?.sets ?? []).reduce(
      (total, set) => total + (set.tools?.length ?? 0),
      0,
    ),
    toolChestGroups: (project.toolChest?.sets ?? []).reduce(
      (total, set) => total + (Array.isArray(set.groups) ? set.groups.length : 0),
      0,
    ),
    dynamicTexts: items.filter((item) => item.dynamicText !== undefined).length,
    customValues:
      items.reduce((total, item) => total + Object.keys(item.custom ?? {}).length, 0) +
      project.spaces.reduce((total, space) => total + Object.keys(space.custom ?? {}).length, 0),
  };
}

/**
 * Compares entity counts across a serialize → parse round trip. A difference
 * means normalization discarded user data, which must block a save rather than
 * silently write a smaller project.
 */
export function compareProjectShape(expected: Project, parsed: Project): ProjectIssue[] {
  const before = projectShape(expected);
  const after = projectShape(parsed);
  const issues: ProjectIssue[] = [];
  for (const key of Object.keys(before) as (keyof ProjectShape)[]) {
    if (before[key] !== after[key]) {
      issues.push(
        issue(
          "error",
          `roundTrip${key.charAt(0).toUpperCase()}${key.slice(1)}`,
          { kind: "project" },
          `round trip ${key} count ${before[key]} -> ${after[key]}`,
        ),
      );
    }
  }
  return issues;
}
