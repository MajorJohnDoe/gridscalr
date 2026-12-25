import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DIALOG_TOKENS,
  THEMES,
  checkThemeTokens,
  parseSharedDarkDialogTokens,
  parseTokens,
} from "../scripts/theme-token-rules.mjs";

const root = resolve(__dirname, "..");

function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function block(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  if (!match) throw new Error(`Missing CSS rule for ${selector}`);
  return match[1];
}

function mediaBlocks(css: string, query: string): string[] {
  const marker = `@media ${query}`;
  const blocks: string[] = [];
  let cursor = css.indexOf(marker);
  while (cursor !== -1) {
    const open = css.indexOf("{", cursor + marker.length);
    if (open === -1) throw new Error(`Unclosed @media ${query}`);
    let depth = 0;
    let end = open;
    for (; end < css.length; end += 1) {
      if (css[end] === "{") depth += 1;
      else if (css[end] === "}") {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    if (depth !== 0) throw new Error(`Unclosed @media ${query}`);
    blocks.push(css.slice(open + 1, end));
    cursor = css.indexOf(marker, end + 1);
  }
  return blocks;
}

function lineCount(css: string): number {
  const trimmed = css.endsWith("\n") ? css.slice(0, -1) : css;
  return trimmed.split("\n").length;
}

const V5_CSS = [
  "dialogPrimitives.css",
  "dialogActions.css",
  "dialogControls.css",
  "dialogChoices.css",
  "dialogCards.css",
  "dialogStatus.css",
  "dialogNavigation.css",
  "dialogPatterns.css",
  "dialogDetails.css",
  "dialogWorkspacePatterns.css",
  "dialogWorkspaceGallery.css",
  "dialogL3.css",
  "dialogL3Pieces.css",
  "dialogL3Schematics.css",
  "dialogL3Files.css",
  "dialogL3Compat.css",
  "dialogL4.css",
  "dialogL4Pieces.css",
] as const;

describe("V5 dialog tokens and shape contract (#649)", () => {
  it("defines the compact radius scale and target archetypes as tokens", () => {
    const tokens = parseTokens(read("src/styles/tokens.css"));
    expect(
      Object.fromEntries(
        [
          "--radius-shell",
          "--radius-lg",
          "--radius-card",
          "--radius-control",
          "--radius-small",
          "--radius-pill",
        ].map((token) => [token, tokens.get(token)]),
      ),
    ).toEqual({
      "--radius-shell": "6px",
      "--radius-lg": "5px",
      "--radius-card": "5px",
      "--radius-control": "4px",
      "--radius-small": "3px",
      "--radius-pill": "999px",
    });
    expect(tokens.get("--font-mono")).toContain("ui-monospace");
    const sizes = Object.fromEntries(
      [
        "--dialog-width-prompt",
        "--dialog-width-form",
        "--dialog-width-standard",
        "--dialog-width-wide",
        "--dialog-width-settings",
        "--dialog-width-workspace",
        "--dialog-width-takeoff",
        "--dialog-width-help",
        "--dialog-height-workspace",
        "--dialog-height-settings",
        "--dialog-height-help",
        "--dialog-max-height",
      ].map((token) => [token, tokens.get(token)]),
    );
    expect(sizes).toEqual({
      "--dialog-width-prompt": "440px",
      "--dialog-width-form": "540px",
      "--dialog-width-standard": "720px",
      "--dialog-width-wide": "780px",
      "--dialog-width-settings": "1000px",
      "--dialog-width-workspace": "1320px",
      "--dialog-width-takeoff": "1080px",
      "--dialog-width-help": "1000px",
      "--dialog-height-workspace": "700px",
      "--dialog-height-settings": "640px",
      "--dialog-height-help": "700px",
      "--dialog-max-height": "780px",
    });
  });

  it("defines every V5 dialog role in the shared dark ramp and tuned light themes", () => {
    const shared = parseSharedDarkDialogTokens(read("src/styles/tokens.css"));
    for (const token of DIALOG_TOKENS) expect(shared.has(token), token).toBe(true);
    const lightGreen = parseTokens(read("src/styles/themes/light-green.css"));
    const lightGrey = parseTokens(read("src/styles/themes/light-grey.css"));
    for (const token of DIALOG_TOKENS) {
      expect(lightGreen.has(token), `light-green: ${token}`).toBe(true);
      expect(lightGrey.has(token), `light-grey: ${token}`).toBe(true);
    }
    // Fixed dark V5 ramp values and Light Green's approved light steps.
    expect(shared.get("--dialog-accent")).toBe("#cfe2f6");
    expect(shared.get("--dialog-danger")).toBe("#f9d7d7");
    expect(shared.get("--dialog-warn")).toBe("#f4daaa");
    expect(shared.get("--dialog-success")).toBe("#c6e8bf");
    expect(shared.get("--dialog-text-3")).toBe("#c2c6ce");
    expect(shared.get("--dialog-local")).toBe("#eddcbe");
    expect(lightGreen.get("--dialog-accent")).toBe("#065b48");
    expect(lightGreen.get("--dialog-danger")).toBe("#8b2424");
    expect(lightGrey.get("--dialog-accent")).toBe("#073b71");
    expect(lightGrey.get("--dialog-danger")).toBe("#721c1c");
    expect(lightGreen.get("--dialog-head-grad")).toBe("linear-gradient(180deg, #eef3f9, #e9eff7)");
    expect(lightGreen.get("--dialog-accent-soft")).toBe("rgba(8, 124, 97, 0.1)");
    for (const theme of THEMES) {
      expect(
        checkThemeTokens(theme, read(`src/styles/themes/${theme}.css`), shared),
        theme,
      ).toEqual([]);
    }
  });

  it("keeps every V5 stylesheet small, token-only and free of stray radii", () => {
    const defined = new Set([
      ...DIALOG_TOKENS,
      ...[...parseTokens(read("src/styles/tokens.css")).keys()].filter((token) =>
        token.startsWith("--dialog-"),
      ),
    ]);
    const allowedRadius = /^(?:var\(--radius-[a-z-]+\)|50%|0|inherit)$/;
    for (const file of V5_CSS) {
      const css = read(`src/styles/${file}`);
      expect(lineCount(css), `${file} line budget`).toBeLessThanOrEqual(300);
      const code = stripComments(css);
      expect(code, `${file} palette literal`).not.toMatch(
        /#[0-9a-f]{3,8}\b|\brgba?\s*\(|\bhsla?\s*\(/i,
      );
      expect(code, `${file} legacy modal scope`).not.toContain(".modal");
      expect(code, `${file} marker`).not.toMatch(/flyttbar/i);
      for (const match of code.matchAll(/border-radius:\s*([^;}]+)/g)) {
        expect(match[1].trim(), `${file} radius`).toMatch(allowedRadius);
      }
      for (const match of code.matchAll(/var\((--dialog-[a-z0-9-]+)\)/g)) {
        expect(defined.has(match[1]), `${file}: ${match[1]}`).toBe(true);
      }
    }
  });

  it("mounts the compact V5 shell and accent-tinted primary button", () => {
    const shell = read("src/styles/dialogPrimitives.css");
    const dlg = block(shell, ".dlg");
    expect(dlg).toContain("border-radius: var(--radius-shell);");
    expect(dlg).toContain("background: var(--dialog-shell);");
    expect(dlg).toContain("box-shadow: var(--dialog-shadow);");
    expect(dlg).toContain("border: 1px solid var(--dialog-border-strong);");
    expect(block(shell, ".dlg.a-prompt")).toContain(
      "width: min(var(--dialog-width-prompt), calc(100vw - 16px));",
    );
    expect(block(shell, ".dlg.a-form")).toContain("var(--dialog-width-form)");
    expect(block(shell, ".dlg.a-std-wide")).toContain("var(--dialog-width-wide)");
    expect(block(shell, ".dlg.a-settings")).toContain("var(--dialog-width-settings)");
    expect(block(shell, ".dlg.a-workspace")).toContain("var(--dialog-width-workspace)");
    expect(block(shell, ".dlg.a-workspace.a-1080")).toContain("var(--dialog-width-takeoff)");
    expect(block(shell, ".dlg.h-workspace")).toContain("var(--dialog-height-workspace)");
    expect(block(shell, ".dlg.h-settings")).toContain("var(--dialog-height-settings)");
    const help = block(shell, ".dlg.h-help");
    expect(help).toContain("width: min(var(--dialog-width-help), calc(100vw - 16px));");
    expect(help).toContain("height: min(var(--dialog-height-help), calc(100vh - 32px));");
    // Standard wide reading dialogs stay on the 780 px token; only Help overrides.
    const wide = block(shell, ".dlg.a-std-wide");
    expect(wide).toContain("var(--dialog-width-wide)");
    expect(wide).not.toContain("--dialog-width-help");

    const head = block(shell, ".dlg-head");
    expect(head).toContain("padding: 7px 14px;");
    expect(head).toContain("background: var(--dialog-head-grad);");
    expect(head).toContain("border-bottom: 1px solid var(--dialog-border);");
    const iconTile = block(shell, ".dlg-icon");
    expect(iconTile).toContain("width: 30px;");
    expect(iconTile).toContain("height: 30px;");
    expect(iconTile).toContain("border-radius: var(--radius-card);");
    expect(iconTile).toContain("background: var(--dialog-accent-soft);");
    expect(block(shell, ".dlg-icon :is(.ic, .icon)")).toContain("width: 18px;");
    expect(block(shell, ".dlg-titles h2")).toContain("font-size: 15px;");
    const sub = block(shell, ".dlg-sub");
    expect(sub).toContain("font-size: 10.5px;");
    expect(sub).toContain("text-transform: none;");
    const close = block(shell, ".dlg-close");
    expect(close).toContain("width: 28px;");
    expect(close).toContain("height: 28px;");
    const foot = block(shell, ".dlg-foot");
    expect(foot).toContain("justify-content: flex-end;");
    expect(foot).toContain("padding: 9px 14px;");
    expect(foot).toContain("background: var(--dialog-side);");
    expect(block(shell, ".dlg-tabs")).toContain("overflow-x: auto;");
    expect(block(shell, ".dlg-tab.is-active")).toContain(
      "border-bottom-color: var(--dialog-accent);",
    );

    const actions = read("src/styles/dialogActions.css");
    const primary = block(actions, ".d-btn.is-primary");
    expect(primary).toContain(
      "background: color-mix(in srgb, var(--dialog-accent) 14%, var(--dialog-panel));",
    );
    expect(primary).toContain(
      "border-color: color-mix(in srgb, var(--dialog-accent) 88%, var(--dialog-border));",
    );
    expect(primary).toContain("color: var(--dialog-text);");
    expect(primary).not.toMatch(/background:\s*var\(--dialog-accent\);/);
    expect(block(actions, ".d-btn.is-primary:hover")).toContain(
      "background: color-mix(in srgb, var(--dialog-accent) 22%, var(--dialog-panel));",
    );
    expect(block(actions, ".d-btn.is-solid-danger")).toContain("background: var(--dialog-danger);");

    const nav = read("src/styles/dialogNavigation.css");
    expect(block(nav, ".d-cat-layout")).toContain("grid-template-columns: 216px minmax(0, 1fr);");
    expect(block(nav, ".d-help-layout")).toContain("grid-template-columns: 196px minmax(0, 1fr);");

    const choices = read("src/styles/dialogChoices.css");
    expect(block(choices, ".dlg :focus-visible")).toContain(
      "outline: 2px solid var(--dialog-accent);",
    );
    expect(block(choices, ".dlg :focus-visible")).toContain("outline-offset: 1px;");
    expect(choices).toContain("@media (pointer: coarse)");
    expect(choices).toContain("min-height: 44px;");
    expect(choices).toContain("width: 44px;");
    expect(choices).toContain("@media (prefers-reduced-motion: reduce)");
    expect(choices).toContain("animation: none !important;");
  });

  it("sizes Help with dedicated tokens, a readable measure and spaced About credits", () => {
    const shell = read("src/styles/dialogPrimitives.css");
    expect(block(shell, ".dlg.a-std-wide")).toContain("var(--dialog-width-wide)");
    const help = block(shell, ".dlg.h-help");
    expect(help).toContain("min(var(--dialog-width-help), calc(100vw - 16px))");
    expect(help).toContain("min(var(--dialog-height-help), calc(100vh - 32px))");

    const l4 = read("src/styles/dialogL4.css");
    expect(block(l4, ".help-pane")).toContain("padding: 16px 24px 22px;");
    expect(block(l4, ".help-rail")).toContain("padding: 16px 12px;");
    const credits = block(l4, ".help-about .help-about-credits");
    expect(credits).toContain("display: grid;");
    expect(credits).toContain("gap: 8px;");
    expect(credits).toContain("margin: 16px 0 0;");
    expect(credits).toContain("font-size: 12.5px;");
    expect(credits).toContain("line-height: 1.5;");
    expect(block(l4, ".help-about-credit strong")).toContain("font-size: 13px;");
    expect(block(l4, ".help-about-profile")).toContain("font-size: 12px;");
    expect(block(l4, ".help-about-profile")).toContain("user-select: text;");

    const pieces = read("src/styles/dialogL4Pieces.css");
    const markdown = block(pieces, ".help-content .markdown");
    expect(markdown).toContain("max-width: 86ch;");
    expect(markdown).toContain("font-size: 13px;");
    expect(markdown).toContain("line-height: 1.68;");
  });

  it("keeps legacy stylesheets from overriding V5 L3 primitives after the shared CSP order", () => {
    const main = read("src/main.ts");
    const styleImports = [...main.matchAll(/import "\.\/styles\/([^"]+)";/g)].map(
      (match) => match[1],
    );
    const compatIndex = styleImports.indexOf("dialogL3Compat.css");
    const filesIndex = styleImports.indexOf("dialogL3Files.css");
    expect(compatIndex).toBe(filesIndex + 1);
    expect(filesIndex).toBe(styleImports.indexOf("dialogL3Schematics.css") + 1);
    expect(styleImports.indexOf("dialogL3Schematics.css")).toBe(
      styleImports.indexOf("dialogL3Pieces.css") + 1,
    );
    for (const legacy of [
      "fields.css",
      "spaces.css",
      "schedules.css",
      "scheduleBuilder.css",
      "takeoffTemplates.css",
      "projectImport.css",
      "pageModel.css",
      "toolChestDialogs.css",
      "toolChestFieldSets.css",
      "toolChestManagerCards.css",
      "toolChestManagerForms.css",
      "toolChestRawSvg.css",
    ]) {
      expect(compatIndex, legacy).toBeGreaterThan(styleImports.indexOf(legacy));
    }
    const l3 = read("src/styles/dialogL3.css");
    expect(block(l3, ".d-split.fields-split")).toContain(
      "grid-template-columns: 250px minmax(0, 1fr);",
    );
    expect(l3).toContain(".d-split.fields-split,");
    const legacyOverrides: [string, RegExp][] = [
      ["fields.css", /\.(field-list|field-form|form-problems|field-option-list|field-row-name)\b/],
      ["spaces.css", /\.(spaces-search|space-area-badge|spaces-toolbar|spaces-chips)\b/],
      [
        "schedules.css",
        /\.(schedules-builder-split|schedules-builder-rail|schedules-builder-controls|schedules-builder-preview)\b/,
      ],
      [
        "scheduleBuilder.css",
        /\.(schedules-builder-handle|schedules-builder-subtitle|schedules-builder-section-head|schedules-builder-rowmode-note)\b/,
      ],
      [
        "takeoffTemplates.css",
        /\.(takeoff-template-card|takeoff-template-cards|takeoff-wizard-step-title|takeoff-wizard-blocked)\b/,
      ],
      [
        "toolChestDialogs.css",
        /\.(toolchest-icon-option|toolchest-icon-picker|toolchest-save-summary)\b/,
      ],
      [
        "toolChestFieldSets.css",
        /\.(toolchest-fieldset-conflict|toolchest-fieldset-blockers|toolchest-fieldset-subtitle)\b/,
      ],
      [
        "toolChestManagerForms.css",
        /\.(mgr-target-list|mgr-group-radio|mgr-target-mark|mgr-target-option)\b/,
      ],
      ["toolChestRawSvg.css", /\.toolchest-raw-disabled-note\b/],
    ];
    for (const [file, pattern] of legacyOverrides) {
      expect(read(`src/styles/${file}`), file).not.toMatch(pattern);
    }
    const managerCards = read("src/styles/toolChestManagerCards.css");
    expect(managerCards).toContain(".mgr-tool-table {");
    const compat = read("src/styles/dialogL3Compat.css");
    expect(compat).toContain(".toolchest-fieldset-conflict {");
    expect(block(compat, ".toolchest-fieldset-conflict")).toContain(
      "border-radius: var(--radius-card);",
    );
  });

  it("asserts removed legacy base geometry is restored by V5 companions or compat", () => {
    const managerTile = block(read("src/styles/dialogL3Pieces.css"), ".mgr-set-icon");
    for (const property of [
      "display: inline-grid;",
      "place-items: center;",
      "flex: none;",
      "width: 28px;",
      "height: 28px;",
      "border: 1px solid",
      "border-radius: var(--radius-control);",
    ]) {
      expect(managerTile, property).toContain(property);
    }
    expect(
      block(read("src/styles/toolChestManagerStorage.css"), ".mgr-storage-table .mgr-set-icon"),
    ).toContain("width: 25px;");
    expect(read("src/features/toolChest/ui/svgPreview.ts")).toContain(
      '"toolchest-svg-preview d-result-preview"',
    );
    expect(read("src/features/toolChest/ui/rawSvgPreview.ts")).toContain(
      '"toolchest-raw-preview d-result-preview"',
    );
    const frame = block(read("src/styles/dialogL3.css"), ".d-result-preview");
    for (const property of [
      "display: grid;",
      "place-items: center;",
      "flex: none;",
      "width: 48px;",
      "height: 48px;",
      "overflow: hidden;",
    ]) {
      expect(frame, property).toContain(property);
    }
    expect(
      block(read("src/styles/toolChestSvg.css"), ".d-result-preview .toolchest-svg-preview-img"),
    ).toContain("max-width: 36px;");
    expect(
      block(read("src/styles/toolChestRawSvg.css"), ".d-result-preview .toolchest-raw-preview-img"),
    ).toContain("max-width: 36px;");
  });

  it("keeps the narrow builder rail override after its base rule", () => {
    const pieces = read("src/styles/dialogL3Pieces.css");
    const base = pieces.indexOf("\n.d-builder-rail {");
    const narrowIndex = pieces.indexOf("@media (max-width: 760px)");
    expect(base).toBeGreaterThan(-1);
    expect(narrowIndex).toBeGreaterThan(base);
    const narrow = mediaBlocks(pieces, "(max-width: 760px)");
    const override = /\.d-builder-rail\s*\{([^}]*)\}/.exec(narrow.join("\n"));
    expect(override?.[1]).toContain("position: static;");
    expect(override?.[1]).toContain("max-height: none;");
    const earlier = mediaBlocks(read("src/styles/dialogL3.css"), "(max-width: 760px)");
    expect(earlier.join("\n")).not.toMatch(/\.d-builder-rail\b/);
  });
});

