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
    expect(compat).not.toContain(".spaces-search-wrap");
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
      ["src/features/takeoffWorkspace/ui/spacesRail.ts", "spaces-search"],
      ["src/features/fields/ui/fieldForm.ts", "field-form-title"],
      ["src/features/toolChest/ui/selectionSaveDialog.ts", "toolchest-selection-summary"],
      ["src/features/toolChest/ui/selectionSaveDialog.ts", "toolchest-selection-kinds"],
      ["src/features/schedules/ui/builder.ts", "schedules-builder-save-state"],
    ] as const) {
      expect(read(file), `${file} emits ${marker}`).toContain(marker);
    }
  });

  it("keeps live shared and workspace space styles token-only after the legacy table removal", () => {
    const compat = read("src/styles/dialogL3Compat.css");
    expect(compat).not.toContain(".space-list");
    const spaces = read("src/styles/spaces.css");
    expect(spaces).not.toContain(".spaces-table");
    expect(spaces).not.toContain(".space-row:hover");
    expect(spaces).not.toContain(".space-row:focus-within");
    expect(spaces).not.toContain(".space-row-head");
    expect(spaces).not.toMatch(/position:\s*sticky/i);
    expect(spaces).not.toMatch(/\.modal\b/);
    expect(spaces).not.toMatch(/#[0-9a-f]{3,8}\b|\brgba?\s*\(/i);
    expect(block(spaces, ".space-name")).toContain("font-weight: 600;");
    expect(block(spaces, ".space-number")).toContain("font-variant-numeric: tabular-nums;");
    expect(block(spaces, ".space-row-actions")).toContain("justify-content: flex-end;");
    expect(block(spaces, ".space-link-action:not(.is-prominent)")).toContain(
      "color: var(--dialog-text-2);",
    );
    expect(block(spaces, ".space-link-action.is-prominent")).toContain(
      "background: var(--dialog-accent-soft);",
    );
    expect(block(spaces, ".spaces-form .field-value")).toContain("margin-top: 2px;");
    expect(block(spaces, ".spaces-fields-head")).toContain("justify-content: space-between;");
    expect(block(spaces, ".spaces-suggestion-chip")).toContain("margin-top: 8px;");
    expect(block(spaces, ".tws-spaces-search .d-input")).toContain("min-width: 0;");
    expect(block(spaces, ".tws-space-tree-row")).toContain(
      "padding-left: calc(2px + var(--space-depth, 0) * 13px);",
    );
    expect(block(spaces, ".tws-space-row-actions .space-link-action.is-prominent")).toContain(
      "background: var(--dialog-accent-soft);",
    );
    for (const [file, marker] of [
      ["src/features/spaces/ui/row.ts", "spaceKindLabel"],
      ["src/features/takeoffWorkspace/ui/spacesTreeRow.ts", "space-row-actions"],
      ["src/features/spaces/ui/form.ts", "spaces-fields-head"],
      ["src/features/spaces/ui/suggestion.ts", "spaces-suggestion-chip"],
    ] as const) {
      expect(read(file), `${file} emits ${marker}`).toContain(marker);
    }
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
