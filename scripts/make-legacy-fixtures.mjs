/**
 * Generates one deliberate project fixture for every supported schema version.
 *
 * The fixtures are checked in as test data. Each one uses the structure that
 * version documented instead of relabelling current data: schemas 1-5 use the
 * single `document` field, 6+ use `documents`, 23 and earlier use a numeric
 * page map and 24+ use the ordered page list. Fields introduced by a version
 * are added only from that version onward.
 *
 * The existing `schema-23.gridscalr` and `schema-24.gridscalr` fixtures stay in
 * place for the older focused tests; `schema-23-full` and `schema-24-full` add
 * the template, line-type and provenance fields those versions introduced.
 */

import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const output = path.join(root, "fixtures", "legacy");
const NOW = "2026-01-01T00:00:00.000Z";
const MAIN_SHA = "a".repeat(64);
const SCAN_SHA = "b".repeat(64);
const PNG_DATA =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const FIELD_FIRE = "field_fire";
const FIELD_CONDITION = "field_condition";
const PNG_BYTES = Buffer.from(PNG_DATA.slice(PNG_DATA.indexOf(",") + 1), "base64");
const PNG_SHA = createHash("sha256").update(PNG_BYTES).digest("hex");

function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    return `{${Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

const SVG_ARTWORK = {
  version: 1,
  viewBox: { x: 0, y: 0, width: 24, height: 24 },
  elements: [
    {
      type: "group",
      id: "mark",
      children: [
        {
          type: "rect",
          id: "frame",
          x: 2,
          y: 2,
          width: 20,
          height: 20,
          style: { fill: "#ffffff", stroke: "#e30613", strokeWidth: 1.5 },
        },
        {
          type: "path",
          id: "tick",
          commands: [
            { op: "M", points: [{ x: 6, y: 12 }] },
            { op: "L", points: [{ x: 10, y: 16 }] },
            { op: "L", points: [{ x: 18, y: 7 }] },
          ],
          style: { fill: "none", stroke: "#2f9e44", strokeWidth: 2 },
        },
      ],
    },
  ],
  elementCount: 3,
  pathPointCount: 3,
  maxDepth: 2,
};
const SVG_SHA = createHash("sha256").update(canonicalJson(SVG_ARTWORK), "utf8").digest("hex");

const SVG_CLIP_COMMANDS = [
  { op: "M", points: [{ x: 2, y: 2 }] },
  { op: "L", points: [{ x: 22, y: 2 }] },
  { op: "L", points: [{ x: 22, y: 22 }] },
  { op: "L", points: [{ x: 2, y: 22 }] },
  { op: "Z", points: [] },
];
const SVG_ARTWORK_32 = {
  ...SVG_ARTWORK,
  clips: [{ id: "frameClip", clipRule: "nonzero", commands: SVG_CLIP_COMMANDS }],
  elements: SVG_ARTWORK.elements.map((element) =>
    element.type === "group" && element.id === "mark"
      ? { ...element, clipPath: "frameClip", children: element.children }
      : element,
  ),
  elementCount: 4,
  pathPointCount: 7,
};
const SVG_SHA_32 = createHash("sha256").update(canonicalJson(SVG_ARTWORK_32), "utf8").digest("hex");

// Schema 33 raw SVG fallback source: synthetic inline markup only, never a
// corpus file. The content hash and byte size cover the decoded raw bytes.
const RAW_SVG_SOURCE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 10"><text x="1" y="9">Raw</text></svg>`;
const RAW_SVG_BYTES = Buffer.from(RAW_SVG_SOURCE, "utf8");
const RAW_SVG_DATA = `data:image/svg+xml;base64,${RAW_SVG_BYTES.toString("base64")}`;
const RAW_SVG_SHA = createHash("sha256").update(RAW_SVG_BYTES).digest("hex");

function svgArtworkFor(version) {
  return version >= 32 ? SVG_ARTWORK_32 : SVG_ARTWORK;
}

function svgShaFor(version) {
  return version >= 32 ? SVG_SHA_32 : SVG_SHA;
}

function pageRef(version, index) {
  return version >= 24 ? `page_${version}_${index}` : index;
}