describe("V5 dialog documentation and baseline record (#649)", () => {
  it("records every baseline pair and variant before implementation", () => {
    const baseline = read("docs/dialog-parity-baseline.md");
    expect(baseline).toContain("pre-implementation parity baseline");
    expect(baseline).toContain("**1.0 Hantera verktygslådan");
    const ids = [
      "1.1",
      ...Array.from({ length: 3 }, (_, index) => `2.${index + 1}`),
      ...Array.from({ length: 14 }, (_, index) => `3.${index + 1}`),
      ...Array.from({ length: 8 }, (_, index) => `4.${index + 1}`),
      ...Array.from({ length: 10 }, (_, index) => `5.${index + 1}`),
      ...Array.from({ length: 4 }, (_, index) => `6.${index + 1}`),
    ];
    expect(ids).toHaveLength(40);
    for (const id of ids) expect(baseline, id).toContain(`**${id} `);
    expect(baseline).toContain("Variants and shared templates checklist");
    expect(baseline).toContain("Shared layer gaps (L1 scope)");
    expect(baseline).toContain("Stage 2 evidence checklist");
  });

  it("reconciles the published dialog guidelines with the V5 rules", () => {
    const guidelines = read("docs/dialog-guidelines.md");
    for (const value of [
      "6px",
      "5px",
      "4px",
      "3px",
      "999px",
      "30 × 30 px",
      "7px 14px",
      "15 px",
      "10.5 px",
      "440 px",
      "540 px",
      "720 px",
      "780 px",
      "1000 × 640 px",
      "1320 × 700 px",
      "1080 × 700 px",
      'visible "flyttbar dialog" marker',
      "tinted",
    ]) {
      expect(guidelines, value).toContain(value);
    }
    expect(guidelines).not.toContain("38 × 38");
    expect(guidelines).not.toContain("(proposed)");
    expect(guidelines).not.toContain("16 px` for workspace");
    expect(guidelines).not.toContain("Accent fill `--accent`");
    expect(guidelines.toLowerCase()).toContain("never a solid accent fill");
  });

  it("lists the V5 primitives in the architecture source map", () => {
    const architecture = read("docs/architecture.md");
    for (const file of V5_CSS) expect(architecture, file).toContain(`styles/${file}`);
  });
});
