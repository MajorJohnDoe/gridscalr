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

describe("V5 dialog CSS contracts (#649)", () => {
  it("rings hidden-input cards with a visible focus-visible outline", () => {
    const choices = read("src/styles/dialogChoices.css");
    for (const selector of [".d-choice:has(:focus-visible)", ".d-radio-row:has(:focus-visible)"]) {
      const rule = block(choices, selector);
      expect(rule, selector).toContain("outline: 2px solid var(--dialog-accent);");
      expect(rule, selector).toContain("outline-offset: 1px;");
    }
    // The existing global dialog focus ring stays intact for visible controls.
    expect(block(choices, ".dlg :focus-visible")).toContain(
      "outline: 2px solid var(--dialog-accent);",
    );
    const patterns = read("src/styles/dialogPatterns.css");
    const thumb = block(patterns, ".d-thumb-card:has(:focus-visible)");
    expect(thumb).toContain("outline: 2px solid var(--dialog-accent);");
    expect(thumb).toContain("outline-offset: 1px;");
  });

  it("suppresses the focus-visible outline only on V5 fields so their accent ring is not doubled", () => {
    const choices = read("src/styles/dialogChoices.css");
    const globalAt = choices.indexOf(".dlg :focus-visible {");
    expect(globalAt).toBeGreaterThanOrEqual(0);
    const fieldRule =
      /\.dlg :is\(\.d-input, \.d-select, \.d-textarea\):focus-visible,\s*\.dlg \.d-input-wrap input:focus-visible,\s*\.dlg \.d-search input:focus-visible\s*\{([^}]*)\}/.exec(
        choices,
      );
    expect(fieldRule).toBeTruthy();
    expect(fieldRule![1]).toContain("outline: none;");
    expect(choices.indexOf(fieldRule![0])).toBeGreaterThan(globalAt);
    expect(fieldRule![0]).not.toMatch(/button|d-choice|d-iconbtn/);
    const controls = read("src/styles/dialogControls.css");
    for (const selector of [".d-input:focus", ".d-select:focus", ".d-textarea:focus"]) {
      expect(controls).toContain(selector);
    }
    expect(controls).toContain("border-color: var(--dialog-accent);");
    expect(controls).toContain("box-shadow: 0 0 0 2px var(--dialog-accent-soft);");
    expect(block(choices, ".dlg :focus-visible")).toContain(
      "outline: 2px solid var(--dialog-accent);",
    );
  });

  it("keeps the shared dialog colour swatches accessible and token-only", () => {
    const details = read("src/styles/dialogDetails.css");
    const choice = block(details, ".d-color-choice");
    expect(choice).toContain("min-width: 24px;");
    expect(choice).toContain("min-height: 24px;");
    expect(details).toContain(".d-color-choice:has(input:checked) .d-color-check");
    expect(details).toContain(".d-color-choice:has(input:focus-visible) .d-color-swatch");
    expect(details).toContain("background: var(--swatch, var(--dialog-inset));");
    expect(details).toContain(".d-color-swatches.has-labels .d-color-choice:has(input:checked)");
    const settings = read("src/styles/settings.css");
    const coarse = settings.slice(settings.indexOf("@media (pointer: coarse)"));
    expect(coarse).toContain(".dlg .d-color-choice {");
    expect(coarse).toContain(".dlg .d-color-choice .d-color-swatch {");
    expect(coarse).toContain(".dlg .d-color-field {");
  });

  it("matches the V5 code block and footer note rules", () => {
    const patterns = read("src/styles/dialogPatterns.css");
    const codeblock = block(patterns, ".d-codeblock");
    expect(codeblock).toContain("border: 0;");
    expect(codeblock).toContain("border-bottom: 1px solid var(--dialog-border);");
    expect(codeblock).toContain("background: var(--dialog-inset);");
    expect(codeblock).not.toContain("border-radius");

    const shell = read("src/styles/dialogPrimitives.css");
    const footNote = block(shell, ".dlg-foot-note");
    expect(footNote).toContain("margin-right: auto;");
    expect(footNote).toContain("color: var(--dialog-text-3);");
    expect(footNote).toContain("font-size: 10.5px;");
  });

  it("gives the workspace rail rows a 44 px coarse-pointer target", () => {
    const ws = read("src/styles/dialogWorkspacePatterns.css");
    const coarse = ws.slice(ws.indexOf("@media (pointer: coarse)"));
    expect(coarse).toContain("@media (pointer: coarse)");
    expect(coarse).toContain(".dlg .ws-set,");
    expect(coarse).toContain(".dlg .ws-child");
    expect(coarse).toContain("min-height: 44px;");
  });

  it("gives the coarse-pointer settings switches and segmented buttons 44 px targets", () => {
    const settings = read("src/styles/settings.css");
    const coarse = settings.slice(settings.indexOf("@media (pointer: coarse)"));
    expect(coarse).toContain(".dlg .switch {");
    expect(coarse).toContain("width: 44px;");
    expect(coarse).toContain("height: 44px;");
    expect(coarse).toContain("min-width: 44px;");
    expect(coarse).toContain("min-height: 44px;");
    expect(coarse).toContain(".dlg .switch .switch-track {");
    expect(coarse).toContain("width: 40px;");
    expect(coarse).toContain("height: 24px;");
    expect(coarse).toContain("margin: 10px auto;");
    expect(coarse).toContain('.dlg .switch[aria-checked="true"] .switch-track {');
    expect(coarse).toContain(".dlg .segmented-btn {");
    expect(coarse).toContain("min-width: 44px;");
    expect(coarse).toContain("min-height: 44px;");
  });

  it("keeps V5 checkboxes on the shared 15 px token contract", () => {
    const controls = read("src/styles/dialogControls.css");
    const check =
      /\.d-check input\[type="checkbox"\],\s*\.d-check input\[type="radio"\]\s*\{([^}]*)\}/.exec(
        controls,
      );
    expect(check).toBeTruthy();
    expect(check![1]).toContain("width: 15px;");
    expect(check![1]).toContain("height: 15px;");
    expect(check![1]).toContain("accent-color: var(--dialog-accent);");
    expect(controls).toContain('.d-check input[type="checkbox"]:focus-visible');
    expect(controls).toContain("outline: 2px solid var(--dialog-accent);");
    expect(controls).toContain(".d-check:has(input:disabled)");
    expect(controls).toContain("opacity: 0.55;");
    const takeoff = read("src/styles/takeoffDialog.css");
    expect(takeoff).toContain('.takeoff-dialog-window .check-row input[type="checkbox"]');
    expect(takeoff).toContain("accent-color: var(--dialog-accent);");
  });

  it("renders placeholders at full tertiary colour instead of a sub-AA opacity", () => {
    const controls = read("src/styles/dialogControls.css");
    const placeholder = /\.d-input::placeholder,\s*\.d-textarea::placeholder\s*\{([^}]*)\}/s.exec(
      controls,
    );
    expect(placeholder).toBeTruthy();
    expect(placeholder![1]).toContain("color: var(--dialog-text-3);");
    expect(placeholder![1]).toContain("opacity: 1;");
    expect(controls).not.toContain("opacity: 0.85;");
  });

  it("keeps the drawing export and import preflight scoped to the V5 file-flow stylesheet", () => {
    const files = read("src/styles/dialogL3Files.css");
    expect(block(files, ".drawing-export-window .d-export-summary")).toContain("position: sticky;");
    expect(block(files, ".drawing-export-window .d-export-summary")).toContain("top: 0;");
    expect(block(files, ".drawing-export-window .d-export-layer-list")).toContain(
      "max-height: 152px;",
    );
    expect(block(files, ".project-import-preflight-window .preflight-sources-wrap")).toContain(
      "overflow-x: auto;",
    );
    expect(block(files, ".project-import-preflight-window .preflight-document-actions")).toContain(
      "justify-content: flex-end;",
    );
    expect(block(files, ".project-import-preflight-window .preflight-summary")).toContain(
      "max-width: 48ch;",
    );
    const legacyDialogs = read("src/styles/dialogs.css");
    for (const selector of [
      ".export-form",
      ".export-section",
      ".export-radio",
      ".export-layer-row",
      ".export-check",
      ".export-advanced",
    ]) {
      expect(legacyDialogs, selector).not.toContain(selector);
    }
    expect(legacyDialogs).toContain(".export-note {");
    expect(read("src/styles/dialogSurfaces.css")).not.toContain(".export-layout");
    const exportSource = read("src/ui/drawingExportDialog.ts");
    expect(exportSource).toContain("v5ChoiceGroup");
    expect(exportSource).toContain("v5Segmented");
    expect(exportSource).toContain("d-export-summary");
    expect(exportSource).not.toContain("export-layer-row");

    const projectImportCss = read("src/styles/projectImport.css");
    for (const selector of [
      ".preflight-counts",
      ".preflight-sources",
      ".preflight-document-head",
      ".preflight-summary",
    ]) {
      expect(projectImportCss, selector).not.toContain(selector);
    }
    expect(read("src/styles/dialogL3Compat.css")).not.toContain(".preflight-");
    const tableSource = read("src/features/projectImport/preflightTable.ts");
    expect(tableSource).toContain("preflight-sources-table");
    expect(tableSource).toContain("preflight-counts-card");
    expect(tableSource).toContain("v5Pill");
    const preflightSource = read("src/features/projectImport/preflightUi.ts");
    expect(preflightSource).toContain("preflight-summary");
    expect(preflightSource).toContain("preflight-action");
    expect(preflightSource).toContain("preflight-document");
    expect(preflightSource).not.toContain("preflight-document-head");
    expect(files).toContain(".package-destination-window .package-destination");
    expect(legacyDialogs).not.toContain(".package-destination {");
    expect(legacyDialogs).not.toContain(".package-progress-bar");
    expect(legacyDialogs).not.toContain(".package-progress-file");
  });

  it("scopes project doctor cards, table and load rows to the V5 L4 pieces", () => {
    const pieces = read("src/styles/dialogL4Pieces.css");
    expect(block(pieces, ".doctor-sources-wrap")).toContain("overflow-x: auto;");
    expect(block(pieces, ".doctor-sources-wrap")).toContain("overflow-wrap: anywhere;");
    expect(block(pieces, ".doctor-orphan-row")).toContain("overflow-wrap: anywhere;");
    expect(block(pieces, ".doctor-issue-thumb.is-error")).toContain(
      "background: var(--dialog-danger-soft);",
    );
    expect(block(pieces, ".doctor-load-thumb.is-success")).toContain(
      "color: var(--dialog-success);",
    );
    const doctorSource = read("src/features/projectIntegrity/ui.ts");
    expect(doctorSource).toContain("d-card doctor-issue-card");
    expect(doctorSource).toContain("d-card doctor-load-list");
    const sourcesSource = read("src/features/projectIntegrity/sourceUi.ts");
    expect(sourcesSource).toContain("d-table doctor-sources-table");
    expect(sourcesSource).toContain("doctor-source-name");
    const repairSource = read("src/features/projectIntegrity/repairUi.ts");
    expect(repairSource).toContain("d-card doctor-issue-list");
    expect(repairSource).toContain("d-row doctor-change-row");
    const packageSource = read("src/features/projectPackage/ui.ts");
    expect(packageSource).toContain("d-card package-contents-card");
    expect(packageSource).toContain("package-local-home");
  });

  it("keeps the line-type table/editor and I/O rail layouts scoped and token-only", () => {
    const schematics = read("src/styles/dialogL3Schematics.css");
    expect(block(schematics, ".line-type-swatch")).toContain(
      "background: var(--line-color, var(--dialog-text-3));",
    );
    expect(block(schematics, ".line-type-select")).toContain("justify-content: flex-start;");
    expect(schematics).toContain(".rail-table .rail-number {");
    expect(schematics).toContain("@media (max-width: 760px)");
    const legacy = read("src/styles/dialogs.css");
    expect(legacy).not.toContain(".line-type-row");
    expect(legacy).not.toContain(".line-type-colour");
  });
});