function mainDocument(version, pageCount, excludedPages) {
  const document = {
    id: "doc_main",
    kind: "pdf",
    name: "Legacy plan.pdf",
    path: `/legacy/schema-${version}/Legacy plan.pdf`,
    relativePath: "Legacy plan.pdf",
    sha256: MAIN_SHA,
    pageCount,
    sizeBytes: 2048,
  };
  if (excludedPages) document.excludedPages = excludedPages;
  if (version >= 25) {
    document.storage = "managed";
    document.path = `/legacy/schema-${version}/schema-${version}.drawings/Legacy plan-aaaaaaaa.pdf`;
    document.relativePath = `schema-${version}.drawings/Legacy plan-aaaaaaaa.pdf`;
    document.originalPath = `/legacy/schema-${version}/Legacy plan.pdf`;
    document.originalSha256 = MAIN_SHA;
  }
  return document;
}

function scanDocument(version) {
  const document = {
    id: "doc_scan",
    kind: "tiff",
    name: "Legacy scan.tif",
    path: `/legacy/schema-${version}/Legacy scan.tif`,
    relativePath: "Legacy scan.tif",
    sha256: SCAN_SHA,
    pageCount: 1,
    sizeBytes: 4096,
    embeddedPdf: "JVBERi0xLjQK",
    source: { format: "tiff", dpi: [400, 400], originalName: "Legacy scan.tif" },
  };
  if (version >= 27) {
    // Schema 27 makes the embedded PDF optional. The fixture names a
    // rebuildable cache instead and stores no base64 bytes. The exact cache
    // folder is decided by the cache lifecycle; the format only requires a path
    // relative to the project.
    delete document.embeddedPdf;
    document.derivedPdf = {
      sourceSha256: SCAN_SHA,
      converterVersion: 1,
      pageCount: 1,
      relativePath: `schema-${version}.drawings/derived/derived-scan-bbbbbbbb.pdf`,
    };
  }
  if (version >= 11) document.copiedFrom = { documentId: "doc_main", page: 1 };
  return document;
}

function templateDocument() {
  return {
    id: "doc_sheet",
    kind: "template",
    name: "Operation card",
    path: null,
    relativePath: null,
    sha256: "",
    pageCount: 1,
    sizeBytes: 0,
    template: {
      id: "gridscalr.operation-card.frame",
      version: 1,
      paper: "A3",
      fields: {
        "title.card": "56-01-01",
        "sheet.details": "Line 1\nLine 2",
      },
    },
  };
}

function item(version, id, kind, points, extra = {}) {
  const value = {
    id,
    [version >= 24 ? "pageId" : "page"]: pageRef(version, 1),
    kind,
    points,
    color: "#e30613",
    strokeWidth: 2,
    createdAt: NOW,
    updatedAt: NOW,
    ...extra,
  };
  return value;
}

