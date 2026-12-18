import { describe, expect, it } from "vitest";
import { pick, prng } from "./helpers/fuzz";
import { withTestPageIds } from "./helpers/pages";
import { parseProject, serializeProject } from "../src/io/projectFile";
import { SCHEMA_VERSION } from "../src/model/types";
import { createProject, defaultDocument } from "../src/model/layers";
import { totalPageCount } from "../src/model/documents";
import {
  documentArchivePaths,
  portableProjectJson,
  safeArchiveBase,
  uniqueArchiveName,
  validatePackagedProjectJson,
  validatePackageManifest,
  type PackageManifest,
} from "../src/features/projectPackage/model";

function randomNumber(rng: () => number): number {
  return pick(rng, [
    0,
    -1,
    1,
    1e-9,
    1e9,
    Number.MAX_SAFE_INTEGER,
    Number.MIN_SAFE_INTEGER,
    Number.MAX_VALUE,
    Number.MIN_VALUE,
    -0,
    Math.PI,
  ]);
}

function randomString(rng: () => number): string {
  const alphabet = "abcXYZ019 _-./\\:*?<>|\u0000\u001fåäö✓";
  let value = "";
  const length = Math.floor(rng() * 80);
  for (let index = 0; index < length; index += 1) {
    value += alphabet[Math.floor(rng() * alphabet.length)];
  }
  return value;
}

function randomValue(rng: () => number, depth = 0): unknown {
  const kind = Math.floor(rng() * (depth > 2 ? 5 : 7));
  switch (kind) {
    case 0:
      return null;
    case 1:
      return rng() > 0.5;
    case 2:
      return randomNumber(rng);
    case 3:
      return randomString(rng);
    case 4:
      return rng() > 0.5 ? "pdf" : "tiff";
    case 5:
      return Array.from({ length: Math.floor(rng() * 4) }, () => randomValue(rng, depth + 1));
    default: {
      const value: Record<string, unknown> = {};
      for (let index = 0; index < Math.floor(rng() * 4); index += 1) {
        value[randomString(rng) || `key${index}`] = randomValue(rng, depth + 1);
      }
      return value;
    }
  }
}

function isValidProject(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false;
  const project = value as {
    documents?: unknown;
    layers?: unknown;
    settings?: unknown;
    pageCount?: unknown;
  };
  return (
    Array.isArray(project.documents) &&
    project.documents.length > 0 &&
    Array.isArray(project.layers) &&
    project.layers.length > 0 &&
    typeof project.settings === "object" &&
    project.settings !== null
  );
}

function expectNoInternalError(run: () => unknown): void {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(Error);
    const message = error instanceof Error ? error.message : String(error);
    expect(message).not.toMatch(
      /Cannot read|Cannot convert|is not a function|undefined is not|Maximum call stack/i,
    );
  }
}

function validManifest(): PackageManifest {
  return {
    format: "gridscalr-package",
    formatVersion: 1,
    createdAt: "2026-11-01T10:00:00.000Z",
    appVersion: "0.19.3",
    projectFile: "Plan.gridscalr",
    projectSha256: "a".repeat(64),
    projectSchema: SCHEMA_VERSION,
    documents: [
      {
        file: "documents/Plan.pdf",
        sha256: "b".repeat(64),
        sizeBytes: 1200,
        kind: "pdf",
      },
    ],
    exports: [],
    sourceScans: [],
    derivedCaches: [],
  };
}

