import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  RELIABILITY_ROWS,
  formatReliabilityChecklist,
  selectReliabilityRows,
} from "../scripts/reliability-checklist.mjs";

const ROOT = resolve(__dirname, "..");

function read(path: string) {
  return readFileSync(resolve(ROOT, path), "utf8");
}

describe("diff-triggered reliability checklist", () => {
  it("selects known triggers from changed files and covers several rows per mixed diff", () => {
    const rows = selectReliabilityRows([
      "src/io/projectFile/schema34.ts",
      "src/model/svgPaint.ts",
      "src/ui/inspector/schedule.ts",
      ".github/workflows/ci.yml",
      "src/toolChestManager.ts",
    ]);
    const ids = rows.map((row) => row.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        "project-file-migration",
        "svg-toolchest-rendering",
        "ui-dialog-theme",
        "agent-workflow-gates",
      ]),
    );
    expect(ids).not.toContain("desktop-shell-rust");
    for (const row of rows) {
      expect(row.files.length).toBeGreaterThan(0);
      expect(row.check.length).toBeGreaterThan(0);
      expect(row.incident).toMatch(/^https:\/\/github\.com\/MajorJohnDoe\/gridscalr\//);
    }
  });

  it("matches rawSvg Tool Chest paths case-insensitively without broad matches", () => {
    const idsFor = (files: string[]) => selectReliabilityRows(files).map((row) => row.id);
    for (const file of [
      "src/features/toolChest/io/rawSvgToolIntake.ts",
      "src/features/toolChest/rawSvgTools.ts",
      "src/features/toolChest/placingRawSvg.ts",
      "src/features/toolChest/model/rawSvgTool.ts",
    ]) {
      expect(idsFor([file]), file).toEqual(["svg-toolchest-rendering"]);
    }
    expect(idsFor(["src/features/toolChest/io/toolLibraryDb.ts"])).toEqual([]);
    expect(idsFor(["src/features/toolChest/model/manager.ts"])).toEqual([]);
    expect(idsFor(["src/features/toolChest/ui/manager/table.ts"])).not.toContain(
      "svg-toolchest-rendering",
    );
    expect(idsFor(["src/features/other/rawSvgThing.ts"])).not.toContain("svg-toolchest-rendering");
  });

  it("returns no rows for a no-trigger docs-only change and formats advisory output", () => {
    const none = selectReliabilityRows(["README.md", "docs/user-guide.md"]);
    expect(none).toEqual([]);
    expect(formatReliabilityChecklist(none)).toContain("no triggered rows");
    const advisory = formatReliabilityChecklist(
      selectReliabilityRows(["src-tauri/src/commands.rs"]),
    );
    expect(advisory).toContain("advisory, observe only");
    expect(advisory).toContain("desktop-shell-rust");
    expect(advisory).toContain("cargo fmt --check");
  });

  it("keeps the markdown table in sync with real row IDs, checks and incident links", () => {
    const doc = read("docs/reliability-checklist.md");
    for (const row of RELIABILITY_ROWS) {
      expect(doc, row.id).toContain(row.id);
      expect(doc, row.check).toContain(row.check);
      expect(doc, row.incident).toContain(row.incident);
    }
    expect(doc).toContain("three fix attempts");
  });
});
