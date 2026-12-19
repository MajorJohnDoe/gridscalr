import { normalizeCountPresets, normalizeCountTypes } from "../../model/countTypes";
import { t } from "../../i18n";
import { makeId } from "../../model/calibration";
import { totalPageCount } from "../../model/documents";
import { validateProject } from "../../model/integrity";
import { createDefaultLayers, createProject } from "../../model/layers";
import { normalizeMarkupsViews } from "../../model/markups";
import { normalizeProjectMetadata } from "../../model/metadata";
import { SCHEMA_VERSION } from "../../model/types";
import type { PageState, Project } from "../../model/types";
import { normalizeCalibration } from "./calibration";
import { normalizeCategories } from "./categories";
import { normalizeSettings } from "./settings";
import { normalizeAssets } from "./assets";
import { normalizeFieldDefinitions, normalizeFieldSets } from "./fields";
import { normalizeLayers } from "./layers";
import { normalizeSchedules } from "./schedules";
import { migrateToSchema28 } from "./schema28";
import { migrateToSchema29 } from "./schema29";
import { migrateToSchema30 } from "./schema30";
import { migrateToSchema31 } from "./schema31";
import { migrateToSchema32 } from "./schema32";
import { migrateToSchema33 } from "./schema33";
import { migrateToSchema34 } from "./schema34";
import { normalizeTakeoffTemplates } from "./takeoffTemplates";
import { normalizeToolChest } from "./toolChest";
import { normalizeCustomSummaryCards } from "./customSummaryCards";
import { normalizeSpaces } from "./spaces";
import { migrateLayerHierarchy } from "./layerHierarchy";
import { normalizeLineTypes } from "./lineTypes";
import { normalizeDocument } from "./documents";
import { assertDerivedPdfSource, migrateDerivedPdf } from "./derivedPdf";
import { normalizeOcr } from "./ocr";
import { migrateLayers, migratePages } from "./pages";
import { migrateSourceStorage } from "./sourceStorage";
import {
  arrayLength,
  droppedCount,
  duplicateIdCount,
  LoadReportBuilder,
  objectKeyCount,
  parsedItemCount,
  rawItemCount,
} from "./report";
import type { ProjectLoadReport } from "./report";

export type { ProjectLoadReport } from "./report";

function normalizePageState(value: unknown): PageState | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const rawPage = value as {
    calibration?: unknown;
    scaleLocked?: unknown;
    name?: unknown;
    building?: unknown;
    floor?: unknown;
    ocr?: unknown;
  };
  const cal = normalizeCalibration(rawPage.calibration);
  const name = typeof rawPage.name === "string" ? rawPage.name.trim().slice(0, 80) : "";
  const building = typeof rawPage.building === "string" ? rawPage.building.trim().slice(0, 80) : "";
  const floor = typeof rawPage.floor === "string" ? rawPage.floor.trim().slice(0, 80) : "";
  const ocr = normalizeOcr(rawPage.ocr);
  if (!cal && !name && !building && !floor && !ocr) return undefined;
  const state: PageState = {};
  if (cal) {
    state.calibration = cal;
    // A lock without a scale is meaningless and is discarded.
    if (rawPage.scaleLocked === true) state.scaleLocked = true;
  }
  if (name) state.name = name;
  if (building) state.building = building;
  if (floor) state.floor = floor;
  if (ocr) state.ocr = ocr;
  return state;
}

export function parseProject(text: string): Project {
  return parseProjectWithReport(text).project;
}