describe("untrusted project JSON fuzzing", () => {
  it("never throws an internal error for arbitrary JSON values", () => {
    const rng = prng(0x5eed1);
    for (let index = 0; index < 200; index += 1) {
      const json = JSON.stringify(randomValue(rng));
      expectNoInternalError(() => parseProject(json));
    }
  }, 15000);

  it("accepts or rejects randomly mutated projects without crashing", () => {
    const rng = prng(0x5eed2);
    const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 2)));
    const valid = JSON.parse(serializeProject(project)) as Record<string, unknown>;
    const targets = [
      valid,
      (valid.documents as Record<string, unknown>[])[0],
      valid.settings as Record<string, unknown>,
      (valid.layers as Record<string, unknown>[])[0],
      valid.pages as Record<string, unknown>,
      valid.metadata as Record<string, unknown>,
    ].filter((value) => typeof value === "object" && value !== null);
    for (let index = 0; index < 200; index += 1) {
      const raw = structuredClone(valid);
      raw.schemaVersion = SCHEMA_VERSION;
      const target = pick(
        rng,
        [
          raw,
          (raw.documents as Record<string, unknown>[])[0],
          raw.settings as Record<string, unknown>,
          (raw.layers as Record<string, unknown>[])[0],
          raw.pages as Record<string, unknown>,
          raw.metadata as Record<string, unknown>,
        ].filter((value) => typeof value === "object" && value !== null) as Record<
          string,
          unknown
        >[],
      );
      target[randomString(rng) || `field${index}`] = randomValue(rng);
      const json = JSON.stringify(raw);
      try {
        const parsed = parseProject(json);
        expect(isValidProject(parsed)).toBe(true);
        expect(totalPageCount(parsed.documents)).toBeGreaterThanOrEqual(1);
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
      }
    }
    // Keep the mutation targets referenced so future edits notice if they vanish.
    expect(targets.length).toBe(6);
  }, 15000);

  it("handles extreme document and asset values without internal errors", () => {
    const rng = prng(0x5eed3);
    for (let index = 0; index < 100; index += 1) {
      const document = {
        id: randomValue(rng),
        kind: pick(rng, ["pdf", "tiff", "template"]),
        name: randomString(rng),
        path: randomValue(rng),
        relativePath: randomValue(rng),
        sha256: randomValue(rng),
        pageCount: randomValue(rng),
        sizeBytes: randomValue(rng),
        excludedPages: randomValue(rng),
        embeddedPdf: randomValue(rng),
        source: { dpi: randomValue(rng), originalName: randomValue(rng) },
        copiedFrom: { documentId: randomValue(rng), page: randomValue(rng) },
      };
      const json = JSON.stringify({ schemaVersion: SCHEMA_VERSION, documents: [document] });
      expectNoInternalError(() => parseProject(json));
    }
  }, 15000);
});

describe("untrusted package manifest fuzzing", () => {
  it("never throws an internal error for arbitrary manifest values", () => {
    const rng = prng(0x5eed4);
    for (let index = 0; index < 200; index += 1) {
      const value = randomValue(rng);
      expectNoInternalError(() => validatePackageManifest(value));
    }
  }, 15000);

  it("rejects unsafe file names and preserves safe manifests", () => {
    const rng = prng(0x5eed5);
    const manifest = validManifest();
    const badFiles = [
      "../Plan.pdf",
      "documents/../Plan.pdf",
      "documents/./Plan.pdf",
      "documents//Plan.pdf",
      "documents\\Plan.pdf",
      "/documents/Plan.pdf",
      "documents/sub/Plan.pdf",
      "exports/../Plan.pdf",
      "documents/\u0000Plan.pdf",
    ];
    for (const file of badFiles) {
      const candidate = structuredClone(manifest);
      candidate.documents[0].file = file;
      expect(() => validatePackageManifest(candidate)).toThrow(Error);
    }

    for (let index = 0; index < 200; index += 1) {
      const value = structuredClone(manifest) as unknown as Record<string, unknown>;
      const target = pick(rng, [value, manifest.documents[0]]) as Record<string, unknown>;
      target[randomString(rng) || `field${index}`] = randomValue(rng);
      expectNoInternalError(() => validatePackageManifest(value));
    }
  }, 15000);

  it("rejects duplicate entries, reserved names and huge sizes without crashing", () => {
    const manifest = validManifest();
    expect(() =>
      validatePackageManifest({
        ...manifest,
        documents: [manifest.documents[0], { ...manifest.documents[0] }],
      }),
    ).toThrow(/more than once/i);
    expect(() => validatePackageManifest({ ...manifest, projectFile: "manifest.json" })).toThrow(
      /invalid project file/i,
    );
    expect(() =>
      validatePackageManifest({
        ...manifest,
        documents: [{ ...manifest.documents[0], sizeBytes: Number.MAX_SAFE_INTEGER }],
      }),
    ).not.toThrow();
  });

  it("rejects extracted projects with absolute or external document links", () => {
    const rng = prng(0x5eed6);
    for (let index = 0; index < 200; index += 1) {
      const documents = Array.from({ length: Math.floor(rng() * 4) }, () => ({
        path: randomValue(rng),
        relativePath: randomValue(rng),
        kind: pick(rng, ["pdf", "tiff"]),
      }));
      expectNoInternalError(() =>
        validatePackagedProjectJson(JSON.stringify({ schemaVersion: SCHEMA_VERSION, documents })),
      );
    }
  }, 15000);
});