function measurementItems(version) {
  const items = [];
  const lengthExtra = {};
  if (version >= 3) {
    lengthExtra.categoryId = "cat_floor";
    lengthExtra.room = "Room A";
  }
  if (version >= 9) {
    lengthExtra.labelOffset = { x: 5, y: -5 };
    lengthExtra.labelAnchor = { x: 10, y: 0 };
    lengthExtra.lineStyle = "dashed";
  }
  if (version >= 15) lengthExtra.labelSize = 8;
  items.push(
    item(
      version,
      "item_measure",
      "length",
      [
        { x: 100, y: 100 },
        { x: 220, y: 100 },
      ],
      lengthExtra,
    ),
  );

  if (version >= 3) {
    items.push(
      item(version, "item_count", "count", [{ x: 300, y: 200 }], {
        categoryId: "cat_other",
        countType: version >= 20 ? "valve" : "other",
        ...(version >= 20 ? { countQuantity: 3 } : {}),
      }),
      item(
        version,
        "item_area",
        "area",
        [
          { x: 100, y: 300 },
          { x: 240, y: 380 },
        ],
        {
          categoryId: "cat_floor",
          areaMode: "subtract",
          ...(version >= 4 ? { areaShape: "rectangle" } : { areaShape: "polygon" }),
          ...(version >= 16 ? { labelFit: "center" } : {}),
          ...(version >= 28 ? { spaceId: "space_room", custom: { [FIELD_FIRE]: "EI30" } } : {}),
          // Schema 29: this deduction is excluded from takeoff quantities.
          ...(version >= 29 ? { excludedFromTakeoff: true } : {}),
        },
      ),
    );
  }

  if (version >= 18) {
    items.push(
      item(
        version,
        "item_radius",
        "radius",
        [
          { x: 400, y: 100 },
          { x: 460, y: 100 },
        ],
        { categoryId: "cat_other" },
      ),
      item(
        version,
        "item_diameter",
        "diameter",
        [
          { x: 400, y: 160 },
          { x: 460, y: 160 },
        ],
        { categoryId: "cat_other" },
      ),
      item(
        version,
        "item_arc",
        "arc",
        [
          { x: 400, y: 220 },
          { x: 460, y: 220 },
          { x: 430, y: 260 },
        ],
        { categoryId: "cat_other" },
      ),
    );
  }

  if (version >= 19) {
    items.push(
      item(
        version,
        "item_angle",
        "angle",
        [
          { x: 500, y: 100 },
          { x: 550, y: 100 },
          { x: 500, y: 150 },
        ],
        { categoryId: "cat_other" },
      ),
      item(
        version,
        "item_slope",
        "slope",
        [
          { x: 500, y: 200 },
          { x: 560, y: 230 },
        ],
        { categoryId: "cat_other" },
      ),
      item(
        version,
        "item_volume",
        "volume",
        [
          { x: 500, y: 300 },
          { x: 580, y: 300 },
          { x: 560, y: 360 },
        ],
        { categoryId: "cat_other", depth: 2.5 },
      ),
    );
  }

  return items;
}

function drawingItems(version) {
  const items = [
    item(version, "item_text", "text", [{ x: 160, y: 420 }], {
      color: "#f2a93b",
      text: "Legacy note",
      ...(version >= 2 ? { visible: false, locked: true } : {}),
    }),
  ];
  if (version >= 5) {
    items.push(
      item(
        version,
        "item_image",
        "image",
        [
          { x: 80, y: 440 },
          { x: 160, y: 500 },
        ],
        {
          color: "#7aa2f7",
          image: { assetId: "asset_logo", mode: "annotation" },
        },
      ),
    );
  }
  if (version >= 8) {
    items.push(
      item(
        version,
        "item_callout",
        "callout",
        [
          { x: 320, y: 360 },
          { x: 360, y: 330 },
        ],
        { text: "Check valve", fontSize: 12 },
      ),
      item(version, "item_stamp", "stamp", [{ x: 340, y: 420 }], {
        text: version >= 30 ? "APPROVED 2026-01-01" : "APPROVED",
        // Schema 30: the resolved snapshot above plus its token template.
        ...(version >= 30
          ? {
              dynamicText: {
                template: "APPROVED {date}",
                resolved: "APPROVED 2026-01-01",
                resolvedAt: NOW,
              },
            }
          : {}),
      }),
      item(
        version,
        "item_cloud",
        "cloud",
        [
          { x: 300, y: 450 },
          { x: 360, y: 450 },
          { x: 330, y: 490 },
        ],
        { text: "Rev A", cloudRadius: 8 },
      ),
      item(version, "item_delta", "delta", [{ x: 380, y: 450 }], { text: "A" }),
    );
  }
  if (version >= 13) {
    items.push(
      item(version, "item_symbol", "symbol", [{ x: 240, y: 250 }], {
        color: "#e30613",
        symbolId: "fire.extinguisher",
        status: "approved",
        ...(version >= 14 ? { symbolSize: 32 } : {}),
        ...(version >= 23 ? { tag: "FE-01", tagOffset: { x: 10, y: -12 } } : {}),
      }),
    );
  }
  if (version >= 28) {
    items.push(
      item(
        version,
        "item_schedule",
        "schedule",
        [
          { x: 300, y: 600 },
          { x: 520, y: 720 },
        ],
        {
          scheduleId: "sched_rooms",
          rowStart: 3,
          rowLimit: 12,
          showHeader: false,
          showTotals: true,
          fontSize: 9,
        },
      ),
    );
  }
  if (version >= 23) {
    items.push(
      item(
        version,
        "item_polyline",
        "polyline",
        [
          { x: 100, y: 520 },
          { x: 180, y: 520 },
          { x: 180, y: 560 },
        ],
        { color: "#3b82f6", lineTypeId: "line_supply" },
      ),
      item(
        version,
        "item_rail",
        "rail",
        [
          { x: 100, y: 600 },
          { x: 260, y: 600 },
        ],
        {
          color: "#3b82f6",
          rows: [
            { id: "row_1", label: "K1", legend: "Supply" },
            { id: "row_2", label: "K2", legend: "Exhaust" },
          ],
          rowSpacing: 14,
        },
      ),
      item(
        version,
        "item_textbox",
        "textbox",
        [
          { x: 280, y: 520 },
          { x: 420, y: 570 },
        ],
        {
          text: "Bold note",
          runs: [{ text: "Bold", bold: true }, { text: " note" }],
          textBackground: "white",
          padding: 6,
        },
      ),
    );
  }
  return items;
}

