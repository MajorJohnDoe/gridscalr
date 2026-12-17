// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  parseToolsFile,
  promptForPackagedToolSets,
  toolSetApproxBytes,
} from "../src/features/toolChest";
import { closeAllDialogs } from "../src/ui/dialogs";
import {
  resetLocalLibraryForTests,
  saveLocalToolSets,
} from "../src/features/toolChest/io/localLibrary";
import type { ToolSet } from "../src/model/types";
import {
  buildToolSetExports,
  localToolSetBytes,
  localToolSetOptions,
} from "../src/features/projectPackage/toolSets";
import {
  DEFAULT_PACKAGE_OPTIONS,
  PACKAGE_FORMAT,
  validatePackageManifest,
  type PackageManifest,
} from "../src/features/projectPackage/model";

const NOW = "2026-01-01T00:00:00.000Z";

function set(id: string, name: string): ToolSet {
  return {
    id,
    name,
    icon: "toolbox",
    tags: [],
    favorite: false,
    order: 0,
    revision: 1,
    updatedAt: NOW,
    tools: [
      {
        id: "tool_ref",
        name: "Template",
        type: "templateRef",
        mode: "apply",
        templateRef: { owner: "local", templateId: "local_tmpl" },
        tags: [],
        favorite: false,
        createdAt: NOW,
        updatedAt: NOW,
      },
      {
        id: "tool_measure",
        name: "Length",
        type: "measure",
        mode: "properties",
        payload: { measurementKind: "length" },
        tags: [],
        favorite: false,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
  };
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

beforeEach(() => {
  localStorage.clear();
  resetLocalLibraryForTests();
  closeAllDialogs();
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  document.body.replaceChildren();
});

describe("package local tool sets", () => {
  it("is off by default and writes only the ticked local sets without template references", async () => {
    saveLocalToolSets([set("set_a", "Site tools"), set("set_b", "Site tools")]);
    expect(await buildToolSetExports(DEFAULT_PACKAGE_OPTIONS)).toEqual([]);
    const exports = await buildToolSetExports({
      ...DEFAULT_PACKAGE_OPTIONS,
      includeLocalToolSets: true,
      localToolSetIds: ["set_a", "set_b"],
    });
    expect(exports.map((entry) => entry.archivePath)).toEqual([
      "exports/tool-site-tools.gridscalr-tools",
      "exports/tool-site-tools-2.gridscalr-tools",
    ]);
    expect(exports.every((entry) => /^exports\/[^/]+$/.test(entry.archivePath))).toBe(true);
    expect(exports.every((entry) => entry.kind === "tool-set")).toBe(true);
    for (const entry of exports) {
      const text = new TextDecoder().decode(
        Uint8Array.from(atob(entry.dataBase64), (char) => char.charCodeAt(0)),
      );
      const parsed = await parseToolsFile(text);
      expect(parsed?.checksumOk).toBe(true);
      expect(parsed?.file.sourceHome).toBe("local");
      expect(parsed?.file.sets[0].tools.map((tool) => tool.type)).toEqual(["measure"]);
    }
    // Exporting never changes the computer library.
    expect(localStorage.length).toBe(1);
  });

  it("summarises exportable counts and bytes and counts skipped template references", async () => {
    const full = set("set_a", "Site tools");
    saveLocalToolSets([full]);
    const options = localToolSetOptions();
    expect(options).toHaveLength(1);
    expect(options[0]).toMatchObject({
      id: "set_a",
      name: "Site tools",
      toolCount: 1,
      skippedTemplateRefs: 1,
    });
    expect(options[0].sizeBytes).toBeLessThan(toolSetApproxBytes(full));
    expect(
      localToolSetBytes({
        ...DEFAULT_PACKAGE_OPTIONS,
        includeLocalToolSets: true,
        localToolSetIds: ["set_a"],
      }),
    ).toBe(options[0].sizeBytes);
    expect(localToolSetBytes(DEFAULT_PACKAGE_OPTIONS)).toBe(0);

    const exports = await buildToolSetExports({
      ...DEFAULT_PACKAGE_OPTIONS,
      includeLocalToolSets: true,
      localToolSetIds: ["set_a"],
    });
    const text = new TextDecoder().decode(
      Uint8Array.from(atob(exports[0].dataBase64), (char) => char.charCodeAt(0)),
    );
    const parsed = await parseToolsFile(text);
    expect(parsed?.file.sets[0].tools.map((tool) => tool.type)).toEqual(["measure"]);
  });

  it("produces export paths accepted by the package manifest validator", async () => {
    saveLocalToolSets([set("set_a", "Site tools")]);
    const exports = await buildToolSetExports({
      ...DEFAULT_PACKAGE_OPTIONS,
      includeLocalToolSets: true,
      localToolSetIds: ["set_a"],
    });
    const manifest: PackageManifest = {
      format: PACKAGE_FORMAT,
      formatVersion: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      appVersion: "1.1.0",
      projectFile: "Plan.gridscalr",
      projectSha256: "a".repeat(64),
      projectSchema: 30,
      documents: [],
      exports: exports.map((entry) => ({
        file: entry.archivePath,
        sha256: "b".repeat(64),
        sizeBytes: 10,
        kind: entry.kind,
      })),
      sourceScans: [],
      derivedCaches: [],
    };
    expect(validatePackageManifest(manifest).exports.map((entry) => entry.file)).toEqual([
      "exports/tool-site-tools.gridscalr-tools",
    ]);
    expect(() =>
      validatePackageManifest({
        ...manifest,
        exports: [{ ...manifest.exports[0], file: "exports/tools/site-tools.gridscalr-tools" }],
      }),
    ).toThrow(/unsafe file name/i);
  });

  it("reaches the recipient prompt from a package tool export and imports an independent copy", async () => {
    saveLocalToolSets([set("set_a", "Site tools")]);
    const exports = await buildToolSetExports({
      ...DEFAULT_PACKAGE_OPTIONS,
      includeLocalToolSets: true,
      localToolSetIds: ["set_a"],
    });
    const text = new TextDecoder().decode(
      Uint8Array.from(atob(exports[0].dataBase64), (char) => char.charCodeAt(0)),
    );
    localStorage.clear();
    resetLocalLibraryForTests();
    const pending = promptForPackagedToolSets([text]);
    await nextFrame();
    const house = [...document.querySelectorAll<HTMLButtonElement>(".dialog-layer button")].find(
      (button) => button.textContent?.includes("Import to computer library"),
    )!;
    house.click();
    await expect(pending).resolves.toBe(1);
    const imported = JSON.parse(localStorage.getItem("gridscalr.toolChest.v1")!) as ToolSet[];
    expect(imported).toHaveLength(1);
    expect(imported[0].name).toBe("Site tools");
    expect(imported[0].copiedFrom).toMatchObject({ store: "local", setId: "set_a" });
    expect(imported[0].id).not.toBe("set_a");
    expect(imported[0].tools[0].type).toBe("measure");
  });
});
