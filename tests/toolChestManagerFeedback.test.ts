import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "..");

function readCss(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

function block(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  if (!match) throw new Error(`Missing CSS rule for ${selector}`);
  return match[1];
}

describe("Tool Chest manager review feedback styles", () => {
  it("spaces every inspector action row and footer consistently", () => {
    const css = readCss("src/styles/toolChestManagerInspector.css");
    const actions = block(css, ".mgr-insp-actions");
    expect(actions).toContain("gap: 6px;");
    expect(actions).toContain("margin-top: 0;");
    expect(block(css, ".mgr-insp-extras")).toMatch(/margin-top:\s*6px;/);
    const danger = block(css, ".mgr-insp-danger");
    expect(danger).toMatch(/margin-top:\s*14px;/);
    expect(danger).toMatch(/padding-top:\s*11px;/);
    expect(block(css, ".mgr-insp-danger .d-btn")).toContain("width: 100%;");
    expect(block(css, ".mgr-insp-head-main")).toContain("flex-direction: column;");
    expect(css).toContain(".mgr-inspector .ws-insp-actions");
  });

  it("keeps the active parent set quiet while the active child group carries the accent", () => {
    const css = readCss("src/styles/toolChestManager.css");
    const active = block(css, ".mgr-set-row.is-active");
    expect(active).toContain("box-shadow: inset 2px 0 0 var(--accent);");
    const parent = block(css, ".mgr-set-row.is-parent");
    expect(parent).toContain("box-shadow: none;");
    expect(parent).not.toContain("var(--accent)");
    expect(parent).toContain("color-mix(in srgb, var(--text-primary) 3%, transparent)");
    expect(css).toContain(".mgr-set-select:focus-visible");
  });

  it("keeps the V5 Help hierarchy, diagram tones, two-column grid and shortcut rows", () => {
    const css = readCss("src/styles/toolChestManagerHelp.css");
    expect(block(css, ".mgr-help-tab > *")).toContain("flex: none;");
    expect(block(css, ".mgr-help-hero,\n.help-hero")).toContain("align-items: flex-start;");
    const iconTile = block(css, ".mgr-hh-ic,\n.hh-ic");
    expect(iconTile).toContain("width: 30px;");
    expect(iconTile).toContain("border-radius: var(--radius-card);");
    expect(iconTile).toContain("background: var(--dialog-accent-soft);");
    expect(css).toMatch(
      /\.mgr-hd-box\.is-project,[\s\S]*?background: var\(--dialog-accent-soft\);/,
    );
    expect(css).toMatch(/\.mgr-hd-box\.is-local,[\s\S]*?background: var\(--dialog-local-soft\);/);
    expect(block(css, ".mgr-help-grid,\n.help-grid")).toContain(
      "grid-template-columns: repeat(2, minmax(0, 1fr));",
    );
    expect(block(css, ".mgr-help-shortcuts,\n.help-shortcuts")).toContain("display: flex;");
    expect(css).toContain(".mgr-help-shortcuts-body {\n  gap: 8px;");
    expect(block(css, ".mgr-help-card p")).toContain("color: var(--dialog-text-2);");
    expect(block(css, ".mgr-help-note > span:first-child")).toContain(
      "color: var(--dialog-accent);",
    );
    expect(css).toContain("@media (max-width: 1080px)");
    expect(css).toContain("grid-template-columns: 1fr;");
    const tokens = readCss("src/styles/tokens.css");
    expect(tokens).toContain("--dialog-local-soft: rgba(227, 200, 146, 0.13);");
    expect(readCss("src/styles/themes/light-green.css")).toContain("--dialog-local-soft:");
    expect(readCss("src/styles/themes/light-grey.css")).toContain("--dialog-local-soft:");
  });

  it("keeps the V5 Storage budget cards, table wrapper, summary and responsive layout", () => {
    const css = readCss("src/styles/toolChestManagerStorage.css");
    expect(block(css, ".mgr-storage-tab > *")).toContain("flex: none;");
    expect(block(css, ".storage-grid")).toContain(
      "grid-template-columns: repeat(3, minmax(0, 1fr));",
    );
    expect(block(css, ".storage-card")).toContain("border-radius: var(--radius-card);");
    expect(block(css, ".storage-card .progress")).toContain("border-radius: var(--radius-pill);");
    expect(block(css, ".mgr-size-bar")).toContain("width: 74px;");
    expect(block(css, ".mgr-storage-table-wrap")).toContain("overflow-x: auto;");
    expect(block(css, ".mgr-storage-summary-body")).toContain("justify-content: space-between;");
    expect(block(css, ".mgr-storage-table .mgr-home-badge.is-local")).toContain(
      "background: var(--dialog-local-soft);",
    );
    expect(css).toContain("@media (max-width: 1080px)");
    expect(css).toContain("grid-template-columns: 1fr;");
  });

  it("keeps the floating drag hint on the V5 popover radius and shadow tokens", () => {
    const forms = readCss("src/styles/toolChestManagerForms.css");
    const hint = block(forms, ".mgr-drag-hint");
    expect(hint).toContain("border-radius: var(--radius-control);");
    expect(hint).toContain("background: var(--dialog-pop);");
    expect(hint).toContain("box-shadow: var(--dialog-shadow);");
    expect(forms).toContain("@media (max-width: 900px)");
    expect(block(forms, ".mgr-secondary-grid")).toContain("grid-template-columns: minmax(0, 1fr);");
  });

  it("keeps the manager set icon geometry and storage size override in the compat layer", () => {
    const css = readCss("src/styles/dialogL3Pieces.css");
    const tile = block(css, ".mgr-set-icon");
    for (const property of [
      "display: inline-grid;",
      "place-items: center;",
      "flex: none;",
      "width: 28px;",
      "height: 28px;",
      "border: 1px solid",
      "border-radius: var(--radius-control);",
      "color: var(--dialog-text);",
    ]) {
      expect(tile, property).toContain(property);
    }
    const storage = readCss("src/styles/toolChestManagerStorage.css");
    expect(block(storage, ".mgr-storage-table .mgr-set-icon")).toContain("width: 25px;");
    expect(block(storage, ".mgr-storage-table .mgr-set-icon")).toContain("height: 25px;");
    for (const file of ["sidebar.ts", "packageTab.ts", "exchangeTab.ts", "storageTabTable.ts"]) {
      expect(
        readFileSync(resolve(root, "src/features/toolChest/ui/manager", file), "utf8"),
        file,
      ).toContain("mgr-set-icon");
    }
    const transfer = readFileSync(
      resolve(root, "src/features/toolChest/ui/manager/transferDialog.ts"),
      "utf8",
    );
    expect(transfer).toContain('"d-choice-icon mgr-set-icon"');
  });

  it("aligns gallery, table, group and state styles with V5 tokens, radii and primitives", () => {
    const gallery = readCss("src/styles/toolChestManagerGallery.css");
    expect(block(gallery, ".mgr-tool-card")).toContain("border-radius: var(--radius-card);");
    expect(block(gallery, ".mgr-card-thumb")).toContain("height: 100px;");
    expect(block(gallery, ".mgr-group-bar .mgr-group-count")).toContain("var(--radius-pill)");
    const cards = readCss("src/styles/toolChestManagerCards.css");
    expect(block(cards, ".mgr-table-wrap.d-table-wrap")).toContain(
      "border-radius: var(--radius-card);",
    );
    expect(block(cards, ".mgr-table-wrap")).toContain("border-radius: 10px;");
    expect(block(cards, ".mgr-table-wrap")).toContain("overflow: auto;");
    expect(block(cards, ".mgr-home-badge")).toContain("border-radius: 999px;");
    expect(block(cards, ".mgr-home-badge")).toContain("color: var(--text-muted);");
    expect(cards).toContain(
      ".mgr-home-mini {\n  font-size: 10px;\n  color: var(--dialog-text-3);\n}",
    );
    expect(block(cards, ".mgr-tool-table thead th")).toContain("background: var(--dialog-head);");
    expect(cards).toContain(".mgr-table:not(.d-table)");
    const table = readCss("src/styles/toolChestManagerTable.css");
    expect(block(table, ".mgr-table-footer-note")).toContain("color: var(--dialog-text-3);");
    const bulk = readCss("src/styles/toolChestManagerBulk.css");
    expect(block(bulk, ".mgr-table-simple:not(.d-table) th")).toContain("padding: 6px 8px;");
    expect(block(bulk, ".mgr-table-simple:not(.d-table) th")).toContain(
      "color: var(--text-subtle);",
    );
    expect(block(bulk, ".mgr-table-simple:not(.d-table) td")).toContain("padding: 7px 8px;");
    expect(block(bulk, ".mgr-table-simple:not(.d-table) td")).toContain(
      "border-bottom: 1px solid color-mix(in srgb, var(--text-primary) 8%, transparent);",
    );
    expect(block(bulk, ".mgr-table-simple:not(.d-table) td")).toContain(
      "color: var(--text-muted);",
    );
    expect(block(bulk, ".mgr-empty-dropzone")).toContain("border-radius: var(--radius-card);");
    expect(block(bulk, ".mgr-no-results,\n.mgr-no-sets-main")).toContain(
      "background: var(--dialog-inset);",
    );
    expect(block(bulk, ".mgr-empty-group-chip")).toContain("border-radius: var(--radius-card);");
    const states = readCss("src/styles/toolChestManagerStates.css");
    expect(block(states, ".mgr-no-results strong,\n.mgr-no-sets-main h3")).toContain(
      "font-size: 13px;",
    );
  });

  it("aligns bulk bar and inspector surfaces with V5 tokens, radii and primitives", () => {
    const table = readCss("src/styles/toolChestManagerTable.css");
    expect(block(table, ".mgr-inspector")).toContain("flex-direction: column;");
    expect(block(table, ".mgr-inspector")).toContain("background: var(--dialog-side);");
    expect(block(table, ".mgr-bulk-bar")).toContain("background: var(--dialog-panel);");
    expect(block(table, ".mgr-bulk-bar")).toContain("border-top: 1px solid var(--dialog-border);");
    expect(block(table, ".mgr-bulk-count strong")).toContain("font-variant-numeric: tabular-nums;");
    expect(block(table, ".mgr-home-card")).toContain("border-radius: var(--radius-card);");
    expect(block(table, ".mgr-home-card")).toContain("background: var(--dialog-panel);");
    const inspector = readCss("src/styles/toolChestManagerInspector.css");
    expect(block(inspector, ".mgr-insp-head-main")).toContain("flex-direction: column;");
    expect(block(inspector, ".mgr-insp-head .mgr-insp-section-title")).toContain("margin: 0;");
    expect(block(inspector, ".mgr-inspector .ws-insp-actions")).toContain("gap: 0;");
    expect(block(inspector, ".mgr-insp-select")).toContain("border-radius: var(--radius-control);");
    expect(block(inspector, ".mgr-tag-add")).toContain("border-radius: var(--radius-pill);");
    expect(block(inspector, ".mgr-kv .ws-meta-row")).toContain(
      "grid-template-columns: minmax(64px, auto) minmax(0, 1fr);",
    );
    expect(block(inspector, ".mgr-insp-multi-item.is-lead")).toContain(
      "box-shadow: inset 2px 0 0 var(--dialog-accent);",
    );
    const bulk = readCss("src/styles/toolChestManagerBulk.css");
    expect(block(bulk, ".mgr-insp-multi-name")).toContain("color: var(--dialog-text);");
    expect(bulk).not.toContain(".mgr-lead-badge {");
    const states = readCss("src/styles/toolChestManagerStates.css");
    expect(block(states, ".mgr-insp-empty")).toContain("padding: 18px 12px;");
    const manager = readCss("src/styles/toolChestManager.css");
    expect(block(manager, ".mgr-link-btn")).toContain("border-radius: var(--radius-control);");
  });

  it("aligns Import & export and Project package panels with V5 tokens and primitives", () => {
    const panels = readCss("src/styles/toolChestManagerPanels.css");
    expect(
      block(panels, ".mgr-exchange-tab .mgr-panel-card,\n.mgr-package-tab .mgr-panel-card"),
    ).toContain("border-radius: var(--radius-card);");
    expect(
      block(
        panels,
        ".mgr-exchange-tab .mgr-panel-card-head,\n.mgr-package-tab .mgr-panel-card-head",
      ),
    ).toContain("padding: 10px 13px;");
    expect(
      block(
        panels,
        ".mgr-exchange-tab .mgr-panel-card-body,\n.mgr-package-tab .mgr-panel-card-body",
      ),
    ).toContain("padding: 12px 13px;");
    expect(block(panels, ".mgr-dropzone")).toContain("border-radius: var(--radius-card);");
    expect(block(panels, ".mgr-dropzone")).toContain("background: var(--dialog-inset);");
    expect(
      block(panels, ".mgr-dropzone:hover,\n.mgr-dropzone.is-drop,\n.mgr-dropzone.is-file-drop"),
    ).toContain("background: var(--dialog-accent-soft);");
    expect(block(panels, ".mgr-card-ic")).toContain("color: var(--dialog-accent);");

    const pkg = readCss("src/styles/toolChestManagerPackage.css");
    expect(block(pkg, ".mgr-exchange-tab .d-table-wrap")).toContain("overflow-x: auto;");
    expect(block(pkg, ".mgr-package-tab .mgr-pkg-row.d-row")).toContain(
      "grid-template-columns: 24px 28px minmax(0, 1fr) auto;",
    );
    expect(block(pkg, ".mgr-pkg-check")).toContain("border-radius: var(--radius-control);");
    expect(block(pkg, ".mgr-pkg-optin-mark")).toContain("color: var(--dialog-accent);");
    expect(block(pkg, ".mgr-package-tab .mgr-muted:not(.d-hint)")).toContain(
      "color: var(--dialog-text-3);",
    );
  });

  it("uses only semantic theme tokens across manager stylesheets", () => {
    const dir = resolve(root, "src", "styles");
    const files = readdirSync(dir).filter(
      (name) => name.startsWith("toolChestManager") && name.endsWith(".css"),
    );
    expect(files.length).toBeGreaterThan(8);
    for (const file of files) {
      const css = readCss(`src/styles/${file}`);
      expect(css, file).not.toMatch(/#[0-9a-f]{3,8}\b|\brgba?\s*\(|\bhsla?\s*\(/i);
    }
  });
});