function pageState(version, index) {
  if (index === 1) {
    return {
      ...(version >= 11 ? { name: "Ground floor" } : {}),
      ...(version >= 12 ? { building: "House A", floor: "Floor 1" } : {}),
      calibration: {
        id: "cal_fixture",
        p1: { x: 0, y: 0 },
        p2: { x: 100, y: 0 },
        knownLength: 10,
        unit: "m",
        pointsPerMeter: 10,
        createdAt: NOW,
      },
      ...(version >= 17
        ? {
            ocr: {
              text: "Legacy OCR text",
              words: [
                {
                  text: "Legacy",
                  x: 10,
                  y: 10,
                  width: 40,
                  height: 12,
                  confidence: 90,
                },
              ],
              engine: "tesseract",
              languages: "eng",
              generatedAt: NOW,
              documentSha256: MAIN_SHA,
              sourcePage: 1,
              width: 600,
              height: 800,
            },
          }
        : {}),
    };
  }
  if (index === 2) {
    const state = {
      ...(version >= 11 ? { name: "Upper floor" } : {}),
      ...(version >= 12 ? { building: "House A", floor: "Floor 2" } : {}),
    };
    if (version >= 4) {
      state.calibration = {
        id: "cal_manual",
        source: "manual",
        ratio: 100,
        pointsPerMeter: 28.34645669,
        createdAt: NOW,
      };
      state.scaleLocked = true;
    }
    return state;
  }
  if (index === 4) return { name: "Operation card" };
  return {};
}

function documentsFor(version, rich) {
  const mainPageCount = version >= 7 ? 3 : 2;
  const excludedPages = version >= 7 ? [3] : undefined;
  const documents = [mainDocument(version, mainPageCount, excludedPages)];
  if (version >= 6) documents.push(scanDocument(version));
  if (rich) documents.push(templateDocument());
  return documents;
}

function includedPages(documents) {
  const pages = [];
  for (const document of documents) {
    const excluded = new Set(document.excludedPages ?? []);
    for (let localPage = 1; localPage <= document.pageCount; localPage += 1) {
      if (excluded.has(localPage)) continue;
      pages.push({ documentId: document.id, localPage });
    }
  }
  return pages;
}

function layersFor(version) {
  const draw = {
    id: "layer_draw",
    name: "Markups",
    kind: "draw",
    visible: true,
    locked: false,
    opacity: 1,
    color: "#f2a93b",
    items: drawingItems(version),
  };
  const measure = {
    id: "layer_measure",
    name: "Measurements",
    kind: "measure",
    visible: true,
    locked: false,
    opacity: 1,
    color: "#e30613",
    items: measurementItems(version),
  };
  // Schema 26 adds an optional parent layer. The fixture keeps a real group so
  // the corpus proves that a persisted hierarchy survives the ladder.
  const group =
    version >= 26
      ? {
          id: "layer_group",
          name: "Room measurements",
          kind: "measure",
          visible: true,
          locked: false,
          opacity: 1,
          color: "#e30613",
          items: [],
        }
      : null;
  if (group) measure.parentId = group.id;
  const layers = group ? [draw, group, measure] : [draw, measure];
  if (version >= 11) {
    for (const layer of layers) {
      layer[version >= 24 ? "homePageId" : "homePage"] = pageRef(version, 1);
    }
    draw.pageState = {
      [pageRef(version, 2)]: { visible: false },
    };
    if (group) group.pageState = { [pageRef(version, 2)]: { locked: true } };
  }
  return layers;
}