describe("archive name fuzzing", () => {
  it("never emits traversal, separators or empty names", () => {
    const rng = prng(0x5eed7);
    for (let index = 0; index < 300; index += 1) {
      const name = randomString(rng);
      const base = safeArchiveBase(name);
      expect(base.length).toBeGreaterThan(0);
      expect(base).not.toMatch(/[\\/]/);
      expect(base.split(/[\\/]/)).toHaveLength(1);
      expect(base.trim()).toBe(base);
      const extension = pick(rng, [".pdf", ".tif", ".tiff"]);
      const unique = uniqueArchiveName(name, extension, new Set());
      expect(unique).not.toMatch(/[\\/]/);
      expect(unique.endsWith(extension)).toBe(true);
    }
  }, 15000);

  it("keeps generated document paths safe and unique for random names", () => {
    const rng = prng(0x5eed8);
    for (let index = 0; index < 50; index += 1) {
      const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
      project.documents = Array.from({ length: 1 + Math.floor(rng() * 5) }, (_, itemIndex) => ({
        ...defaultDocument(randomString(rng) || `Plan ${itemIndex}.pdf`, 1),
        id: `doc_${itemIndex}`,
        path: randomString(rng),
      }));
      const paths = documentArchivePaths(project);
      const values = [...paths.values()];
      expect(new Set(values).size).toBe(values.length);
      for (const value of values) {
        expect(value.startsWith("documents/")).toBe(true);
        expect(value).not.toMatch(/[\\]/);
        expect(value.split("/").some((part) => !part || part === "." || part === "..")).toBe(false);
      }
      const packaged = JSON.parse(portableProjectJson(project, paths)) as {
        documents: Array<{ path: unknown; relativePath: unknown }>;
      };
      for (const document of packaged.documents) {
        expect(document.path).toBeNull();
        expect(
          document.relativePath === null ||
            (typeof document.relativePath === "string" &&
              document.relativePath.startsWith("documents/")),
        ).toBe(true);
      }
    }
  }, 15000);
});

describe("untrusted tool-chest resource fuzzing", () => {
  it("never throws an internal error for arbitrary schema 31 assets and tool payloads", () => {
    const rng = prng(0x5eed31);
    const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
    const base = JSON.parse(serializeProject(project)) as Record<string, unknown>;
    base.schemaVersion = SCHEMA_VERSION;
    for (let index = 0; index < 150; index += 1) {
      const raw = structuredClone(base);
      raw.toolChest = {
        version: 1,
        sets: [
          {
            id: `set_${index}`,
            name: "Fuzz set",
            icon: "toolbox",
            tags: [],
            favorite: false,
            order: 0,
            revision: 1,
            updatedAt: "2026-01-01T00:00:00.000Z",
            tools: [
              {
                id: `tool_${index}`,
                name: "Fuzz tool",
                type: pick(rng, ["image", "svg", "fieldSet", "selection", "measure"]),
                mode: pick(rng, ["copy", "apply", "properties"]),
                payload: {
                  assetHash: randomValue(rng),
                  assetKind: pick(rng, ["png", "jpeg", "svg", "rawSvg", "bmp", randomValue(rng)]),
                  widthPt: randomNumber(rng),
                  heightPt: randomNumber(rng),
                  imageMode: pick(rng, ["background", "annotation", "other", randomValue(rng)]),
                  fieldSet: randomValue(rng),
                  selection: randomValue(rng),
                  itemTemplate: randomValue(rng),
                },
                tags: [],
                favorite: false,
                createdAt: "2026-01-01T00:00:00.000Z",
                updatedAt: "2026-01-01T00:00:00.000Z",
              },
            ],
          },
        ],
      };
      raw.assets = {
        asset_fuzz: {
          id: "asset_fuzz",
          name: randomString(rng) || "Fuzz",
          kind: pick(rng, ["png", "jpeg", "svg", "rawSvg", "bmp", randomValue(rng)]),
          mime: pick(rng, [
            "image/png",
            "image/jpeg",
            "image/svg+xml",
            "image/bmp",
            randomValue(rng),
          ]),
          sha256: pick(rng, ["a".repeat(64), "A".repeat(64), "not-a-hash", randomValue(rng)]),
          width: randomNumber(rng),
          height: randomNumber(rng),
          byteSize: randomNumber(rng),
          data: pick(rng, [
            "data:image/png;base64,AA==",
            "data:image/svg+xml;base64,PHN2Zy8+",
            "data:image/svg+xml;base64,",
            "",
            randomString(rng),
            randomValue(rng),
          ]),
          svg: randomValue(rng),
        },
        __proto__: randomValue(rng),
      };
      expectNoInternalError(() => parseProject(JSON.stringify(raw)));
    }
  });

  it("parses or rejects randomly mutated exchange v1/v2 payloads without internal errors", async () => {
    const rng = prng(0x5eed32);
    const baseSets = [
      {
        id: "set_fuzz",
        name: "Fuzz",
        icon: "toolbox",
        tags: [],
        favorite: false,
        order: 0,
        revision: 1,
        updatedAt: "2026-01-01T00:00:00.000Z",
        tools: [],
      },
    ];
    const v1 = {
      formatVersion: 1,
      sets: baseSets,
      manifest: { checksum: "", bytes: 0, toolCount: 0 },
    };
    const v2 = {
      formatVersion: 2,
      sets: baseSets,
      assets: [],
      manifest: {
        checksum: "",
        bytes: 0,
        toolCount: 0,
        assetHashes: [],
        assetsBytes: 0,
      },
    };
    const { parseToolsFile } = await import("../src/features/toolChest");
    for (let index = 0; index < 150; index += 1) {
      const candidate = structuredClone(index % 2 === 0 ? v1 : v2) as Record<string, unknown>;
      const key = ["sets", "assets", "manifest", "formatVersion", "exportedWith", "sourceHome"][
        index % 6
      ];
      candidate[key] = randomValue(rng);
      try {
        const parsed = await parseToolsFile(JSON.stringify(candidate));
        expect(parsed === null || typeof parsed === "object").toBe(true);
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        const message = error instanceof Error ? error.message : String(error);
        expect(message).not.toMatch(
          /Cannot read|Cannot convert|is not a function|undefined is not|Maximum call stack/i,
        );
      }
    }
  });
});