export function parseProjectWithReport(text: string): {
  project: Project;
  report: ProjectLoadReport;
} {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(t("projectFile.invalidJson"));
  }
  if (typeof data !== "object" || data === null) throw new Error(t("projectFile.emptyOrInvalid"));
  const raw = data as Partial<Project> & { document?: unknown };
  if (typeof raw.schemaVersion !== "number") throw new Error(t("projectFile.noSchema"));
  if (raw.schemaVersion > SCHEMA_VERSION) {
    throw new Error(t("projectFile.newerVersion"));
  }
  // Schema 27 → 28: add the empty arrays and default summary cards, and ignore
  // fields that did not exist before schema 28. No space is created from a room
  // string and no summary role is assigned.
  const schema28 = migrateToSchema28(raw as Record<string, unknown>, raw.schemaVersion);
  // Schema 28 → 29: an empty template list and every item counted. Templates
  // or exclusion flags in pre-29 data are counted and ignored below.
  const schema29 = migrateToSchema29(raw as Record<string, unknown>, raw.schemaVersion);
  // Schema 29 → 30: no tool set or dynamic text is invented; anachronistic
  // schema-30 data in an older file is counted and ignored below.
  const schema30 = migrateToSchema30(raw as Record<string, unknown>, raw.schemaVersion);
  // Schema 30 → 31: no resource, tool or field-set snapshot is invented; a
  // schema-31-only tool type or payload field in a pre-31 file is counted and
  // ignored below because the version it names did not exist yet.
  const schema31 = migrateToSchema31(raw as Record<string, unknown>, raw.schemaVersion);
  // Schema 31 → 32: normalized SVG artwork gains optional local clip data. No
  // clip definition or reference is invented; schema-32-only clip fields in a
  // pre-32 file are counted and ignored because the version did not exist yet.
  const schema32 = migrateToSchema32(raw as Record<string, unknown>, raw.schemaVersion);
  // Schema 32 → 33: raw SVG assets/resources are additive. No rawSvg asset,
  // tool or data is invented; pre-33-only raw data in an older file is counted
  // and ignored because the version it names did not exist yet.
  const schema33 = migrateToSchema33(raw as Record<string, unknown>, raw.schemaVersion);
  // Schema 33 → 34: ordered subgroups and tool membership are additive. No
  // group or membership is invented; pre-34-only group fields are counted and
  // ignored because the version they name did not exist yet.
  const schema34 = migrateToSchema34(raw as Record<string, unknown>, raw.schemaVersion);
  const legacy = raw.document;
  const rawDocuments: unknown[] = Array.isArray(raw.documents)
    ? raw.documents
    : legacy
      ? [legacy]
      : [];
  const load = new LoadReportBuilder();
  // Normalizers report both dropped and repaired codes through one callback.
  // A `repaired*` code is a deterministic fix, not lost data, so it must not
  // inflate the dropped counts.
  const reportDrop = (code: string, count = 1): void => {
    if (code.startsWith("repaired")) load.repair(code, count);
    else load.drop(code, count);
  };
  // Schema 5 and earlier stored exactly one document. Migration wraps it in a list.
  const documents = rawDocuments.map((entry) => normalizeDocument(entry, reportDrop));
  // Schema 24 → 25: every document becomes an explicit reference. No file moves.
  migrateSourceStorage(documents, raw.schemaVersion);
  // Schema 26 → 27: a TIF keeps its embedded PDF and gains no marker. A marker
  // in older data is ignored, because the version it names did not exist yet.
  load.repair("repairedDerivedPdf", migrateDerivedPdf(documents, raw.schemaVersion));
  assertDerivedPdfSource(documents);
  const seen = new Set<string>();
  for (const document of documents) {
    if (seen.has(document.id)) {
      document.id = makeId("doc");
      load.repair("duplicateDocumentId");
    }
    seen.add(document.id);
  }
  load.drop("droppedDocument", droppedCount(rawDocuments.length, documents.length));
  for (const document of documents) {
    if (!document.copiedFrom) continue;
    const source = documents.find((candidate) => candidate.id === document.copiedFrom!.documentId);
    if (!source || document.copiedFrom.page > source.pageCount) {
      document.copiedFrom = undefined;
      load.drop("droppedCopiedFromTarget");
    }
  }
  const total = totalPageCount(documents);
  const supportsEmpty = raw.schemaVersion >= 24;
  if (!documents.length && !supportsEmpty) throw new Error(t("projectFile.noDocument"));
  if (total < 1 && !supportsEmpty) throw new Error(t("projectFile.noPages"));

  const projectId = typeof raw.id === "string" && raw.id ? raw.id : makeId("project");
  const duplicatePageIds = duplicateIdCount(raw.pages);
  const migration = migratePages(raw.pages, documents, projectId);
  load.repair("repairedPageId", duplicatePageIds);
  load.drop("droppedPage", droppedCount(arrayLength(raw.pages), migration.records.length));
  load.drop("droppedPageProvenance", migration.provenanceDropped);
  const pageStates = migration.states;
  for (const record of migration.records) {
    const state = normalizePageState(pageStates.get(record.id));
    record.state = state ?? {};
  }
  const pageIds = new Set(migration.records.map((record) => record.id));

  const base = createProject(documents[0], createDefaultLayers(migration.firstPageId ?? undefined));
  const categories = normalizeCategories(raw.categories, reportDrop);
  load.repair("repairedCategoryId", duplicateIdCount(raw.categories));
  const countTypes = normalizeCountTypes(raw.countTypes, reportDrop);
  const settings = normalizeSettings(raw.settings, categories, reportDrop);
  const fieldDefinitions = normalizeFieldDefinitions(raw.fieldDefinitions, reportDrop);
  load.repair("repairedFieldId", duplicateIdCount(raw.fieldDefinitions));
  const fieldSets = normalizeFieldSets(raw.fieldSets, fieldDefinitions, reportDrop);
  load.repair("repairedFieldSetId", duplicateIdCount(raw.fieldSets));
  const spaces = normalizeSpaces(raw.spaces, fieldDefinitions, pageIds, reportDrop);
  load.repair("repairedSpaceId", duplicateIdCount(raw.spaces));
  const schedules = normalizeSchedules(raw.schedules, reportDrop);
  load.repair("repairedScheduleId", duplicateIdCount(raw.schedules));
  load.drop("droppedSchedulePlacement", schema28.droppedSchedulePlacements);
  load.drop("droppedTakeoffTemplate", schema29.droppedTakeoffTemplates);
  load.drop("droppedItemTakeoffExclusion", schema29.droppedItemTakeoffExclusions);
  load.drop("droppedCustomSummaryCard", schema29.droppedCustomSummaryCards);
  load.drop("droppedToolSet", schema30.droppedToolSets);
  load.drop("droppedTool", schema30.droppedToolChestTools);
  load.drop("droppedDynamicText", schema30.droppedDynamicTexts);
  load.drop("droppedSchema31Tool", schema31.droppedPhase2Tools);
  load.drop("droppedSchema31ToolPayload", schema31.droppedPhase2ToolPayloads);
  load.drop("droppedSchema31AssetField", schema31.droppedPhase2AssetFields);
  load.drop("droppedSchema32ClipField", schema32.droppedSvgClipFields);
  load.drop("droppedSchema33RawSvgAsset", schema33.droppedRawSvgAssets);
  load.drop("droppedSchema33RawSvgData", schema33.droppedRawSvgData);
  load.drop("droppedSchema33RawSvgTool", schema33.droppedRawSvgTools);
  load.drop("droppedSchema34ToolGroup", schema34.droppedGroups);
  load.drop("droppedSchema34ToolGroupRef", schema34.droppedGroupRefs);
  const toolChest = normalizeToolChest(raw.toolChest, reportDrop);
  const takeoffTemplates = normalizeTakeoffTemplates(raw.takeoffTemplates, reportDrop);
  const customSummaryCards = normalizeCustomSummaryCards(raw.customSummaryCards, reportDrop);
  const rawDefaultCategory = (
    raw.settings as { quantity?: { defaultCategoryId?: unknown } } | undefined
  )?.quantity?.defaultCategoryId;
  if (
    typeof rawDefaultCategory === "string" &&
    rawDefaultCategory !== settings.quantity.defaultCategoryId
  ) {
    load.repair("repairedDefaultCategory");
  }
  const countPresets = normalizeCountPresets(
    raw.countPresets,
    new Set(categories.map((category) => category.id)),
    new Set(countTypes.map((countType) => countType.id)),
    settings.quantity.defaultCategoryId,
    reportDrop,
  );
  load.drop("droppedCountPreset", droppedCount(arrayLength(raw.countPresets), countPresets.length));
  load.repair("repairedCountPresetId", duplicateIdCount(raw.countPresets));
  const assets = normalizeAssets(raw.assets, reportDrop);
  load.drop("droppedAsset", droppedCount(objectKeyCount(raw.assets), Object.keys(assets).length));
  const lineTypes = normalizeLineTypes(raw.lineTypes, reportDrop);
  const markupsViews = normalizeMarkupsViews(
    raw.markupsViews,
    new Set(categories.map((category) => category.id)),
    new Set(countTypes.map((countType) => countType.id)),
    reportDrop,
  );
  load.drop("droppedMarkupsView", droppedCount(arrayLength(raw.markupsViews), markupsViews.length));
  load.repair("repairedMarkupsViewId", duplicateIdCount(raw.markupsViews));
  load.repair("repairedLayerParent", migrateLayerHierarchy(raw.layers, raw.schemaVersion));
  const migratedLayers = migrateLayers(raw.layers, migration);
  const layers = normalizeLayers(
    migratedLayers,
    new Set(categories.map((category) => category.id)),
    new Set(countTypes.map((countType) => countType.id)),
    settings.quantity.defaultCategoryId,
    new Set(Object.keys(assets)),
    pageIds,
    migration.firstPageId,
    reportDrop,
    fieldDefinitions,
  );
  load.drop("droppedItem", droppedCount(rawItemCount(raw.layers), parsedItemCount(layers)));
  const project: Project = {
    ...base,
    id: projectId,
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name : base.name,
    documents,
    settings,
    categories,
    countTypes,
    countPresets,
    lineTypes,
    fieldDefinitions,
    fieldSets,
    spaces,
    schedules,
    takeoffTemplates,
    ...(customSummaryCards.length ? { customSummaryCards } : {}),
    ...(toolChest ? { toolChest } : {}),
    assets,
    pages: migration.records,
    metadata: normalizeProjectMetadata(raw.metadata),
    reportLogoAssetId:
      typeof raw.reportLogoAssetId === "string" &&
      assets[raw.reportLogoAssetId] &&
      (assets[raw.reportLogoAssetId].mime === "image/png" ||
        assets[raw.reportLogoAssetId].mime === "image/jpeg")
        ? raw.reportLogoAssetId
        : null,
    markupsViews,
    layers,
    activeLayerId: typeof raw.activeLayerId === "string" ? raw.activeLayerId : base.activeLayerId,
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : base.createdAt,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : base.updatedAt,
  };
  if (typeof raw.reportLogoAssetId === "string" && !project.reportLogoAssetId) {
    load.repair("repairedReportLogo");
  }

  if (!project.layers.some((layer) => layer.id === project.activeLayerId)) {
    project.activeLayerId =
      project.layers.find((layer) => layer.kind === "measure")?.id ?? project.layers[0].id;
    if (typeof raw.activeLayerId === "string") load.repair("repairedActiveLayer");
  }

  const counts = load.counts();
  return {
    project,
    report: {
      warnings: [...migration.warnings],
      migratedFrom: raw.schemaVersion,
      dropped: counts.dropped,
      repaired: counts.repaired,
      issues: validateProject(project),
    },
  };
}
