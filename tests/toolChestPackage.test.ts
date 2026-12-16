// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { parseToolsFile } from "../src/features/toolChest";
import { saveLocalToolSets } from "../src/features/toolChest/io/localLibrary";
import type { ToolSet } from "../src/model/types";
import { buildToolSetExports } from "../src/features/projectPackage/toolSets";
import { DEFAULT_PACKAGE_OPTIONS } from "../src/features/projectPackage/model";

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

beforeEach(() => localStorage.clear());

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
      "exports/tools/site-tools.gridscalr-tools",
      "exports/tools/site-tools-2.gridscalr-tools",
    ]);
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
});