function settingsFor(version) {
  const settings = {
    lengthUnit: "m",
    areaUnit: "m2",
    showGrid: false,
    showCalibration: true,
    snapToGeometry: true,
  };
  if (version >= 3) {
    settings.quantity = {
      defaultCategoryId: "cat_other",
      wastePercent: 5,
      roundingStep: 0.5,
    };
  }
  if (version >= 4) settings.snapTolerancePx = 10;
  if (version >= 8) settings.stampPresets = ["APPROVED", "FOR INFORMATION"];
  if (version >= 10) settings.smartLengthUnits = true;
  if (version >= 15) {
    settings.labelSize = 7;
    settings.compactAreaLabels = true;
  }
  if (version >= 28) {
    settings.summary = {
      cards: [
        { id: "rooms", visible: true },
        { id: "area", visible: true },
        { id: "wallLength", visible: false },
        { id: "doors", visible: true },
      ],
    };
  }
  return settings;
}

function categoriesFor(version) {
  if (version < 3) return undefined;
  return [
    {
      id: "cat_floor",
      name: "Floor",
      wastePercent: 10,
      roundingStep: 0.5,
      ...(version >= 28 ? { summaryRole: "floor" } : {}),
    },
    { id: "cat_other", name: "Other", ...(version >= 28 ? { summaryRole: "other" } : {}) },
  ];
}

function countTypesFor(version) {
  if (version < 20) return undefined;
  return [
    {
      id: "door",
      label: "Door",
      glyph: "door",
      ...(version >= 28 ? { summaryRole: "door" } : {}),
    },
    {
      id: "window",
      label: "Window",
      glyph: "window",
      ...(version >= 28 ? { summaryRole: "window" } : {}),
    },
    {
      id: "valve",
      label: "Valve",
      glyph: "fixture",
      ...(version >= 28 ? { summaryRole: "fixture" } : {}),
    },
    {
      id: "other",
      label: "Other",
      glyph: "other",
      ...(version >= 28 ? { summaryRole: "other" } : {}),
    },
  ];
}

function countPresetsFor(version) {
  if (version < 21) return undefined;
  return [
    {
      id: "preset_valve",
      countType: "valve",
      categoryId: "cat_other",
      room: "Room A",
      quantity: 2,
    },
  ];
}

function lineTypesFor(version) {
  if (version < 23) return undefined;
  return [
    { id: "line_supply", name: "Supply air", color: "#3b82f6", widthPt: 2.5, style: "solid" },
    { id: "line_exhaust", name: "Exhaust air", color: "#f97316", widthPt: 2, style: "dashed" },
  ];
}

function assetsFor(version) {
  if (version < 5) return undefined;
  const assets = {
    asset_logo: {
      id: "asset_logo",
      name: "Legacy logo.png",
      mime: "image/png",
      width: 1,
      height: 1,
      byteSize: 68,
      data: PNG_DATA,
      ...(version >= 31 ? { kind: "png", sha256: PNG_SHA } : {}),
    },
  };
  if (version >= 31) {
    const artwork = svgArtworkFor(version);
    assets.asset_svg_mark = {
      id: "asset_svg_mark",
      name: "Inspection mark.svg",
      kind: "svg",
      mime: "image/svg+xml",
      sha256: svgShaFor(version),
      width: 24,
      height: 24,
      byteSize: Buffer.byteLength(canonicalJson(artwork), "utf8"),
      data: "",
      svg: artwork,
    };
  }
  if (version >= 33) {
    assets.asset_raw_svg_badge = {
      id: "asset_raw_svg_badge",
      name: "Raw badge.svg",
      kind: "rawSvg",
      mime: "image/svg+xml",
      sha256: RAW_SVG_SHA,
      width: 12,
      height: 10,
      byteSize: RAW_SVG_BYTES.length,
      data: RAW_SVG_DATA,
    };
  }
  return assets;
}

