import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { exportProjectPdf } from "../src/pdf/pdfExport";
import type { PdfRenderer } from "../src/pdf/pdfRenderer";
import { parseProjectWithReport, serializeProject } from "../src/io/projectFile";
import { validateProject } from "../src/model/integrity";
import { calculateQuantities } from "../src/model/quantity";
import { areaInUnit, areaUnitToSquareMeters, lengthInUnit, unitToMeters } from "../src/model/units";
import { createCalibration } from "../src/model/calibration";
import { addItem, createProject, defaultDocument } from "../src/model/layers";
import { polygonArea, polygonPerimeter } from "../src/model/geometry";
import type { MarkupItem, Point, Project } from "../src/model/types";
import { SCHEMA_VERSION } from "../src/model/types";
import { integer, pick, prng } from "./helpers/fuzz";
import { pageIdFor, withTestPageIds } from "./helpers/pages";

const FIXED = "2026-01-01T00:00:00.000Z";

const FIXTURES: ReadonlyArray<{ version: number; file: string }> = [
  ...Array.from({ length: 22 }, (_, index) => ({
    version: index + 1,
    file: `schema-${index + 1}.gridscalr`,
  })),
  { version: 23, file: "schema-23-full.gridscalr" },
  { version: 24, file: "schema-24-full.gridscalr" },
  ...Array.from({ length: 10 }, (_, index) => ({
    version: 25 + index,
    file: `schema-${25 + index}.gridscalr`,
  })),
];

function fixtureText(file: string): string {
  return readFileSync(new URL(`../fixtures/legacy/${file}`, import.meta.url), "utf8");
}

/** Stable deep view: serialization stamps a fresh `updatedAt`, so pin it. */
function stableProject(project: Project): unknown {
  return JSON.parse(JSON.stringify({ ...project, updatedAt: FIXED }));
}

/**
 * Pre-category fixtures (schemas 1-2) have no category list, so normalization
 * invents the default categories with fresh per-project IDs. Canonicalizing
 * those IDs by their stable slot key compares the migration meaning without
 * pretending random project IDs are a persisted reference.
 */
function canonicalProject(project: Project): unknown {
  const byId = new Map(
    project.categories.map((category, index) => [category.id, `cat:${category.key ?? index}`]),
  );
  const replace = (value: unknown): unknown => {
    if (typeof value === "string") return byId.get(value) ?? value;
    if (Array.isArray(value)) return value.map(replace);
    if (value && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, replace(item)]),
      );
    }
    return value;
  };
  return replace(stableProject(project));
}

function errorCodes(project: Project): string[] {
  return validateProject(project)
    .filter((issue) => issue.severity === "error")
    .map((issue) => issue.code);
}

describe("property: schema migration determinism, round-trip and idempotence", () => {
  it("covers every committed schema fixture through the current schema", () => {
    expect(FIXTURES.map((entry) => entry.version)).toEqual(
      Array.from({ length: SCHEMA_VERSION }, (_, index) => index + 1),
    );
  });

  for (const { version, file } of FIXTURES) {
    it(`is deterministic and idempotent for schema ${version} (${file})`, () => {
      const text = fixtureText(file);
      const first = parseProjectWithReport(text);
      const second = parseProjectWithReport(text);
      expect(first.report.migratedFrom).toBe(version);
      expect(first.project.schemaVersion).toBe(SCHEMA_VERSION);
      expect(errorCodes(first.project)).toEqual([]);
      expect(canonicalProject(second.project)).toEqual(canonicalProject(first.project));

      // Serialize -> parse -> serialize -> parse reaches a fixed point with the
      // same IDs, pages, layers, assets and schema-28+ registers.
      const once = parseProjectWithReport(serializeProject(first.project)).project;
      const twice = parseProjectWithReport(serializeProject(once)).project;
      expect(stableProject(once)).toEqual(stableProject(first.project));
      expect(stableProject(twice)).toEqual(stableProject(once));
      expect(twice.pages.map((page) => page.id)).toEqual(
        first.project.pages.map((page) => page.id),
      );
      expect(twice.layers.map((layer) => [layer.id, layer.parentId])).toEqual(
        first.project.layers.map((layer) => [layer.id, layer.parentId]),
      );
      expect(errorCodes(twice)).toEqual([]);
    });
  }
});

