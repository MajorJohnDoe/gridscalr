// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  mountQuantities,
  renderQuantityKpis,
  renderQuantityTable,
  unmountQuantities,
} from "../src/features/quantities";
import { autosaveState } from "../src/features/sessionRecovery";
import { addItem, createProject, defaultDocument, layersForKind } from "../src/model/layers";
import type { QuantitySummary } from "../src/model/quantity";
import type { MarkupItem, Project } from "../src/model/types";
import { store } from "../src/state/store";
import { pageIdFor, withTestPageIds } from "./helpers/pages";
import { formatNumber } from "../src/model/units";
import { t } from "../src/i18n";
import { drawingExportDialog } from "../src/ui/drawingExportDialog";
import { autosaveSection } from "../src/ui/settings/autosave";
import { backupSection } from "../src/ui/settings/backups";
import { filterSettingRows } from "../src/ui/settingsControls";

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

afterEach(() => {
  unmountQuantities();
  store.project = null;
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  document.body.replaceChildren();
  localStorage.clear();
});

/** One visible and one hidden 1 m length on page 1, for include-hidden tests. */
function makeProjectWithHiddenLength(): Project {
  const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 2)));
  project.id = "dialog-presentation-project";
  project.settings.lengthUnit = "m";
  const floor = project.categories.find((category) => category.name === "Floor");
  if (!floor) throw new Error("Missing Floor category");
  const layerId = layersForKind(project, "measure")[0].id;
  const lengthItem = (id: string, visible: boolean): MarkupItem => ({
    id,
    kind: "length",
    pageId: pageIdFor(1),
    points: [
      { x: 10, y: 10 },
      { x: 110, y: 10 },
    ],
    categoryId: floor.id,
    room: "Hall",
    visible,
    color: "#4cc9f0",
    strokeWidth: 2,
    scale: { pointsPerMeter: 100, sourceUnit: "m" },
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  });
  addItem(project, layerId, lengthItem("visible-length", true));
  addItem(project, layerId, lengthItem("hidden-length", false));
  return project;
}

const summary: QuantitySummary = {
  categories: [],
  rows: [
    {
      categoryId: "cat_floor",
      categoryName: "Floor",
      room: "Hall",
      type: "area",
      unit: "m²",
      gross: 100,
      deduction: 10,
      net: 90,
      wastePercent: 10,
      wasteQuantity: 9,
      roundingStep: 0,
      orderQuantity: 99,
      items: 2,
      clamped: false,
    },
    {
      categoryId: "cat_wall",
      categoryName: "Wall",
      room: "Hall",
      type: "length",
      unit: "m",
      gross: 40,
      deduction: 0,
      net: 40,
      wastePercent: 0,
      wasteQuantity: 0,
      roundingStep: 0,
      orderQuantity: 40,
      items: 1,
      clamped: false,
    },
  ],
  totals: [
    {
      type: "area",
      unit: "m²",
      gross: 100,
      deduction: 10,
      net: 90,
      wasteQuantity: 9,
      orderQuantity: 99,
      items: 2,
      clamped: false,
    },
    {
      type: "length",
      unit: "m",
      gross: 40,
      deduction: 0,
      net: 40,
      wasteQuantity: 0,
      orderQuantity: 40,
      items: 1,
      clamped: false,
    },
  ],
  hiddenExcluded: 0,
  takeoffExcluded: 0,
  uncalibratedExcluded: 0,
};