function markupsViewsFor(version) {
  if (version < 12) return undefined;
  return [
    {
      id: "view_legacy",
      name: "Legacy view",
      columns: ["name", "page", "category", "countType"],
      pageFilter: "all",
      typeFilter: "all",
      categoryId: "cat_floor",
      symbolCategory: null,
      countType: version >= 21 ? "valve" : null,
      search: "legacy",
      groupBy: version >= 21 ? ["countType", "room"] : [],
      sort: { column: "name", direction: "asc" },
    },
  ];
}

function fieldDefinitionsFor(version) {
  if (version < 28) return undefined;
  return [
    {
      id: FIELD_FIRE,
      key: "fire_class",
      label: "Fire class",
      type: "enum",
      scope: "measurement",
      options: [
        { id: "EI30", label: "EI 30" },
        { id: "EI60", label: "EI 60" },
      ],
      order: 0,
    },
    {
      id: FIELD_CONDITION,
      key: "condition",
      label: "Condition",
      type: "number",
      scope: "space",
      order: 0,
      validation: { min: 1, max: 5 },
    },
  ];
}

function fieldSetsFor(version) {
  if (version < 28) return undefined;
  return [
    {
      id: "fset_fire",
      name: "Fire",
      scope: "measurement",
      fieldIds: [FIELD_FIRE],
    },
  ];
}