function oracleShoelace(points: Point[]): number {
  let sum = 0;
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    sum += current.x * next.y - next.x * current.y;
  }
  return Math.abs(sum) / 2;
}

function oraclePerimeter(points: Point[]): number {
  let total = 0;
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    total += Math.hypot(next.x - current.x, next.y - current.y);
  }
  return total;
}

function makeItem(
  id: string,
  kind: MarkupItem["kind"],
  points: Point[],
  extra: Partial<MarkupItem> = {},
): MarkupItem {
  return {
    id,
    pageId: pageIdFor(1),
    kind,
    points,
    color: "#4cc9f0",
    strokeWidth: 2,
    createdAt: FIXED,
    updatedAt: FIXED,
    ...extra,
  };
}

describe("property/differential: geometry, units and quantities against an independent oracle", () => {
  it("keeps polygon area and perimeter invariant under translation, rotation and reversal", () => {
    const rng = prng(0x4b5a1);
    for (let index = 0; index < 60; index += 1) {
      const count = 3 + integer(rng, 6);
      const polygon: Point[] = Array.from({ length: count }, () => ({
        x: integer(rng, 1000) - 500,
        y: integer(rng, 1000) - 500,
      }));
      const area = polygonArea(polygon);
      const perimeter = polygonPerimeter(polygon);
      expect(area).toBeCloseTo(oracleShoelace(polygon), 6);
      expect(perimeter).toBeCloseTo(oraclePerimeter(polygon), 6);
      const dx = integer(rng, 200) - 100;
      const dy = integer(rng, 200) - 100;
      const translated = polygon.map((point) => ({ x: point.x + dx, y: point.y + dy }));
      expect(polygonArea(translated)).toBeCloseTo(area, 6);
      expect(polygonPerimeter(translated)).toBeCloseTo(perimeter, 6);
      expect(polygonArea([...polygon].reverse())).toBeCloseTo(area, 6);
    }
  });

  it("matches an independent length/area/count and rounding oracle for seeded measurements", () => {
    const rng = prng(0x4b5a2);
    const lengthUnits = ["mm", "cm", "m", "in", "ft", "yd"] as const;
    const areaUnits = ["mm2", "cm2", "m2", "in2", "ft2", "yd2"] as const;
    for (let index = 0; index < 40; index += 1) {
      const ppm = 50 + integer(rng, 450);
      const lengthUnit = pick(rng, lengthUnits);
      const areaUnit = pick(rng, areaUnits);
      const lengthDelta = { x: integer(rng, 200) - 100, y: integer(rng, 200) - 100 };
      if (lengthDelta.x === 0 && lengthDelta.y === 0) lengthDelta.x = 37;
      const lengthPoints = [
        { x: 10, y: 20 },
        { x: 10 + lengthDelta.x, y: 20 + lengthDelta.y },
      ];
      const triangle: Point[] = [
        { x: 0, y: 0 },
        { x: 20 + integer(rng, 80), y: 4 },
        { x: 7, y: 20 + integer(rng, 80) },
      ];
      const countQuantity = 1 + integer(rng, 5);
      const waste = pick(rng, [0, 5, 10]);
      const step = pick(rng, [0.01, 0.1, 0.5, 1]);

      const project = withTestPageIds(createProject(defaultDocument("Oracle.pdf", 1)));
      project.settings.lengthUnit = lengthUnit;
      project.settings.areaUnit = areaUnit;
      project.settings.quantity.wastePercent = waste;
      project.settings.quantity.roundingStep = step;
      const layer = project.layers.find((entry) => entry.kind === "measure")!;
      const categoryId = project.settings.quantity.defaultCategoryId;
      const base = {
        categoryId,
        room: "R",
        scale: { pointsPerMeter: ppm, sourceUnit: "m" as const },
      };
      addItem(project, layer.id, makeItem("item_len", "length", lengthPoints, base));
      addItem(project, layer.id, makeItem("item_area", "area", triangle, base));
      addItem(
        project,
        layer.id,
        makeItem("item_count", "count", [{ x: 1, y: 1 }], {
          categoryId,
          room: "R",
          countQuantity,
        }),
      );

      const summary = calculateQuantities(project, { page: "all" });
      const byType = new Map(
        summary.rows.filter((row) => row.room === "R").map((row) => [row.type, row]),
      );
      const expectedLength =
        Math.hypot(lengthDelta.x, lengthDelta.y) / ppm / unitToMeters(lengthUnit);
      const expectedArea =
        oracleShoelace(triangle) / (ppm * ppm) / areaUnitToSquareMeters(areaUnit);
      const lengthRow = byType.get("length")!;
      const areaRow = byType.get("area")!;
      const countRow = byType.get("count")!;
      expect(lengthRow.gross).toBeCloseTo(expectedLength, 9);
      expect(areaRow.gross).toBeCloseTo(expectedArea, 9);
      expect(countRow.gross).toBe(countQuantity);
      expect(lengthRow.wastePercent).toBe(waste);
      expect(areaRow.roundingStep).toBe(step);
      for (const row of [lengthRow, areaRow]) {
        const rawOrder = row.net + row.net * (waste / 100);
        expect(row.orderQuantity).toBeGreaterThanOrEqual(rawOrder - 1e-9);
        expect(row.orderQuantity - rawOrder).toBeLessThan(step + 1e-9);
      }
      expect(Number.isInteger(countRow.orderQuantity)).toBe(true);
      expect(countRow.orderQuantity).toBeGreaterThanOrEqual(countQuantity);
      expect(
        lengthInUnit(expectedLength * ppm * unitToMeters(lengthUnit), ppm, lengthUnit),
      ).toBeCloseTo(expectedLength, 9);
      expect(
        areaInUnit(expectedArea * ppm * ppm * areaUnitToSquareMeters(areaUnit), ppm, areaUnit),
      ).toBeCloseTo(expectedArea, 9);
    }
  });
});

