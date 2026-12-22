// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { t } from "../src/i18n";
import {
  packageDestinationDialog,
  packageOptionsDialog,
  runPackageJob,
} from "../src/features/projectPackage/ui";
import { drawingExportDialog } from "../src/ui/drawingExportDialog";
import { button, cleanupL3, expectL3Shell, nextFrame, pressEscape } from "./helpers/dialogL3";

function radioFor(root: ParentNode, label: string): HTMLInputElement {
  const row = [...root.querySelectorAll<HTMLLabelElement>(".d-check")].find((entry) =>
    entry.textContent?.includes(label),
  );
  if (!row) throw new Error(`missing radio ${label}`);
  return row.querySelector<HTMLInputElement>('input[type="radio"]')!;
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
    expect(root.querySelector(".export-summary-file")?.textContent).toBe("plan.pdf");
    const hiddenRow = [...root.querySelectorAll<HTMLElement>(".export-layer-row")].find((row) =>
      row.textContent?.includes("Hidden"),
    )!;
    expect(hiddenRow.querySelector("input")?.disabled).toBe(true);
    expect(hiddenRow.querySelector(".export-hidden-tag")?.textContent).toBe(t("common.hidden"));
    const clearArea = [
      ...root.querySelectorAll<HTMLButtonElement>(".export-actions-row button"),
    ][1]!;
    expect(clearArea.disabled).toBe(true);

    const layerActions = [
      ...root.querySelectorAll<HTMLButtonElement>(".export-section-head button"),
    ];
    expect(layerActions.map((entry) => entry.textContent)).toEqual([
      t("dialogs.export.selectAll"),
      t("common.clear"),
    ]);
    const primary = root.querySelector<HTMLButtonElement>(
      '.dlg-foot button[data-action="export"]',
    )!;
    layerActions[1].click();
    expect(primary.disabled).toBe(true);
    expect(root.querySelector(".export-summary-warning")?.textContent).toBe(
      t("dialogs.export.noLayersWarning"),
    );
    layerActions[0].click();
    expect(primary.disabled).toBe(false);

    radioFor(root, t("dialogs.export.range")).click();
    const rangeInput = root.querySelector<HTMLInputElement>(".export-range-field input")!;
    rangeInput.value = "9";
    rangeInput.dispatchEvent(new Event("input"));
    expect(root.querySelector(".export-range-field .d-error:not([hidden])")?.textContent).toBe(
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
    expect(optionsRoot.textContent).toContain(t("package.desktopOnly"));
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
    const cancel = button(progressRoot, t("common.cancel"))!;
    cancel.click();
    expect(cancelled).toBe(1);
    expect(cancel.disabled).toBe(true);
    release("done");
    await expect(job).resolves.toEqual({ status: "ok", value: "done" });
    expect(document.querySelector(".package-progress-window")).toBeNull();
  });
});
