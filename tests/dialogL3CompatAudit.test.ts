import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "..");

function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

function block(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  if (!match) throw new Error(`Missing CSS rule for ${selector}`);
  return match[1];
}

describe("L3 legacy CSS cleanup compatibility audit (#649)", () => {
  it("covers every legacy-named geometry class still emitted without a V5 base", () => {
    const compat = read("src/styles/dialogL3Compat.css");
    const searchWrap = block(compat, ".spaces-search-wrap");
    expect(searchWrap).toContain("flex: 1 1 160px;");
    expect(searchWrap).toContain("min-width: 0;");
    expect(block(compat, ".spaces-search")).toContain("min-width: 0;");
    const fieldTitle = block(compat, ".d-card-head .field-form-title");
    expect(fieldTitle).toContain("margin: 0;");
    expect(fieldTitle).toContain("font-weight: 600;");
    expect(fieldTitle).toContain("font-size: 12px;");
    expect(fieldTitle).toContain("color: var(--dialog-text);");
    expect(compat).toMatch(
      /\.toolchest-selection-summary,\s*\.toolchest-selection-kinds\s*\{[^}]*margin: 0;/,
    );
    expect(block(compat, ".schedules-builder-save-state")).toContain("margin-top: 4px;");
    for (const [file, marker] of [
      ["src/features/spaces/ui/register.ts", "spaces-search-wrap"],
      ["src/features/fields/ui/fieldForm.ts", "field-form-title"],
      ["src/features/toolChest/ui/selectionSaveDialog.ts", "toolchest-selection-summary"],
      ["src/features/toolChest/ui/selectionSaveDialog.ts", "toolchest-selection-kinds"],
      ["src/features/schedules/ui/builder.ts", "schedules-builder-save-state"],
    ] as const) {
      expect(read(file), `${file} emits ${marker}`).toContain(marker);
    }
  });

  it("keeps the removed space card wrapper out of the V5 table styles", () => {
    const compat = read("src/styles/dialogL3Compat.css");
    expect(compat).not.toContain(".space-list");
    const spaces = read("src/styles/spaces.css");
    expect(spaces).toContain(".spaces-table-wrap");
    expect(spaces).toContain("overflow-x: auto;");
    expect(spaces).toContain(".space-row:hover");
    expect(spaces).toContain(".space-row:focus-within");
    expect(spaces).toContain("background: var(--dialog-hover);");
    expect(block(spaces, ".space-path")).toContain("color: var(--dialog-text-2);");
    expect(block(spaces, ".spaces-table td.d-muted")).toContain("color: var(--dialog-text-3);");
    expect(spaces).not.toContain(".space-row-head");
    expect(spaces).not.toMatch(/position:\s*sticky/i);
    expect(spaces).not.toMatch(/\.modal\b/);
    expect(spaces).not.toMatch(/#[0-9a-f]{3,8}\b|\brgba?\s*\(/i);
    const list = read("src/features/spaces/ui/list.ts");
    expect(list).toContain("d-table-wrap");
    expect(list).not.toContain("d-card");
    expect(read("src/features/spaces/ui/row.ts")).toContain("space-source-pill");
  });

  it("keeps the manager tile geometry with the storage override and raw/SVG frames", () => {
    const managerTile = block(read("src/styles/dialogL3Pieces.css"), ".mgr-set-icon");
    expect(managerTile).toContain("display: inline-grid;");
    expect(managerTile).toContain("place-items: center;");
    expect(managerTile).toContain("flex: none;");
    expect(managerTile).toContain("width: 28px;");
    expect(managerTile).toContain("height: 28px;");
    expect(managerTile).toContain("border: 1px solid");
    expect(managerTile).toContain("border-radius: var(--radius-control);");
    expect(managerTile).toContain("background: color-mix(in srgb,");
    expect(
      block(read("src/styles/toolChestManagerStorage.css"), ".mgr-storage-table .mgr-set-icon"),
    ).toContain("height: 25px;");
    for (const file of ["sidebar.ts", "packageTab.ts", "exchangeTab.ts", "storageTabTable.ts"]) {
      expect(read(`src/features/toolChest/ui/manager/${file}`), file).toContain("mgr-set-icon");
    }
    expect(read("src/features/toolChest/ui/manager/transferDialog.ts")).toContain(
      '"d-choice-icon mgr-set-icon"',
    );
    expect(read("src/features/toolChest/ui/svgPreview.ts")).toContain(
      '"toolchest-svg-preview d-result-preview"',
    );
    expect(read("src/features/toolChest/ui/rawSvgPreview.ts")).toContain(
      '"toolchest-raw-preview d-result-preview"',
    );
    expect(read("src/styles/toolChestSvg.css")).toContain(
      ".d-result-preview .toolchest-svg-preview-img",
    );
    expect(read("src/styles/toolChestRawSvg.css")).toContain(
      ".d-result-preview .toolchest-raw-preview-img",
    );
  });
});
