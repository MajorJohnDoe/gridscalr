import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Per-locale accessible names for the documentation capture flow.
 *
 * The capture flow drives the real UI by role and accessible name, so the
 * Swedish capture needs the exact Swedish strings the interface renders.
 * Every entry below names the i18n catalog key it comes from and the value
 * is read from that locale's catalog at runtime, so the labels cannot drift
 * from `src/i18n/locales/{en,sv}.json` silently: `tests/docsCaptureLabels.test.ts`
 * pins the mapping, and a catalog edit that renames a string breaks the
 * capture (in whichever locale) instead of producing wrong screenshots.
 *
 * Project data is not a label: demo layer names ("Measurements"), saved
 * Markups view names ("Room review", "Symbols & status"), the PDF text
 * queried by search ("Office") and the seeded field/schedule names stay in
 * the flow as literals because they are fixture data in both locales.
 */

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const catalogs = {};
for (const locale of ["en", "sv"]) {
  catalogs[locale] = JSON.parse(
    readFileSync(resolve(root, "src", "i18n", "locales", `${locale}.json`), "utf8"),
  );
}

/** Semantic capture label -> i18n message key. String fields and the source keys of regex fields. */
export const CAPTURE_LABEL_KEYS = {
  preferencesMenuItem: "menu.settings.preferences",
  preferencesDialog: "preferences.title",
  themeLabel: "preferences.theme",
  viewMenu: "menu.view",
  fileMenu: "menu.file",
  exportGroup: "menu.file.exportGroup",
  exportDrawingMenuItem: "menu.file.exportDrawing",
  importGroup: "menu.file.importGroup",
  importImageMenuItem: "menu.file.importImage",
  compareGroup: "menu.file.compareGroup",
  compareRevisionMenuItem: "menu.file.compareRevision",
  layersButton: "shell.layers",
  pagesButton: "shell.pages",
  newMeasurementOptions: "measureOptions.title",
  takeoffSettingsMenuItem: "menu.view.takeoffSettings",
  takeoffSettingsDialog: "takeoffSettings.title",
  newObjectName: "takeoffSettings.objects.newName",
  objectType: "takeoffSettings.objects.kind",
  addObject: "takeoffSettings.objects.add",
  countTypeName: "countTypeUi.nameAria",
  filterQuantitiesByPage: "quantity.filterPage",
  packageDialog: "package.optionsTitle",
  markupsView: "markups.view",
  columnsButton: "markups.columns",
  countTypeColumn: "markups.column.countType",
  applyButton: "common.apply",
  groupMarkups: "markups.group",
  discardChanges: "markups.discardChanges",
  hideProperties: "inspector.hideProperties",
  showProperties: "shell.showProperties",
  closeComparison: "compare.close",
  searchDrawingText: "search.aria",
  closeSearch: "search.close",
  knownLength: "dialogs.calibration.knownLength",
  legend: "dialogs.export.legend",
  preferencesData: "preferences.data",
  openRecoveryCenter: "preferences.data.reviewRecovery",
  recoveryCenterDialog: "recoveryCenter.title",
  recoveryCenterButton: "welcome.restore",
  restoreSelected: "recoveryCenter.restoreSelected",
  statusChip: "statusOverview.open",
  helpWorkflowsTab: "help.workflows",
  helpSearch: "help.searchAria",
  fieldsHeading: "fields.listTitle",
  applyFieldSet: "fields.applySet",
  editTakeoffTableButton: "schedules.editSchedule",
  editTakeoffTableDialog: "schedules.builder.titleEdit",
  createTakeoffTable: "schedules.preview.create",
  manageFields: "fields.manage",
  customFieldsDialog: "fields.dialogTitle",
  spacesMenuItem: "menu.view.spaces",
  spacesDialog: "spaces.dialogTitle",
  closeMarkupsList: "markups.closeList",
  filterMarkupsByType: "markups.filterType",
  importCsvButton: "schedulesCsv.import",
  importCsvDialog: "schedulesCsv.title",
  expandLayer: "layer.expandLayer",
  collapseLayer: "layer.collapseLayer",
  saveSelectionAsTool: "toolChest.saveSelectionAsTool",
  selectionSaveDialog: "toolChest.selection.saveTitle",
  fileMaintenanceGroup: "menu.file.maintenanceGroup",
  projectDoctorMenuItem: "menu.file.projectDoctor",
  projectDoctorDialog: "projectIntegrity.doctor.title",
  helpMenu: "menu.help",
  diagnosticsGroup: "menu.help.diagnosticsGroup",
  reportProblemMenuItem: "menu.help.report",
  reportProblemDialog: "diagnostics.title",
};

export const CAPTURE_LOCALES = Object.keys(catalogs);

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Resolves every accessible name the capture flow and the harness helpers it
 * uses need, for one locale. Throws on an unsupported locale or a missing
 * catalog key so a capture never runs with a guessed translation.
 */
export function captureLabels(locale = "en") {
  const catalog = catalogs[locale];
  if (!catalog) {
    throw new Error(
      `Unsupported docs capture locale "${locale}". Supported: ${CAPTURE_LOCALES.join(", ")}.`,
    );
  }
  const t = (key) => {
    const value = catalog[key];
    if (typeof value !== "string") throw new Error(`Missing i18n key "${key}" for "${locale}".`);
    return value;
  };
  const labels = {};
  for (const [semantic, key] of Object.entries(CAPTURE_LABEL_KEYS)) {
    labels[semantic] = t(key);
  }

  // Regex forms keep the English shapes the flow has always used
  // (`/^Export/`, `/^Legend/`, `/New measurement options/`, …) with the
  // localized catalog text substituted.
  const layerVerb = (key) => t(key).split(" {name}")[0];
  labels.exportGroupPattern = new RegExp(`^${escapeRegExp(labels.exportGroup)}`);
  labels.legendPattern = new RegExp(`^${escapeRegExp(labels.legend)}`);
  labels.newMeasurementOptionsPattern = new RegExp(escapeRegExp(labels.newMeasurementOptions));
  labels.manageFieldsPattern = new RegExp(escapeRegExp(labels.manageFields.replace(/…$/, "")));
  labels.statusChipPattern = new RegExp(escapeRegExp(labels.statusChip.replace(/\.$/, "")));
  labels.expandMeasurementsPattern = new RegExp(
    `${escapeRegExp(layerVerb("layer.expandLayer"))} .?Measurements`,
  );
  labels.collapseMeasurementsPattern = new RegExp(
    `${escapeRegExp(layerVerb("layer.collapseLayer"))} .?Measurements`,
  );
  labels.countTypeNameFor = (name) => labels.countTypeName.replace("{name}", name);
  // Help search runs over the bundled guide of the active locale, so the
  // query itself is locale text: it must occur in that locale's guide.
  labels.helpSearchQuery = locale === "sv" ? "mängd" : "quantities";
  return labels;
}
