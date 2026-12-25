// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { t } from "../src/i18n";
import {
  packageDestinationDialog,
  packageOptionsDialog,
  runPackageJob,
} from "../src/features/projectPackage/ui";
import { formatNumber } from "../src/model/units";
import { drawingExportDialog } from "../src/ui/drawingExportDialog";
import { button, cleanupL3, expectL3Shell, nextFrame, pressEscape } from "./helpers/dialogL3";

function areaChoice(root: ParentNode, label: string): HTMLLabelElement {
  const row = [...root.querySelectorAll<HTMLLabelElement>(".d-export-area .d-choice")].find(
    (entry) => entry.textContent?.includes(label),
  );
  if (!row) throw new Error(`missing area choice ${label}`);
  return row;
}

function selectArea(root: ParentNode, label: string): void {
  const input = areaChoice(root, label).querySelector<HTMLInputElement>('input[type="radio"]')!;
  input.checked = true;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

afterEach(() => {
  cleanupL3();
});

describe("L3 file-flow V5 parity (#649)", () => {
  it("opens Exportera ritning som PDF with V5 layout, layer controls and range validation", async () => {
    const pending = drawingExportDialog({
      currentPage: 1,
      pageCount: 2,
      layers: [
        { id: "a", name: "Measurements", kind: "measure", visible: true, color: "#ff0000" },
        { id: "b", name: "Notes", kind: "draw", visible: true, color: "#00ff00" },
        { id: "c", name: "Hidden", kind: "draw", visible: false, color: "#0000ff" },
      ],
      initial: {
        pages: [1],
        layerIds: ["a"],
        includeLabels: true,
        includeCalibration: false,
        includeLegend: false,
        includeOcg: false,
        includeAnnotations: false,
      },
      cropReferencePage: 1,
      fileName: "plan.pdf",
    });
    const root = expectL3Shell(document.querySelector(".drawing-export-window"), {
      className: "drawing-export-window",
      archetype: "a-std",
      footer: 2,
    });
    expect(root.querySelector(".d-export-layout .d-export-summary")).not.toBeNull();
    expect(root.querySelector(".d-export-summary-file")?.textContent).toBe("plan.pdf");
    expect(root.querySelector(".d-export-summary")?.textContent).toContain(
      t("dialogs.export.whole"),
    );
    expect(root.querySelector(".d-export-area .d-choice-grid")).not.toBeNull();
    expect(root.querySelectorAll(".d-export-area .d-choice")).toHaveLength(2);
    expect(areaChoice(root, t("dialogs.export.whole")).classList.contains("is-selected")).toBe(
      true,
    );
    expect(root.querySelector<HTMLElement>(".d-export-crop-detail")?.hidden).toBe(true);
    expect(root.querySelector(".d-export-crop-detail")?.textContent).toBe(
      t("dialogs.export.noArea"),
    );
    const cropActions = [...root.querySelectorAll<HTMLButtonElement>(".d-export-area-head button")];
    expect(cropActions).toHaveLength(2);
    expect(cropActions[0].dataset.exportCrop).toBe("true");
    expect(cropActions[1].disabled).toBe(true);
    const exportPrimary = root.querySelector<HTMLButtonElement>(
      '.dlg-foot button[data-action="export"]',
    )!;
    selectArea(root, t("dialogs.export.crop"));
    expect(root.querySelector(".d-export-area-head button:nth-child(2)")).not.toBeNull();
    expect(root.querySelector<HTMLElement>(".d-export-crop-detail")?.hidden).toBe(false);
    expect(exportPrimary.disabled).toBe(true);
    expect(exportPrimary.title).toBe(t("dialogs.export.validation.noArea"));
    selectArea(root, t("dialogs.export.whole"));
    expect(root.querySelector<HTMLElement>(".d-export-crop-detail")?.hidden).toBe(true);
    expect(exportPrimary.disabled).toBe(false);

    const layerRows = [...root.querySelectorAll<HTMLElement>(".d-export-layer-card .d-layer-row")];
    expect(layerRows).toHaveLength(3);
    const hiddenRow = layerRows.find((row) => row.textContent?.includes("Hidden"))!;
    expect(hiddenRow.querySelector("input")?.disabled).toBe(true);
    expect(hiddenRow.querySelector(".d-pill")?.textContent).toBe(t("common.hidden"));
    expect(root.querySelector(".d-export-layer-count")?.textContent).toBe(
      t("dialogs.export.layersSelectedCount", { selected: 1, total: 2 }),
    );

    const layerActions = [
      ...root.querySelectorAll<HTMLButtonElement>(".d-export-layers-head button"),
    ];
    expect(layerActions.map((entry) => entry.textContent)).toEqual([
      t("dialogs.export.selectAll"),
      t("common.clear"),
    ]);
    const primary = exportPrimary;
    layerActions[1].click();
    expect(primary.disabled).toBe(true);
    expect(root.querySelector(".d-export-summary-warning")?.textContent).toBe(
      t("dialogs.export.noLayersWarning"),
    );
    layerActions[0].click();
    expect(primary.disabled).toBe(false);

    const pageSegment = [
      ...root.querySelectorAll<HTMLButtonElement>(".d-export-pages .d-seg button"),
    ];
    expect(pageSegment.map((entry) => entry.textContent)).toEqual([
      t("dialogs.export.currentPage", { page: 1 }),
      t("dialogs.export.allPages", { count: 2 }),
      t("dialogs.export.range"),
    ]);
    pageSegment[2].click();
    const rangeInput = root.querySelector<HTMLInputElement>(".d-export-range-field input")!;
    expect(rangeInput.value).toBe("1");
    rangeInput.value = "9";
    rangeInput.dispatchEvent(new Event("input"));
    expect(root.querySelector(".d-export-range-field .d-error:not([hidden])")?.textContent).toBe(
      t("export.pagesWithin", { count: 2 }),
    );
    expect(primary.disabled).toBe(true);
    rangeInput.value = "2";
    rangeInput.dispatchEvent(new Event("input"));
    expect(primary.disabled).toBe(false);
    const result = pending;
    primary.click();
    const applied = await result;
    expect(applied?.action).toBe("export");
    expect(applied?.options).toMatchObject({
      pages: [2],
      layerIds: ["a", "b"],
      includeLabels: true,
      includeCalibration: false,
      includeLegend: false,
    });

    const cropped = drawingExportDialog({
      currentPage: 1,
      pageCount: 1,
      layers: [{ id: "a", name: "Layer", kind: "draw", visible: true, color: "#ff0000" }],
      initial: {
        pages: [1],
        layerIds: ["a"],
        includeLabels: true,
        includeCalibration: false,
        includeLegend: false,
        includeOcg: false,
        includeAnnotations: false,
        crop: { x: 0.1, y: 0.2, width: 0.4, height: 0.5 },
      },
      cropReferencePage: 1,
    });
    const croppedRoot = expectL3Shell(document.querySelector(".drawing-export-window"), {
      className: "drawing-export-window",
      archetype: "a-std",
      footer: 2,
    });
    expect(croppedRoot.querySelector(".d-export-summary")?.textContent).toContain(
      t("dialogs.export.crop"),
    );
    expect(croppedRoot.querySelector(".d-export-crop-detail")?.textContent).toBe(
      t("dialogs.export.cropPercent", {
        width: formatNumber(40, 1),
        height: formatNumber(50, 1),
        page: 1,
        area: formatNumber(20, 1),
      }),
    );
    const croppedActions = [
      ...croppedRoot.querySelectorAll<HTMLButtonElement>(".d-export-area-head button"),
    ];
    expect(croppedActions[0].textContent).toBe(t("dialogs.export.redrawArea"));
    expect(croppedActions[1].disabled).toBe(false);
    croppedActions[1].click();
    expect(croppedRoot.querySelector(".d-export-crop-detail")?.textContent).toBe(
      t("dialogs.export.noArea"),
    );
    expect(croppedActions[1].disabled).toBe(true);
    const croppedPrimary = croppedRoot.querySelector<HTMLButtonElement>(
      '.dlg-foot button[data-action="export"]',
    )!;
    expect(croppedPrimary.disabled).toBe(true);
    expect(croppedPrimary.title).toBe(t("dialogs.export.validation.noArea"));
    pressEscape();
    await expect(cropped).resolves.toBeNull();

    const cropAction = drawingExportDialog({
      currentPage: 1,
      pageCount: 1,
      layers: [{ id: "a", name: "Layer", kind: "draw", visible: true, color: "#ff0000" }],
      initial: {
        pages: [1],
        layerIds: ["a"],
        includeLabels: true,
        includeCalibration: false,
        includeLegend: false,
        includeOcg: false,
        includeAnnotations: false,
      },
      cropReferencePage: 1,
    });
    const cropRoot = expectL3Shell(document.querySelector(".drawing-export-window"), {
      className: "drawing-export-window",
      archetype: "a-std",
      footer: 2,
    });
    cropRoot.querySelector<HTMLButtonElement>(".d-export-area-head button")!.click();
    await expect(cropAction).resolves.toMatchObject({ action: "crop", options: { pages: [1] } });

    const cancelled = drawingExportDialog({
      currentPage: 1,
      pageCount: 1,
      layers: [{ id: "a", name: "Layer", kind: "draw", visible: true, color: "#ff0000" }],
      initial: {
        pages: [1],
        layerIds: ["a"],
        includeLabels: true,
        includeCalibration: false,
        includeLegend: false,
        includeOcg: false,
        includeAnnotations: false,
      },
      cropReferencePage: 1,
    });
    pressEscape();
    await expect(cancelled).resolves.toBeNull();
  });

  it("opens project package options, destination and progress as V5 forms with guards", async () => {
    const options = packageOptionsDialog(2, 0, false);
    const optionsRoot = expectL3Shell(document.querySelector(".package-options-window"), {
      className: "package-options-window",
      archetype: "a-form",
      footer: 2,
    });
    expect(button(optionsRoot, t("package.createAction"))?.disabled).toBe(true);
    expect(
      optionsRoot.querySelector(".package-contents-card.d-card .d-card-head")?.textContent,
    ).toBe(t("package.contentsTitle"));
    expect(optionsRoot.querySelectorAll(".package-contents-card .d-check")).toHaveLength(3);
    expect(optionsRoot.querySelector(".d-notice.is-danger")?.textContent).toContain(
      t("package.desktopOnly"),
    );
    expect(optionsRoot.textContent).toContain(t("package.localOnlyNotice"));
    button(optionsRoot, t("common.cancel"))!.click();
    await expect(options).resolves.toBeNull();

    const destination = packageDestinationDialog("Plan", "/tmp/Plan", true, 5 * 1024 * 1024);
    const destinationRoot = expectL3Shell(document.querySelector(".package-destination-window"), {
      className: "package-destination-window",
      archetype: "a-form",
      footer: 4,
    });
    expect(destinationRoot.textContent).toContain("/tmp/Plan");
    expect(destinationRoot.textContent).toContain("5.0 MB");
    expect(destinationRoot.querySelector(".package-destination-card.d-card")).not.toBeNull();
    expect(destinationRoot.querySelector(".d-notice.is-warn")).not.toBeNull();
    expect(
      button(destinationRoot, t("package.replaceFolder"))?.classList.contains("is-danger"),
    ).toBe(true);
    button(destinationRoot, t("package.openExisting"))!.click();
    await expect(destination).resolves.toBe("reuse");

    let release!: (value: string) => void;
    let cancelled = 0;
    const job = runPackageJob(
      "Packaging",
      () =>
        new Promise<string>((resolve) => {
          release = resolve;
        }),
      () => {
        cancelled += 1;
      },
    );
    await nextFrame();
    const progressRoot = expectL3Shell(document.querySelector(".package-progress-window"), {
      className: "package-progress-window",
      archetype: "a-form",
      footer: 1,
    });
    expect(progressRoot.querySelector(".package-progress-card.d-card .d-progress")).not.toBeNull();
    const cancel = button(progressRoot, t("common.cancel"))!;
    cancel.click();
    expect(cancelled).toBe(1);
    expect(cancel.disabled).toBe(true);
    release("done");
    await expect(job).resolves.toEqual({ status: "ok", value: "done" });
    expect(document.querySelector(".package-progress-window")).toBeNull();
  });
});