describe("order summary presentation", () => {
  it("shows net area, order area, row count and order length as KPIs", () => {
    const host = document.createElement("div");
    host.append(renderQuantityKpis(summary));
    const text = host.textContent ?? "";
    expect(text).toContain(t("quantity.kpi.netArea"));
    expect(text).toContain(t("quantity.kpi.orderArea"));
    expect(text).toContain(t("quantity.kpi.rows"));
    expect(text).toContain(t("quantity.kpi.orderLength"));
    expect(text).toContain("90");
    expect(text).toContain("99");
    expect(text).toContain("40");
  });

  it("aligns rows in a table with a totals row", () => {
    const host = document.createElement("div");
    host.append(renderQuantityTable(summary));
    const rows = host.querySelectorAll("tbody tr");
    expect(rows).toHaveLength(2);
    const foot = host.querySelector("tfoot");
    expect(foot?.textContent).toContain(t("quantity.totalOrder"));
    expect(foot?.textContent).toContain("99 m²");
    expect(foot?.textContent).toContain("40 m");
  });

  it("shows the waste column as an absolute quantity with unit in body and totals rows", () => {
    const host = document.createElement("div");
    host.append(renderQuantityTable(summary));
    const wasteCell = (row: Element) => row.querySelectorAll("td")[5]?.textContent?.trim();
    const bodyRows = host.querySelectorAll("tbody tr");
    const footRows = host.querySelectorAll("tfoot tr");
    // Area: net 90 × 10% waste = 9 m². Length: no waste.
    expect(wasteCell(bodyRows[0])).toBe("9 m²");
    expect(wasteCell(bodyRows[1])).toBe("0 m");
    expect(wasteCell(footRows[0])).toBe("9 m²");
    expect(wasteCell(footRows[1])).toBe("0 m");
    // The percent stays available as the cell explanation, not as the value.
    expect(bodyRows[0].querySelectorAll("td")[5]?.getAttribute("title")).toBe(
      t("quantity.wasteTitle", { percent: formatNumber(10, 2) }),
    );
  });

  it("keeps the KPI row and filters outside the table scroll region", async () => {
    const { readFile } = await import("node:fs/promises");
    const { join } = await import("node:path");
    // The quantity table rules moved verbatim to dialogSurfaces.css (#501);
    // the dialog body rule stays in dialogs.css. Read both as one cascade.
    const dialogsCss = await readFile(join(process.cwd(), "src/styles/dialogs.css"), "utf8");
    const surfacesCss = await readFile(
      join(process.cwd(), "src/styles/dialogSurfaces.css"),
      "utf8",
    );
    const filesCss = await readFile(join(process.cwd(), "src/styles/dialogL3Files.css"), "utf8");
    const css = `${dialogsCss}\n${surfacesCss}\n${filesCss}`;
    const rule = (selector: string): string =>
      css.match(
        new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{([^}]*)\\}`),
      )?.[1] ?? "";
    // Only the table wrap scrolls; the panel around it does not.
    expect(rule(".quantity-table-wrap")).toContain("overflow: auto");
    expect(rule(".quantity-table-wrap")).toContain("flex: 1");
    expect(rule(".quantity-dialog-body")).not.toContain("overflow-y: auto");
    expect(rule(".quantity-table th")).toContain("position: sticky");
    expect(rule(".quantity-table th")).toContain("top: 0");
    // The KPIs stay fixed above that scroll region, and the export summary
    // sticks the same way in its own dialog (#679 moved the export summary
    // markup into dialogL3Files.css).
    expect(rule(".quantity-kpis")).toContain("flex: 0 0 auto");
    expect(rule(".quantity-filters")).toContain("flex: 0 0 auto");
    expect(rule(".d-export-summary")).toContain("position: sticky");
    expect(rule(".d-export-summary")).toContain("top: 0");
    // The scroll region itself must stay keyboard-operable (axe scrollable-region-focusable).
    const ui = await readFile(join(process.cwd(), "src/features/quantities/ui.ts"), "utf8");
    expect(ui).toContain("tableWrap.tabIndex = 0");
    expect(ui).toContain('setAttribute("role", "region")');
    expect(ui).toContain('t("quantity.tableRegionLabel")');
  });

  it("updates quantities and the hidden warning live when include-hidden toggles (#501)", () => {
    store.project = makeProjectWithHiddenLength();
    store.ui.page = 1;
    const host = document.createElement("div");
    document.body.append(host);
    mountQuantities(host);
    try {
      // Scroll/sticky DOM contract: KPIs, then filters, then the one scroll
      // region holding the table. jsdom has no layout, so this pins the
      // structure/classes/ARIA the CSS scroll and sticky rules rely on.
      const panel = host.querySelector(".quantity-panel");
      expect(panel).not.toBeNull();
      expect([...(panel?.children ?? [])].map((child) => child.className)).toEqual([
        "quantity-kpis",
        "quantity-filters",
        "quantity-table-wrap",
      ]);
      const tableWrap = host.querySelector<HTMLElement>(".quantity-table-wrap");
      expect(tableWrap?.getAttribute("role")).toBe("region");
      expect(tableWrap?.getAttribute("aria-label")).toBe(t("quantity.tableRegionLabel"));
      expect(tableWrap?.tabIndex).toBe(0);
      expect(tableWrap?.querySelector("table.quantity-table")).not.toBeNull();
      expect(tableWrap?.contains(host.querySelector(".quantity-kpis"))).toBe(false);
      expect(tableWrap?.contains(host.querySelector(".quantity-filters"))).toBe(false);

      const includeHiddenSwitch = () =>
        [...host.querySelectorAll<HTMLButtonElement>('button[role="switch"]')].find(
          (button) => button.getAttribute("aria-label") === t("quantity.includeHidden"),
        );
      const noticeText = () => host.querySelector(".quantity-notice")?.textContent ?? "";
      const orderLengthKpi = () =>
        host.querySelectorAll(".quantity-kpi-value")[3]?.textContent ?? "";
      const bodyRowItems = () =>
        host.querySelector(".quantity-table tbody tr")?.lastElementChild?.textContent;

      // Off: the hidden length is excluded and the notice says so.
      expect(includeHiddenSwitch()?.getAttribute("aria-checked")).toBe("false");
      expect(noticeText()).toContain(t("quantity.hiddenExcluded", { count: 1 }));
      expect(orderLengthKpi()).toBe("1m");
      expect(bodyRowItems()).toBe("1");

      // On: quantities and the warning update live in the same mount.
      includeHiddenSwitch()?.click();
      expect(includeHiddenSwitch()?.getAttribute("aria-checked")).toBe("true");
      expect(noticeText()).toContain(t("quantity.hiddenIncludedWarning"));
      expect(noticeText()).not.toContain(t("quantity.hiddenExcluded", { count: 1 }));
      expect(orderLengthKpi()).toBe("2m");
      expect(bodyRowItems()).toBe("2");

      // Off again: the excluded warning returns with the original totals.
      includeHiddenSwitch()?.click();
      expect(includeHiddenSwitch()?.getAttribute("aria-checked")).toBe("false");
      expect(noticeText()).toContain(t("quantity.hiddenExcluded", { count: 1 }));
      expect(orderLengthKpi()).toBe("1m");
      expect(bodyRowItems()).toBe("1");
    } finally {
      unmountQuantities();
      store.project = null;
    }
  });
});

describe("drawing export summary presentation", () => {
  it("keeps the summary in step with the toggles and disables Export at zero layers", async () => {
    const result = drawingExportDialog({
      currentPage: 1,
      pageCount: 2,
      layers: [
        { id: "a", name: "Measurements", kind: "measure", visible: true, color: "#ff0000" },
        { id: "b", name: "Notes", kind: "draw", visible: true, color: "#00ff00" },
        { id: "c", name: "Hidden", kind: "draw", visible: false, color: "#0000ff" },
      ],
      initial: {
        pages: [1, 2],
        layerIds: ["a"],
        includeLabels: true,
        includeCalibration: false,
        includeLegend: true,
        includeOcg: false,
        includeAnnotations: false,
      },
      cropReferencePage: 1,
      fileName: "plan-markups.pdf",
    });
    await nextFrame();

    const summaryEl = document.querySelector(".d-export-summary");
    expect(summaryEl?.textContent).toContain(t("dialogs.export.summaryPagesCount", { count: 2 }));
    expect(summaryEl?.textContent).toContain(t("dialogs.export.whole"));
    expect(summaryEl?.textContent).toContain(
      t("dialogs.export.layersSelected", { selected: 1, total: 2 }),
    );
    expect(summaryEl?.textContent).toContain(t("dialogs.export.legendPage"));
    expect(summaryEl?.textContent).toContain(t("dialogs.export.ocgOff"));
    expect(summaryEl?.textContent).toContain(t("dialogs.export.visibilityNote"));
    expect(summaryEl?.querySelector(".d-export-summary-file")?.textContent).toBe(
      "plan-markups.pdf",
    );
    // OCG and annotations live in the Advanced disclosure.
    expect(
      document
        .querySelector("details.d-export-advanced")
        ?.contains(
          [...document.querySelectorAll("input")].find((input) =>
            input.closest("label")?.textContent.includes(t("dialogs.export.annotations")),
          ) ?? null,
        ),
    ).toBe(true);

    const exportButton = [...document.querySelectorAll<HTMLButtonElement>(".dlg-foot .d-btn")].find(
      (button) => button.textContent === t("common.export"),
    );
    expect(exportButton?.disabled).toBe(false);

    const layerInput = document.querySelector<HTMLInputElement>(
      ".d-export-layer-card .d-layer-row input[type='checkbox']",
    );
    layerInput?.click();
    await nextFrame();
    expect(exportButton?.disabled).toBe(true);
    expect(exportButton?.title).toBe(t("dialogs.export.validation.noLayers"));
    expect(document.querySelector(".d-export-summary-warning")?.textContent).toBe(
      t("dialogs.export.noLayersWarning"),
    );
    expect(summaryEl?.textContent).toContain(
      t("dialogs.export.layersSelected", { selected: 0, total: 2 }),
    );

    layerInput?.click();
    await nextFrame();
    expect(exportButton?.disabled).toBe(false);
    document.querySelector<HTMLButtonElement>(".dlg-close")?.click();
    await expect(result).resolves.toBeNull();
  });
});

describe("preferences Data presentation", () => {
  it("uses a segmented interval control and switches that apply immediately", () => {
    const host = document.createElement("div");
    host.append(autosaveSection());
    const segmented = [...host.querySelectorAll<HTMLButtonElement>(".segmented-btn")];
    expect(segmented.map((button) => button.dataset.value)).toEqual(["15", "30", "60"]);
    const pressed = segmented.find((button) => button.getAttribute("aria-pressed") === "true");
    expect(pressed?.dataset.value).toBe(String(autosaveState().intervalSeconds));

    segmented.find((button) => button.dataset.value === "60")?.click();
    expect(autosaveState().intervalSeconds).toBe(60);

    const switches = [...host.querySelectorAll<HTMLButtonElement>('button[role="switch"]')];
    expect(switches.length).toBeGreaterThanOrEqual(2);
    const enabled = switches[0];
    const wasChecked = enabled.getAttribute("aria-checked") === "true";
    enabled.click();
    expect(autosaveState().enabled).toBe(!wasChecked);
  });

  it("filters setting rows by search text and hides empty sections", () => {
    const host = document.createElement("div");
    host.append(autosaveSection(), backupSection());

    const visibleForPause = filterSettingRows(host, "pause");
    const rows = [...host.querySelectorAll<HTMLElement>("[data-setting-row]")];
    const pauseRow = rows.find((row) => row.dataset.searchText?.includes("pause"));
    const intervalRow = rows.find((row) => row.dataset.searchText?.includes("write at most every"));
    expect(pauseRow?.hidden).toBe(false);
    expect(intervalRow?.hidden).toBe(true);
    expect(visibleForPause).toBeGreaterThanOrEqual(1);

    expect(filterSettingRows(host, "")).toBe(rows.length);
    expect(rows.every((row) => !row.hidden)).toBe(true);
  });
});