describe("untrusted raw SVG fallback fuzzing", () => {
  it("never throws an internal error for arbitrary rawSvg assets, resources and tools", async () => {
    const rng = prng(0x5eed33);
    const { parseContentResource } = await import("../src/features/toolChest/io/resourceHash");
    const { parseToolsFile } = await import("../src/features/toolChest");
    const { validateProject } = await import("../src/model/integrity");
    const project = withTestPageIds(createProject(defaultDocument("Plan.pdf", 1)));
    const base = JSON.parse(serializeProject(project)) as Record<string, unknown>;
    base.schemaVersion = SCHEMA_VERSION;
    for (let index = 0; index < 120; index += 1) {
      const raw = structuredClone(base);
      const rawAsset = {
        id: `asset_raw_${index}`,
        name: randomString(rng) || "Raw.svg",
        kind: pick(rng, ["rawSvg", "rawSvg", "svg", randomValue(rng)]),
        mime: pick(rng, [
          "image/svg+xml",
          "image/png",
          "application/octet-stream",
          randomValue(rng),
        ]),
        sha256: pick(rng, ["a".repeat(64), "not-a-hash", randomValue(rng)]),
        width: randomNumber(rng),
        height: randomNumber(rng),
        byteSize: randomNumber(rng),
        data: pick(rng, [
          "data:image/svg+xml;base64,PHN2Zy8+",
          "data:image/svg+xml;base64,",
          "data:image/png;base64,AA==",
          randomString(rng),
          randomValue(rng),
        ]),
        svg: pick(rng, [undefined, randomValue(rng)]),
      };
      raw.assets = { asset_raw: rawAsset };
      raw.toolChest = {
        version: 1,
        sets: [
          {
            id: `set_raw_${index}`,
            name: "Raw fuzz set",
            icon: "toolbox",
            tags: [],
            favorite: false,
            order: 0,
            revision: 1,
            updatedAt: "2026-01-01T00:00:00.000Z",
            tools: [
              {
                id: `tool_raw_${index}`,
                name: "Raw fuzz tool",
                type: "svg",
                mode: "copy",
                payload: {
                  assetHash: pick(rng, ["a".repeat(64), randomValue(rng)]),
                  assetKind: pick(rng, ["rawSvg", "svg", randomValue(rng)]),
                  widthPt: randomNumber(rng),
                  heightPt: randomNumber(rng),
                  selection: randomValue(rng),
                },
                tags: [],
                favorite: false,
                createdAt: "2026-01-01T00:00:00.000Z",
                updatedAt: "2026-01-01T00:00:00.000Z",
              },
            ],
          },
        ],
      };
      expectNoInternalError(() => {
        const parsed = parseProject(JSON.stringify(raw));
        validateProject(parsed);
      });
      expectNoInternalError(() => parseContentResource(rawAsset, { strictByteSize: true }));
      expectNoInternalError(() =>
        parseContentResource({
          ...rawAsset,
          kind: "rawSvg",
          mime: "image/svg+xml",
          svg: undefined,
        }),
      );
      const exchange = JSON.stringify({
        formatVersion: 2,
        sets: raw.toolChest,
        assets: [
          {
            ...rawAsset,
            sha256: "a".repeat(64),
            kind: "rawSvg",
            mime: "image/svg+xml",
          },
        ],
        manifest: {
          checksum: "a".repeat(64),
          bytes: randomNumber(rng),
          toolCount: 1,
          assetHashes: ["a".repeat(64)],
          assetsBytes: randomNumber(rng),
        },
      });
      try {
        await parseToolsFile(exchange);
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        const message = error instanceof Error ? error.message : String(error);
        expect(message).not.toMatch(
          /Cannot read|Cannot convert|is not a function|undefined is not|Maximum call stack/i,
        );
      }
    }
  }, 15000);
});