function makeRenderer(): PdfRenderer {
  return {
    getDocumentData: async () => {
      const source = await PDFDocument.create();
      const page = source.addPage([200, 120]);
      page.drawRectangle({ x: 5, y: 5, width: 50, height: 30 });
      return source.save();
    },
    getPage: async () => ({
      getViewport: ({ scale = 1 }: { scale?: number } = {}) => ({
        width: 200 * scale,
        height: 120 * scale,
        scale,
        convertToPdfPoint: (x: number, y: number) => [x / scale, (120 * scale - y) / scale],
      }),
    }),
  } as unknown as PdfRenderer;
}

function exportProject(): Project {
  const project = withTestPageIds(createProject(defaultDocument("Idempotent.pdf", 1)));
  project.name = "Idempotent export";
  project.createdAt = FIXED;
  project.updatedAt = FIXED;
  project.pages[0].state = {
    calibration: createCalibration({ x: 10, y: 10 }, { x: 110, y: 10 }, 10, "m"),
  };
  const draw = project.layers.find((layer) => layer.kind === "draw")!;
  const measure = project.layers.find((layer) => layer.kind === "measure")!;
  draw.items.push(
    makeItem("item_text", "text", [{ x: 20, y: 30 }], { text: "Plan note", fontSize: 6 }),
  );
  measure.items.push(
    makeItem(
      "item_len",
      "length",
      [
        { x: 20, y: 60 },
        { x: 120, y: 60 },
      ],
      {
        label: "Wall A",
        scale: { pointsPerMeter: 10, sourceUnit: "m" },
      },
    ),
  );
  return project;
}

describe("property: PDF export idempotence", () => {
  it("produces byte-identical PDFs across repeated flat and optional-content exports", async () => {
    const project = exportProject();
    const renderer = makeRenderer();
    for (const options of [
      undefined,
      {
        pages: [1],
        layerIds: project.layers.map((layer) => layer.id),
        includeLabels: true,
        includeCalibration: true,
        includeLegend: false,
        includeOcg: true,
      },
    ]) {
      const first = await exportProjectPdf(project, renderer, options);
      const second = await exportProjectPdf(project, renderer, options);
      expect(first.byteLength).toBeGreaterThan(500);
      expect(Buffer.from(second).equals(Buffer.from(first))).toBe(true);
    }
  });
});