function spacesFor(version) {
  if (version < 28) return undefined;
  return [
    {
      id: "space_room",
      kind: "room",
      name: "Room A",
      number: "101",
      floor: "Floor 1",
      usage: "Office",
      status: "active",
      areaMode: "measured",
      pageId: pageRef(version, 1),
      custom: { [FIELD_CONDITION]: 3 },
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];
}

function schedulesFor(version) {
  if (version < 28) return undefined;
  return [
    {
      id: "sched_rooms",
      name: "Rooms",
      source: "spaces",
      rowMode: "items",
      columns: [
        { id: "col_number", field: "number", label: "Number", visible: true },
        { id: "col_name", field: "name", label: "Name", visible: true },
        { id: "col_area", field: "area", format: "unit", visible: true },
      ],
      filters: {},
      groupBy: "floor",
      sort: [{ field: "number", direction: "asc" }],
      totals: [{ field: "area", op: "sum" }],
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];
}

function takeoffTemplatesFor(version) {
  if (version < 29) return undefined;
  // Schema 29: one stored template holding by-value copies of the fixture's
  // own definitions, exactly as a snapshot built from this project looks.
  return [
    {
      id: "template_doors_floors",
      name: "Doors and floors",
      snapshot: {
        version: 1,
        categories: categoriesFor(version),
        countTypes: countTypesFor(version),
        fieldDefinitions: fieldDefinitionsFor(version),
        fieldSets: fieldSetsFor(version),
        schedules: schedulesFor(version),
        summary: settingsFor(version).summary,
        quantity: settingsFor(version).quantity,
      },
    },
  ];
}

function toolChestFor(version) {
  if (version < 30) return undefined;
  // Schema 30: one project tool set with mixed tool types and a template
  // reference (id + owner only, never a snapshot) to the fixture's own
  // schema-29 takeoff template.
  return {
    version: 1,
    sets: [
      {
        id: "toolset_fixture",
        name: "Fixture tools",
        icon: "toolbox",
        color: "#1971c2",
        tags: ["fixture", "legacy"],
        description: "Migration corpus tool set.",
        favorite: true,
        order: 0,
        revision: 2,
        updatedAt: NOW,
        ...(version >= 34
          ? {
              groups: [
                { id: "toolgroup_length", name: "Measurements", order: 0 },
                { id: "toolgroup_marks", name: "Marks", order: 1 },
              ],
            }
          : {}),
        tools: [
          {
            id: "tool_measure_length",
            name: "Floor length",
            type: "measure",
            mode: "properties",
            ...(version >= 34 ? { groupId: "toolgroup_length" } : {}),
            payload: {
              measurementKind: "length",
              categoryId: "cat_floor",
              room: "Room A",
              color: "#e30613",
              strokeWidth: 2,
            },
            tags: ["measure"],
            favorite: false,
            createdAt: NOW,
            updatedAt: NOW,
          },
          {
            id: "tool_stamp_reviewed",
            name: "Reviewed stamp",
            type: "stamp",
            mode: "copy",
            ...(version >= 34 ? { groupId: "toolgroup_marks" } : {}),
            payload: {
              color: "#2f9e44",
              fontSize: 12,
              textTemplate: "Reviewed {user} {date}",
              itemTemplate: {
                kind: "stamp",
                points: [{ x: 0, y: 0 }],
                color: "#2f9e44",
                strokeWidth: 2,
                text: "Reviewed 2026-01-01",
                fontSize: 12,
                dynamicText: {
                  template: "Reviewed {user} {date}",
                  resolved: "Reviewed 2026-01-01",
                  resolvedAt: NOW,
                },
              },
            },
            tags: ["stamp"],
            favorite: true,
            createdAt: NOW,
            updatedAt: NOW,
          },
          {
            id: "tool_template_ref",
            name: "Doors and floors template",
            type: "templateRef",
            mode: "apply",
            templateRef: { owner: "project", templateId: "template_doors_floors" },
            tags: ["template"],
            favorite: false,
            createdAt: NOW,
            updatedAt: NOW,
          },
          ...(version >= 31
            ? [
                {
                  id: "tool_image_logo",
                  name: "Legacy logo decal",
                  type: "image",
                  mode: "copy",
                  payload: {
                    assetHash: PNG_SHA,
                    assetKind: "png",
                    widthPt: 60,
                    heightPt: 40,
                    rotation: 0,
                    opacity: 0.8,
                    imageMode: "background",
                  },
                  tags: ["image"],
                  favorite: false,
                  createdAt: NOW,
                  updatedAt: NOW,
                },
                {
                  id: "tool_svg_mark",
                  name: "Inspection mark",
                  type: "svg",
                  mode: "copy",
                  payload: {
                    assetHash: svgShaFor(version),
                    assetKind: "svg",
                    widthPt: 48,
                    heightPt: 48,
                    rotation: 0,
                    opacity: 1,
                  },
                  tags: ["svg"],
                  favorite: false,
                  createdAt: NOW,
                  updatedAt: NOW,
                },
                {
                  id: "tool_field_set",
                  name: "Fire fields",
                  type: "fieldSet",
                  mode: "apply",
                  payload: {
                    fieldSet: {
                      version: 1,
                      name: "Fire fields",
                      fieldDefinitions: fieldDefinitionsFor(version),
                      fieldSets: fieldSetsFor(version),
                      defaults: { [FIELD_FIRE]: "EI30" },
                    },
                  },
                  tags: ["fields"],
                  favorite: false,
                  createdAt: NOW,
                  updatedAt: NOW,
                },
                {
                  id: "tool_selection_mark",
                  name: "Marked note",
                  type: "selection",
                  mode: "copy",
                  payload: {
                    selection: {
                      version: 1,
                      anchor: { x: 10, y: 10 },
                      items: [
                        {
                          kind: "rect",
                          points: [
                            { x: 0, y: 0 },
                            { x: 30, y: 20 },
                          ],
                          color: "#e30613",
                          strokeWidth: 2,
                        },
                        {
                          kind: "text",
                          points: [{ x: 4, y: 6 }],
                          color: "#1a2024",
                          strokeWidth: 1,
                          text: "Check",
                          fontSize: 10,
                        },
                      ],
                    },
                  },
                  tags: ["composition"],
                  favorite: false,
                  createdAt: NOW,
                  updatedAt: NOW,
                },
                ...(version >= 33
                  ? [
                      {
                        id: "tool_raw_svg_badge",
                        name: "Raw SVG badge",
                        type: "svg",
                        mode: "copy",
                        payload: {
                          assetHash: RAW_SVG_SHA,
                          assetKind: "rawSvg",
                          widthPt: 9,
                          heightPt: 7.5,
                          rotation: 0,
                          opacity: 1,
                        },
                        tags: ["raw-svg"],
                        favorite: false,
                        createdAt: NOW,
                        updatedAt: NOW,
                      },
                    ]
                  : []),
              ]
            : []),
        ],
      },
    ],
  };
}

function metadataFor(version) {
  if (version < 22) return undefined;
  return {
    facility: "Legacy facility",
    client: "Legacy client",
    projectNumber: "2026-159",
    revision: "A",
    preparedBy: "Fixture generator",
    reportDate: "2026-01-01",
    notes: "Migration corpus fixture.",
    reportTitle: "Legacy quantities",
  };
}

function buildFixture(version, { rich = false } = {}) {
  const documents = documentsFor(version, rich);
  const pages = includedPages(documents);
  const project = {
    schemaVersion: version,
    id: `prj_schema_${version}`,
    name: `Schema ${version} fixture`,
    ...(version >= 6 ? { documents } : { document: documents[0] }),
    settings: settingsFor(version),
  };
  const categories = categoriesFor(version);
  if (categories) project.categories = categories;
  const countTypes = countTypesFor(version);
  if (countTypes) project.countTypes = countTypes;
  const countPresets = countPresetsFor(version);
  if (countPresets) project.countPresets = countPresets;
  const lineTypes = lineTypesFor(version);
  if (lineTypes) project.lineTypes = lineTypes;
  const fieldDefinitions = fieldDefinitionsFor(version);
  if (fieldDefinitions) project.fieldDefinitions = fieldDefinitions;
  const fieldSets = fieldSetsFor(version);
  if (fieldSets) project.fieldSets = fieldSets;
  const spaces = spacesFor(version);
  if (spaces) project.spaces = spaces;
  const schedules = schedulesFor(version);
  if (schedules) project.schedules = schedules;
  const takeoffTemplates = takeoffTemplatesFor(version);
  if (takeoffTemplates) project.takeoffTemplates = takeoffTemplates;
  const toolChest = toolChestFor(version);
  if (toolChest) project.toolChest = toolChest;
  const assets = assetsFor(version);
  if (assets) project.assets = assets;
  if (version >= 24) {
    project.pages = pages.map((entry, index) => {
      const record = {
        id: pageRef(version, index + 1),
        documentId: entry.documentId,
        localPage: entry.localPage,
        state: pageState(version, index + 1),
      };
      if (version >= 25 && index === 0) {
        record.provenance = {
          sourceProjectId: "prj_source",
          sourceRevisionSha256: "c".repeat(64),
          sourceRevisionSize: 4096,
          sourceRevisionModifiedAt: NOW,
          sourcePageId: "page_source_1",
          importedAt: NOW,
          appVersion: "0.22.4",
        };
      }
      return record;
    });
  } else {
    project.pages = Object.fromEntries(
      pages.map((_entry, index) => [String(index + 1), pageState(version, index + 1)]),
    );
  }
  const markupsViews = markupsViewsFor(version);
  if (markupsViews) project.markupsViews = markupsViews;
  const metadata = metadataFor(version);
  if (metadata) project.metadata = metadata;
  if (version >= 22) project.reportLogoAssetId = "asset_logo";
  project.layers = layersFor(version);
  project.activeLayerId = "layer_measure";
  project.createdAt = NOW;
  project.updatedAt = NOW;
  return project;
}

function write(name, value) {
  writeFileSync(path.join(output, name), `${JSON.stringify(value, null, 2)}\n`);
}

for (let version = 1; version <= 22; version += 1) {
  write(`schema-${version}.gridscalr`, buildFixture(version));
}
write("schema-23-full.gridscalr", buildFixture(23, { rich: true }));
write("schema-24-full.gridscalr", buildFixture(24, { rich: true }));
write("schema-25.gridscalr", buildFixture(25, { rich: true }));
write("schema-26.gridscalr", buildFixture(26, { rich: true }));
write("schema-27.gridscalr", buildFixture(27, { rich: true }));
write("schema-28.gridscalr", buildFixture(28, { rich: true }));
write("schema-29.gridscalr", buildFixture(29, { rich: true }));
write("schema-30.gridscalr", buildFixture(30, { rich: true }));
write("schema-31.gridscalr", buildFixture(31, { rich: true }));
write("schema-32.gridscalr", buildFixture(32, { rich: true }));
write("schema-33.gridscalr", buildFixture(33, { rich: true }));
write("schema-34.gridscalr", buildFixture(34, { rich: true }));

console.log("Wrote schema 1-22, schema-23-full through schema-34 fixtures.");
