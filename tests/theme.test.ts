// @vitest-environment jsdom
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { canvasAccent, resetCanvasAccent } from "../src/canvas/themeAccent";
import { loadAppPreferences, normalizeThemePreference } from "../src/io/appPreferences";
import {
  LIGHT_THEMES,
  THEME_OPTIONS,
  applyTheme,
  resolveTheme,
  setThemePreference,
} from "../src/theme/theme";
import {
  DIALOG_TOKENS,
  SHARED_DARK_DIALOG_THEMES,
  THEMES,
  checkThemeTokens,
  parseSharedDarkDialogTokens,
  parseTokens,
} from "../scripts/theme-token-rules.mjs";

const root = resolve(__dirname, "..");

function readCss(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

/** The shared fixed dark dialog ramp (#556) from tokens.css, as the gate merges it. */
function sharedDialogTokens(): Map<string, string> {
  return parseSharedDarkDialogTokens(readCss("src/styles/tokens.css"));
}

function declarationBlock(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`\\n${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  if (!match) throw new Error(`Missing CSS rule for ${selector}`);
  return match[1];
}

/**
 * Extracts the ids the standalone boot script treats as light from its
 * `colorScheme` ternary, e.g. `theme === "light-green" || theme === "light-grey" ? "light" : …`.
 */
function bootLightThemes(source: string): string[] {
  const match = /colorScheme\s*=\s*([\s\S]*?)\?\s*"light"\s*:/.exec(source);
  if (!match) throw new Error("boot-theme.js: no light colorScheme decision found");
  return [...match[1].matchAll(/"([^"]+)"/g)].map((entry) => entry[1]).sort();
}

function mockSystem(light: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: light,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.style.colorScheme = "";
});

describe("themes", () => {
  it("applies a selected palette without a restart", () => {
    expect(applyTheme("light-green")).toBe("light-green");
    expect(document.documentElement.dataset.theme).toBe("light-green");
    expect(document.documentElement.style.colorScheme).toBe("light");
  });

  it("maps System to steel in dark mode and light-green in light mode", () => {
    mockSystem(false);
    expect(resolveTheme("system")).toBe("steel");
    mockSystem(true);
    expect(resolveTheme("system")).toBe("light-green");
  });

  it("migrates disabled Jade and Graphite preferences to Steel (#516)", () => {
    // Stored preferences from before Jade/Graphite were disabled must never
    // land on a palette-less data-theme, on either the load or resolve path.
    expect(normalizeThemePreference("jade")).toBe("steel");
    expect(normalizeThemePreference("graphite")).toBe("steel");
    expect(normalizeThemePreference("default")).toBe("steel");
    expect(resolveTheme("jade" as never)).toBe("steel");
    expect(applyTheme("graphite" as never)).toBe("steel");
    expect(document.documentElement.dataset.theme).toBe("steel");
    // Kept palettes resolve to themselves; only graphite/jade migrate.
    for (const kept of [
      "steel",
      "medium-grey",
      "light-green",
      "light-grey",
      "dark-grey",
      "navy",
      "slate",
    ] as const) {
      expect(resolveTheme(kept), kept).toBe(kept);
      expect(normalizeThemePreference(kept), kept).toBe(kept);
    }
    expect(normalizeThemePreference("system")).toBe("system");
  });

  it("applies the medium grey palette as a dark theme", () => {
    expect(applyTheme("medium-grey")).toBe("medium-grey");
    expect(document.documentElement.dataset.theme).toBe("medium-grey");
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it("persists the selected preference", () => {
    setThemePreference("navy");
    expect(loadAppPreferences().theme).toBe("navy");
    expect(document.documentElement.dataset.theme).toBe("navy");
  });

  it("offers every selectable palette in the theme picker", () => {
    const offered = THEME_OPTIONS.filter((option) => option.value !== "system")
      .map((option) => option.value)
      .sort();
    expect(offered).toEqual([...THEMES].sort());
    // The #516 lineup: Steel is the default, Jade and Graphite are disabled.
    expect(THEME_OPTIONS.map((option) => option.value)).toEqual([
      "system",
      "steel",
      "medium-grey",
      "light-green",
      "light-grey",
      "dark-grey",
      "navy",
      "slate",
    ]);
  });

  it("scopes every palette to its own data-theme attribute", () => {
    for (const theme of THEMES) {
      const css = readCss(`src/styles/themes/${theme}.css`);
      expect(css, theme).toContain(`:root[data-theme="${theme}"]`);
    }
  });

  it("reads the canvas chrome accent from the active palette", () => {
    document.documentElement.dataset.theme = "steel";
    const values = new Map([
      ["--jade", " #92c6ee"],
      ["--on-accent", " #0c1a26"],
    ]);
    const spy = vi.spyOn(window, "getComputedStyle").mockReturnValue({
      getPropertyValue: (token: string) => values.get(token) ?? "",
    } as unknown as CSSStyleDeclaration);
    resetCanvasAccent();
    const { accent, onAccent } = canvasAccent();
    expect({ accent, onAccent }).toEqual({ accent: "#92c6ee", onAccent: "#0c1a26" });
    spy.mockRestore();
    resetCanvasAccent();
  });
});

describe("accent alpha usage", () => {
  it("derives translucent accents from the palette token, not a jade literal", () => {
    // A second accent colour can only work when every translucent accent reads
    // `var(--jade)`; the shipped jade rgba literal would stay green.
    const dir = resolve(root, "src", "styles");
    for (const file of readdirSync(dir).filter((name) => name.endsWith(".css"))) {
      const css = readCss(`src/styles/${file}`);
      expect(css, file).not.toMatch(/rgba\(\s*53,\s*194,\s*161/i);
    }
  });

  it("keeps the canvas fallback in one place", () => {
    for (const file of ["crop.ts", "interactionRenderer.ts"]) {
      const source = readCss(`src/canvas/${file}`);
      expect(source, file).not.toContain("#35c2a1");
      expect(source, file).toContain("canvasAccent()");
    }
  });
});

describe("layers inset surfaces", () => {
  it("defines the inset surface tokens in every palette", () => {
    for (const theme of THEMES) {
      const css = readCss(`src/styles/themes/${theme}.css`);
      expect(checkThemeTokens(theme, css, sharedDialogTokens()), theme).toEqual([]);
    }
  });

  it("keeps the medium grey surfaces pixel-identical to the 0.26.0 literals", () => {
    const tokens = parseTokens(readCss("src/styles/themes/medium-grey.css"));
    expect(tokens.get("--surface-inset")).toBe("#2e3031ad");
    expect(tokens.get("--surface-inset-foot")).toBe("rgb(255 255 255 / 10%)");
  });

  it("drives the Tool Chest frame surfaces from theme tokens, not palette literals", () => {
    const css = readCss("src/styles/toolChest.css");
    expect(declarationBlock(css, ".toolchest-panel")).toContain(
      "background: var(--toolchest-panel);",
    );
    expect(declarationBlock(css, ".toolchest-header")).toContain(
      "background: var(--toolchest-header);",
    );
    expect(declarationBlock(css, ".toolchest-rail-host")).toContain(
      "background: var(--toolchest-rail);",
    );
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    // Steel carries the approved prototype steps; every selectable palette
    // and the two dormant palette files define their own tuned steps.
    const steel = parseTokens(readCss("src/styles/themes/steel.css"));
    expect(steel.get("--toolchest-panel")).toBe("#494949");
    expect(steel.get("--toolchest-header")).toBe("#3d3d3d");
    expect(steel.get("--toolchest-rail")).toBe("#3b3b3b");
    for (const theme of [...THEMES, "graphite", "jade"]) {
      const tokens = parseTokens(readCss(`src/styles/themes/${theme}.css`));
      for (const token of ["--toolchest-panel", "--toolchest-header", "--toolchest-rail"]) {
        expect(tokens.has(token), `${theme}: ${token}`).toBe(true);
      }
    }
  });

  it("drives the Layers section surfaces from tokens, not palette literals", () => {
    const css = readCss("src/styles/layerTree.css");
    expect(declarationBlock(css, ".layer-section-rows")).toContain(
      "background: var(--surface-inset);",
    );
    expect(declarationBlock(css, ".layer-section-foot")).toContain(
      "background: var(--surface-inset-foot);",
    );
    expect(css).not.toMatch(/#2e3031ad/i);
    expect(css).not.toMatch(/rgb\(255 255 255 \/ 10%\)/i);
  });

  it("drives the selection section from the wash token, not a colour literal (#427)", () => {
    // A literal here would silently bypass --selection-section-wash and stop
    // the light grey palette from overriding the wash, exactly like the
    // Layers inset surfaces pinned above.
    const css = readCss("src/styles/panels.css");
    const block = declarationBlock(css, ".inspector-section.selection-section");
    expect(block).toContain("background: var(--selection-section-wash);");
    // Exactly one background declaration, whatever its value form: a second
    // one would override the wash, and a named colour would slip past the
    // literal ban below (#483).
    expect(block.match(/\bbackground(?:-[a-z-]+)?\s*:/g)).toHaveLength(1);
    expect(block).not.toMatch(/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|color-mix\(/i);
    // The token has a default in tokens.css and an override in Light Gray.
    expect(readCss("src/styles/tokens.css")).toContain("--selection-section-wash:");
    expect(
      parseTokens(readCss("src/styles/themes/light-grey.css")).has("--selection-section-wash"),
    ).toBe(true);
  });

  it("reports a palette that forgets a Tool Chest surface token", () => {
    const css = readCss("src/styles/themes/steel.css").replace(/\n\s*--toolchest-rail:[^;]+;/, "");
    expect(checkThemeTokens("steel", css, sharedDialogTokens())).toContain(
      "steel: missing --toolchest-rail",
    );
  });

  it("reports a palette that forgets an inset surface token", () => {
    const css = readCss("src/styles/themes/light-green.css").replace(
      /\n\s*--surface-inset-foot:[^;]+;/,
      "",
    );
    expect(checkThemeTokens("light-green", css)).toContain(
      "light-green: missing --surface-inset-foot",
    );
  });

  it("checks the subtle text tokens against the surfaces they are drawn on", () => {
    // F-116: the old Light Green values passed the base pairs and failed on the
    // inset, tab and status-bar surfaces. The contract now pins those pairs.
    const css = readCss("src/styles/themes/light-green.css")
      .replace(/(--muted-2:\s*)#[0-9a-f]{6};/i, "$1#76859a;")
      .replace(/(--muted:\s*)#[0-9a-f]{6};/i, "$1#5a6a7c;");
    const issues = checkThemeTokens("light-green", css);
    expect(issues).toContain("light-green: --muted-2 on --bg-deep is 3.04:1 (needs 4.5:1)");
    expect(issues).toContain("light-green: --muted on --bg-deep is 4.49:1 (needs 4.5:1)");
  });

  it("defines a welcome surface in every palette and keeps Light Green light", () => {
    for (const theme of THEMES) {
      const tokens = parseTokens(readCss(`src/styles/themes/${theme}.css`));
      expect(tokens.has("--glass-welcome"), `${theme}: --glass-welcome`).toBe(true);
    }
    expect(parseTokens(readCss("src/styles/themes/light-green.css")).get("--glass-welcome")).toBe(
      "#ffffff",
    );
    // The dark palettes keep a dark gradient, not a light card.
    expect(parseTokens(readCss("src/styles/themes/steel.css")).get("--glass-welcome")).toContain(
      "rgba(56, 56, 56, 0.97)",
    );
  });

  it("fails a light palette that keeps the dark welcome card", () => {
    // The 0.35.0 regression: Light Green used the dark fallback gradient while
    // its text tokens stayed dark, so the title and recents disappeared.
    const css = readCss("src/styles/themes/light-green.css").replace(
      /--glass-welcome:\s*#ffffff;/,
      "--glass-welcome: linear-gradient(180deg, rgba(34, 42, 47, 0.97), rgba(24, 30, 34, 0.98));",
    );
    const issues = checkThemeTokens("light-green", css);
    expect(
      issues.some(
        (issue) =>
          issue.includes("--text-strong on --glass-welcome") && issue.includes("needs 4.5:1"),
      ),
    ).toBe(true);
  });

  it("drives danger buttons from --danger and the documented mixes", () => {
    const css = readCss("src/styles/shell.css");
    expect(declarationBlock(css, ".btn-danger")).toContain(
      "color: color-mix(in srgb, var(--danger) 22%, var(--text-strong));",
    );
    expect(declarationBlock(css, ".btn-danger")).toContain(
      "background: color-mix(in srgb, var(--danger) 12%, transparent);",
    );
    expect(declarationBlock(css, ".btn-danger:hover:not(:disabled)")).toContain(
      "background: color-mix(in srgb, var(--danger) 22%, transparent);",
    );
    expect(declarationBlock(css, ".btn-danger:disabled")).toContain(
      "background: color-mix(in srgb, var(--danger) 4%, transparent);",
    );
    expect(declarationBlock(css, ".btn-danger:disabled")).toContain("opacity: 1;");
  });

  it("fails a palette whose danger label is pale on a light tint", () => {
    // Reproduces the 0.35.0 bug shape: a dark theme's near-white label and the
    // warm red tint are both used on a light surface.
    const css = readCss("src/styles/themes/light-green.css")
      .replace(/(--text-strong:\s*)#[0-9a-f]{6};/i, "$1#ffdada;")
      .replace(/(--danger:\s*)#[0-9a-f]{6};/i, "$1#f26d6d;");
    const issues = checkThemeTokens("light-green", css);
    expect(
      issues.some(
        (issue) =>
          issue.includes("danger text on the default button") && issue.includes("needs 4.5:1"),
      ),
    ).toBe(true);
  });

  it("renders inspector text actions as plain standard buttons and boxes only its icon buttons (#526)", () => {
    const inspectorCss = readCss("src/styles/inspector.css");
    // No panel-scoped ghost override remains: the panel's text actions are
    // created as plain `btn btn-small` (the #526 mechanism), so they rest
    // on the standard raised button look by construction.
    expect(inspectorCss).not.toContain(".inspector .btn-ghost");
    for (const source of [
      "src/ui/inspector/measurement.ts",
      "src/ui/inspector/layerStrip.ts",
      "src/features/fields/ui/inspector.ts",
      "src/features/schedules/ui/panel.ts",
      "src/features/schedules/ui/panelActions.ts",
      "src/features/schedules/ui/panelCards.ts",
    ]) {
      expect(readCss(source), source).not.toContain("btn-ghost");
    }
    expect(readCss("src/ui/inspector/measurement.ts")).toContain(
      '"btn btn-small takeoff-edit-object"',
    );
    expect(readCss("src/ui/inspector/layerStrip.ts")).toContain(
      '"btn btn-small inspector-delete-layer"',
    );
    // Only the panel's two named icon actions are boxed, resting on the
    // standard button look with the #522 hover lift; a generic panel
    // .icon-btn rule could flatten an active toggle state.
    expect(inspectorCss).toContain(".inspector .icon-btn.inspector-settings");
    expect(inspectorCss).toContain(".inspector .icon-btn.field-value-clear");
    expect(inspectorCss).not.toContain(".inspector .icon-btn {");
    const iconResting = declarationBlock(inspectorCss, ".inspector .icon-btn.field-value-clear");
    expect(iconResting).toContain("background: var(--panel-raised);");
    expect(iconResting).toContain("border-color: var(--border);");
    expect(iconResting).toContain("color: var(--text);");
    const iconHover = declarationBlock(
      inspectorCss,
      ".inspector .icon-btn.field-value-clear:hover:not(:disabled)",
    );
    expect(iconHover).toContain(
      "background: color-mix(in srgb, var(--panel-hover) 92%, var(--text) 8%);",
    );
    expect(iconHover).toContain("border-color: var(--border-hover);");
    expect(iconHover).toContain("color: var(--text-strong);");
    // The global ghost stays transparent outside the panel (dialogs, flyouts,
    // context bar, Markups, Layers): unchanged.
    const shellCss = readCss("src/styles/shell.css");
    expect(declarationBlock(shellCss, ".btn-ghost")).toContain("background: transparent;");
    expect(shellCss).not.toContain(".inspector .btn-ghost");
    // Active section tab: tint in addition to the underline, inactive rules
    // untouched (no background on the resting tab).
    const activeTab = declarationBlock(inspectorCss, ".inspector-section-tab.is-active");
    expect(activeTab).toContain("background: color-mix(in srgb, var(--jade) 12%, transparent);");
    expect(activeTab).toContain("border-bottom-color: var(--jade);");
    expect(declarationBlock(inspectorCss, ".inspector-section-tab")).toContain(
      "background: transparent;",
    );
    // Label actions row under the slider.
    expect(declarationBlock(inspectorCss, ".inspector-label-actions")).toContain("display: flex;");
    expect(declarationBlock(inspectorCss, ".inspector-label-actions .btn")).toContain(
      "flex: 1 1 110px;",
    );
  });

  it("fails a palette whose panel-hover surface cannot carry the standard button hover text (#526)", () => {
    const css = readCss("src/styles/themes/steel.css").replace(
      /(--panel-hover:\s*)#[0-9a-f]{6};/i,
      "$1#d8d8d8;",
    );
    const issues = checkThemeTokens("steel", css);
    expect(issues.some((issue) => issue.includes("--text on --panel-hover"))).toBe(true);
  });

  it("fails a palette whose raised surface cannot carry the standard button text (#526)", () => {
    const css = readCss("src/styles/themes/steel.css").replace(
      /(--panel-raised:\s*)#[0-9a-f]{6};/i,
      "$1#d8d8d8;",
    );
    const issues = checkThemeTokens("steel", css);
    expect(issues.some((issue) => issue.includes("--text on --panel-raised"))).toBe(true);
  });

  it("fails a palette whose active tab tint cannot carry the tab label (#522)", () => {
    const css = readCss("src/styles/themes/steel.css").replace(
      /(--text-strong:\s*)#[0-9a-f]{6};/i,
      "$1#8a8a8a;",
    );
    const issues = checkThemeTokens("steel", css);
    expect(issues.some((issue) => issue.includes("active inspector section tab tint"))).toBe(true);
    expect(issues.some((issue) => issue.includes("hovered inspector icon button"))).toBe(true);
  });

  it("defines a readable accent text colour in every palette", () => {
    for (const theme of THEMES) {
      const tokens = parseTokens(readCss(`src/styles/themes/${theme}.css`));
      expect(tokens.has("--on-accent"), `${theme}: --on-accent`).toBe(true);
    }
    // The light palette needs light text on the darker accent fill; the dark
    // palettes keep their shipped near-black on the bright accent.
    expect(parseTokens(readCss("src/styles/themes/light-green.css")).get("--on-accent")).toBe(
      "#ffffff",
    );
    expect(parseTokens(readCss("src/styles/themes/medium-grey.css")).get("--on-accent")).toBe(
      "#071512",
    );
  });
});

describe("scrollbar state monotonicity (#498)", () => {
  const monotonicIssues = (theme: string, css: string) =>
    checkThemeTokens(theme, css, sharedDialogTokens()).filter((issue) =>
      issue.includes("not stronger than"),
    );

  it("keeps every shipped palette monotonic on all three surfaces", () => {
    for (const theme of THEMES) {
      expect(monotonicIssues(theme, readCss(`src/styles/themes/${theme}.css`)), theme).toEqual([]);
    }
  });

  it("flags a hover thumb that is no stronger than the resting thumb", () => {
    // Steel rests at #a6a6a6; pinning hover to the same value keeps every
    // state at or above 3:1, so only the monotonicity rule can catch it.
    const css = readCss("src/styles/themes/steel.css").replace(
      /(--scrollbar-hover:\s*)#[0-9a-f]{6};/i,
      "$1#a6a6a6;",
    );
    const issues = monotonicIssues("steel", css);
    for (const surface of ["--panel", "--markups-bg", "--bg-deep"]) {
      expect(issues.some((issue) => issue.includes(`--scrollbar-hover on ${surface}`))).toBe(true);
    }
    expect(issues.some((issue) => issue.includes("--scrollbar-active"))).toBe(false);
  });

  it("flags an active thumb that is no stronger than the hover thumb", () => {
    const css = readCss("src/styles/themes/steel.css").replace(
      /(--scrollbar-active:\s*)#[0-9a-f]{6};/i,
      "$1#b5b5b5;",
    );
    const issues = monotonicIssues("steel", css);
    for (const surface of ["--panel", "--markups-bg", "--bg-deep"]) {
      expect(issues.some((issue) => issue.includes(`--scrollbar-active on ${surface}`))).toBe(true);
    }
    expect(issues.some((issue) => issue.includes("--scrollbar-hover on"))).toBe(false);
  });
});

describe("shared dialog chrome (#523)", () => {
  it("promotes the desktop chrome into the shared dialog window", () => {
    const dialogs = readCss("src/styles/dialogs.css");
    const modal = declarationBlock(dialogs, ".modal");
    expect(modal).toContain("border-radius: 4px;");
    expect(modal).toContain("box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);");
    expect(modal).toContain("background: var(--dialog-shell);");
    // Subtle dialog text steps up a role so it stays AA on the section washes
    // over the flat body; the shell's --muted-2 is untouched.
    expect(modal).toContain("--muted-2: var(--muted);");
    expect(modal).not.toContain("var(--shadow)");
    expect(modal).not.toContain("border-radius: 11px");

    const header = declarationBlock(dialogs, ".modal-header");
    expect(header).toContain("padding: 10px 14px;");
    expect(header).toContain("background: var(--dialog-panel);");
    expect(header).toContain("border-bottom: 1px solid var(--border);");
    expect(declarationBlock(dialogs, ".modal-header h2")).toContain("color: var(--text-strong);");
    // `.modal-footer` also appears in the combined flex rule above its own
    // block, so match the block that carries the divider directly.
    expect(dialogs).toMatch(/\.modal-footer \{[^}]*border-top: 1px solid var\(--border\);/s);

    expect(declarationBlock(dialogs, ".modal-close")).toContain("border-radius: 3px;");
    expect(declarationBlock(dialogs, ".modal-close:hover")).toContain(
      "background: var(--panel-hover);",
    );
    expect(declarationBlock(dialogs, ".modal-close:hover")).toContain(
      "border-color: var(--border-hover);",
    );
    expect(declarationBlock(dialogs, ".modal-close:focus-visible")).toContain(
      "outline: 1px solid var(--accent-strong);",
    );
    expect(declarationBlock(dialogs, ".modal-close:focus-visible")).toContain(
      "outline-offset: 1px;",
    );

    // The flat body comes from the dialog shell token in every palette; the
    // 1px edge still comes from the modal border token.
    const chrome = readCss("src/styles/themes/chrome.css");
    expect(declarationBlock(chrome, ".modal")).toContain("background: var(--dialog-shell);");
    expect(declarationBlock(chrome, ".modal")).toContain(
      "border-color: var(--modal-border, #3a444a);",
    );
    expect(chrome).not.toContain("background: var(--modal-grad");

    // Footer buttons: ghost is the raised outlined look inside a dialog, and
    // the primary is tinted (never the solid global fill). Danger keeps its
    // own pattern because the tinted rule excludes it.
    const ghost = declarationBlock(dialogs, ".modal .btn-ghost");
    expect(ghost).toContain("background: var(--panel-raised);");
    expect(ghost).toContain("border-color: var(--border);");
    expect(ghost).toContain("color: var(--text);");
    const primary = declarationBlock(dialogs, ".modal .btn-primary:not(.btn-danger)");
    expect(primary).toContain("background: color-mix(in srgb, var(--jade) 22%, transparent);");
    expect(primary).toContain("border-color: var(--jade);");
    expect(primary).toContain("color: color-mix(in srgb, var(--jade) 15%, var(--text-strong));");
    expect(
      declarationBlock(dialogs, ".modal .btn-primary:not(.btn-danger):hover:not(:disabled)"),
    ).toContain("background: color-mix(in srgb, var(--jade) 30%, transparent);");
    expect(declarationBlock(dialogs, ".modal .btn-primary:not(.btn-danger):disabled")).toContain(
      "opacity: 1;",
    );

    // Blast radius: the global primary stays solid and the global ghost
    // stays transparent outside dialogs, and the inspector keeps its own
    // mechanism (#526): plain standard buttons, no panel ghost override.
    const shell = readCss("src/styles/shell.css");
    expect(declarationBlock(shell, ".btn-primary")).toContain("background: var(--jade);");
    expect(declarationBlock(shell, ".btn-ghost")).toContain("background: transparent;");
    expect(shell).not.toContain(".modal .btn-primary");
    expect(readCss("src/styles/inspector.css")).not.toContain(".inspector .btn-ghost");
    expect(readCss("src/styles/inspector.css")).toContain(
      ".inspector .icon-btn.inspector-settings",
    );
  });

  it("keeps the v8 accent on dark dialog primaries and checked switches (#562 follow-up)", () => {
    // The grouped dark `.modal .btn` rule carries the :root:not(...) prefix
    // and loads after dialogs.css, so an unguarded primary/switch state
    // would lose to it and render flat. The dark rules below must carry
    // the same prefix plus their state selectors (higher specificity) and
    // sit after the grouped rule in chrome.css.
    const chrome = readCss("src/styles/themes/chrome.css");
    const dark = ':root:not([data-theme="light-green"]):not([data-theme="light-grey"])';
    const primary = declarationBlock(chrome, `${dark}\n  .modal\n  .btn-primary:not(.btn-danger)`);
    expect(primary).toContain("background: var(--accent);");
    expect(primary).toContain("border-color: var(--accent);");
    expect(primary).toContain("color: var(--on-accent);");
    const primaryHover = declarationBlock(
      chrome,
      `${dark}\n  .modal\n  .btn-primary:not(.btn-danger):hover:not(:disabled)`,
    );
    expect(primaryHover).toContain("background: var(--accent-strong);");
    expect(primaryHover).toContain("color: var(--on-accent);");
    expect(
      declarationBlock(chrome, `${dark}\n  .modal\n  .btn-primary:not(.btn-danger):disabled`),
    ).toContain("opacity: 1;");
    // The primary rules come after the grouped resting/hover rules they
    // must outrank; danger primaries stay excluded by :not(.btn-danger).
    expect(chrome.indexOf(".btn-primary:not(.btn-danger)")).toBeGreaterThan(
      chrome.indexOf(".modal .btn,"),
    );
    expect(chrome.indexOf(".btn-primary:not(.btn-danger)")).toBeGreaterThan(
      chrome.indexOf(".modal .btn-ghost:hover:not(:disabled)"),
    );

    // Checked switches keep the accent wash + border in dark dialogs; the
    // rest state stays on the inset step (settings.css supplies the knob).
    expect(declarationBlock(chrome, `${dark} .modal .switch`)).toContain(
      "background: var(--dialog-inset);",
    );
    const checked = declarationBlock(chrome, `${dark}\n  .modal\n  .switch[aria-checked="true"]`);
    expect(checked).toContain("background: var(--jade-dim);");
    expect(checked).toContain(
      "border-color: color-mix(in srgb, var(--accent) 45%, var(--dialog-border));",
    );
    expect(chrome.indexOf('.switch[aria-checked="true"]')).toBeGreaterThan(
      chrome.indexOf(".modal .switch {"),
    );
  });

  it("keeps the takeoff hub look through the shared V5 rules, not a scoped copy (#523/#649)", () => {
    const takeoff = readCss("src/styles/takeoffSettings.css");
    expect(takeoff).not.toContain(".takeoff-settings-modal");
    expect(takeoff).not.toMatch(/\.modal\b/);
    expect(takeoff).not.toMatch(/border-radius:\s*(?:3|5|6|7|10)px/);
    // The shared V5 shell owns the hub's title and close chrome.
    const shell = readCss("src/styles/dialogPrimitives.css");
    expect(declarationBlock(shell, ".dlg-titles h2")).toContain("font-size: 15px;");
    expect(declarationBlock(shell, ".dlg-close")).toContain("width: 28px;");
    expect(shell).toContain("border-radius: var(--radius-shell);");
  });

  it("aligns the help lightbox and the perf panel with the shared chrome (#523)", () => {
    const help = readCss("src/styles/help.css");
    const image = declarationBlock(help, ".help-lightbox img");
    expect(image).toContain("border-radius: 4px;");
    expect(image).toContain("box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);");
    const lightboxClose = declarationBlock(help, ".help-lightbox-close");
    expect(lightboxClose).toContain("background: transparent;");
    expect(lightboxClose).toContain("border-color: transparent;");
    expect(lightboxClose).toContain("border-radius: 3px;");
    expect(declarationBlock(help, ".help-lightbox-close:hover")).toContain(
      "background: var(--panel-hover);",
    );
    expect(declarationBlock(help, ".help-lightbox-close:hover")).toContain("color: var(--text);");

    const perfCss = readCss("src/styles/perfMonitor.css");
    const panelCss = declarationBlock(perfCss, ".perf-panel");
    expect(panelCss).toContain("border-radius: 4px;");
    expect(panelCss).toContain("box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);");
    expect(declarationBlock(perfCss, ".perf-button-close")).toContain("border-radius: 3px;");
    // The close control is the shared mono-SVG icon, never a text glyph.
    const perfPanel = readCss("src/features/perfMonitor/panel.ts");
    expect(perfPanel).toContain('icon("close"');
    expect(perfPanel).not.toContain('"×"');
  });

  it("fails a palette whose title row or tinted primary cannot carry its text (#523)", () => {
    const titleCss = readCss("src/styles/themes/steel.css").replace(
      /(--text-strong:\s*)#[0-9a-f]{6};/i,
      "$1#8a8a8a;",
    );
    const titleIssues = checkThemeTokens("steel", titleCss);
    expect(
      titleIssues.some((issue) => issue.includes("dialog title row") && issue.includes("4.5:1")),
    ).toBe(true);
    expect(
      titleIssues.some((issue) => issue.includes("dialog primary text") && issue.includes("4.5:1")),
    ).toBe(true);

    const tintCss = readCss("src/styles/themes/steel.css").replace(
      /(--jade:\s*)#[0-9a-f]{6};/i,
      "$1#d8d8d8;",
    );
    const tintIssues = checkThemeTokens("steel", tintCss);
    expect(
      tintIssues.some((issue) => issue.includes("dialog primary text") && issue.includes("4.5:1")),
    ).toBe(true);

    const mutedCss = readCss("src/styles/themes/steel.css").replace(
      /(--muted:\s*)#[0-9a-f]{6};/i,
      "$1#8a8a8a;",
    );
    const mutedIssues = checkThemeTokens("steel", mutedCss);
    expect(
      mutedIssues.some((issue) => issue.includes("dialog subtle text") && issue.includes("4.5:1")),
    ).toBe(true);
    expect(mutedIssues.some((issue) => issue.includes("dialog section wash"))).toBe(true);
  });
});

describe("shared dark dialog ramp (#556, v8 #562)", () => {
  // The V5 steps, defined once for every shared dark palette.
  const RAMP = {
    "--dialog-shell": "#2b2f36",
    "--dialog-panel": "#313740",
    "--dialog-inset": "#1e2126",
    "--dialog-head": "#383e48",
    "--dialog-head-grad": "linear-gradient(180deg, #3a404a, #343a42)",
    "--dialog-side": "#262a30",
    "--dialog-border": "#444b56",
    "--dialog-border-strong": "#5a6371",
    "--dialog-text": "#f0f2f5",
    "--dialog-text-2": "#dadee3",
    "--dialog-text-3": "#c2c6ce",
    "--dialog-accent": "#cfe2f6",
    "--dialog-accent-hover": "#d7e8f8",
    "--dialog-accent-ink": "#122536",
    "--dialog-accent-soft": "rgba(184, 212, 241, 0.13)",
    "--dialog-accent-line": "rgba(184, 212, 241, 0.34)",
    "--dialog-danger": "#f9d7d7",
    "--dialog-danger-soft": "rgba(248, 205, 205, 0.12)",
    "--dialog-danger-line": "rgba(248, 205, 205, 0.34)",
    "--dialog-danger-ink": "#2a1111",
    "--dialog-warn": "#f4daaa",
    "--dialog-warn-soft": "rgba(240, 204, 138, 0.12)",
    "--dialog-warn-line": "rgba(240, 204, 138, 0.3)",
    "--dialog-success": "#c6e8bf",
    "--dialog-success-soft": "rgba(185, 227, 176, 0.12)",
    "--dialog-success-line": "rgba(185, 227, 176, 0.3)",
    "--dialog-local": "#eddcbe",
    "--dialog-local-soft": "rgba(227, 200, 146, 0.13)",
    "--dialog-local-line": "rgba(227, 200, 146, 0.3)",
    "--dialog-hover": "rgba(255, 255, 255, 0.06)",
    "--dialog-hover-strong": "rgba(255, 255, 255, 0.1)",
    "--dialog-shadow": "0 26px 70px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.04)",
    "--dialog-pop": "#30353d",
    "--dialog-scroll": "#4b525d",
    "--dialog-scroll-hover": "#5a6371",
  };
  const lightness = (hex: string) => {
    const channels = [1, 3, 5].map(
      (index) => Number.parseInt(hex.slice(index, index + 2), 16) / 255,
    );
    return (Math.max(...channels) + Math.min(...channels)) / 2;
  };

  it("defines the ramp once in tokens.css for exactly the shared dark themes", () => {
    const css = readCss("src/styles/tokens.css");
    expect(Object.fromEntries(sharedDialogTokens())).toEqual(RAMP);
    expect([...sharedDialogTokens().keys()]).toEqual(DIALOG_TOKENS);
    // Exactly one selector entry per shared theme in tokens.css, and none of
    // the palettes that keep their own steps leak into the shared group.
    for (const theme of SHARED_DARK_DIALOG_THEMES) {
      expect(css.match(new RegExp(`data-theme="${theme}"`, "g")), theme).toHaveLength(1);
    }
    for (const theme of THEMES.filter((entry) => !SHARED_DARK_DIALOG_THEMES.includes(entry))) {
      expect(css, theme).not.toContain(`data-theme="${theme}"`);
    }
    // Steps stay separated, never flattened: inset < shell < panel < head,
    // each step at least the phase-8 navy separation.
    const steps = ["--dialog-inset", "--dialog-shell", "--dialog-panel", "--dialog-head"].map(
      (token) => lightness(RAMP[token as keyof typeof RAMP]),
    );
    for (let index = 1; index < steps.length; index += 1) {
      expect(steps[index] - steps[index - 1]).toBeGreaterThanOrEqual(0.02);
    }
  });

  it("dark palettes rely on the ramp; light palettes define their own steps", () => {
    for (const theme of SHARED_DARK_DIALOG_THEMES) {
      const tokens = parseTokens(readCss(`src/styles/themes/${theme}.css`));
      for (const token of DIALOG_TOKENS) {
        expect(tokens.has(token), `${theme}: ${token}`).toBe(false);
      }
    }
    for (const theme of THEMES.filter((entry) => !SHARED_DARK_DIALOG_THEMES.includes(entry))) {
      const tokens = parseTokens(readCss(`src/styles/themes/${theme}.css`));
      for (const token of DIALOG_TOKENS) {
        expect(tokens.has(token), `${theme}: ${token}`).toBe(true);
      }
    }
  });

  it("pins the dialog AA pairs for every palette against its effective dialog steps", () => {
    const shared = sharedDialogTokens();
    for (const theme of THEMES) {
      expect(
        checkThemeTokens(theme, readCss(`src/styles/themes/${theme}.css`), shared),
        theme,
      ).toEqual([]);
    }
    // Dormant palettes are not in THEMES, but with the ramp merged they must
    // not report any missing or failing dialog step either.
    for (const theme of ["graphite", "jade"]) {
      const issues = checkThemeTokens(theme, readCss(`src/styles/themes/${theme}.css`), shared);
      expect(
        issues.filter((issue) => issue.includes("--dialog-")),
        theme,
      ).toEqual([]);
    }
  });

  it("keeps dialog borders visible against shell, panel and inset in every palette (#557)", () => {
    // A border sits between two surfaces: matching only one neighbour is
    // the Slate screenshot bug, where card edges vanished against the
    // panel step. The gate pins both roles against all three steps.
    const shared = sharedDialogTokens();
    for (const theme of THEMES) {
      const issues = checkThemeTokens(theme, readCss(`src/styles/themes/${theme}.css`), shared);
      expect(
        issues.filter((issue) => issue.includes("--dialog-border")),
        theme,
      ).toEqual([]);
    }
    // A steel border tuned to the panel step alone disappears there. Steel
    // shares the ramp, so fade the shared border role instead of a palette step.
    const fadedShared = new Map(shared);
    fadedShared.set("--dialog-border", "#33373f");
    const issues = checkThemeTokens("steel", readCss("src/styles/themes/steel.css"), fadedShared);
    expect(
      issues.some(
        (issue) =>
          issue.includes("--dialog-border on --dialog-panel") && issue.includes("needs 1.3:1"),
      ),
    ).toBe(true);
    // The strong role has the higher bar, on the shared ramp too.
    const weakStrong = readCss("src/styles/themes/light-green.css").replace(
      /--dialog-border-strong:\s*#[0-9a-f]{6};/i,
      "--dialog-border-strong: #d5dde7;",
    );
    expect(
      checkThemeTokens("light-green", weakStrong, shared).some(
        (issue) =>
          issue.includes("--dialog-border-strong on --dialog-inset") &&
          issue.includes("needs 1.9:1"),
      ),
    ).toBe(true);
    // The light palettes define their own border values.
    for (const theme of THEMES.filter((entry) => !SHARED_DARK_DIALOG_THEMES.includes(entry))) {
      const tokens = parseTokens(readCss(`src/styles/themes/${theme}.css`));
      expect(tokens.has("--dialog-border"), `${theme}: --dialog-border`).toBe(true);
      expect(tokens.has("--dialog-border-strong"), `${theme}: --dialog-border-strong`).toBe(true);
    }
  });

  it("stays honest without the ramp, for steel, and when a dark palette forks its own step", () => {
    const shared = sharedDialogTokens();
    // A shared dark palette checked on its own file reports the steps missing:
    // the gate cannot pass it by silently skipping the dialog pairs.
    const missing = DIALOG_TOKENS.join(", ");
    const navyCss = readCss("src/styles/themes/navy.css");
    expect(checkThemeTokens("navy", navyCss)).toContain(`navy: missing ${missing}`);
    // Steel shares the ramp too: checked without it, its own file reports
    // the steps missing, exactly like navy above.
    expect(checkThemeTokens("steel", readCss("src/styles/themes/steel.css"))).toContain(
      `steel: missing ${missing}`,
    );
    // A dark palette that re-adds its own step is a fork of the fixed ramp.
    const forked = navyCss.replace(
      "--statusbar-bg:",
      "--dialog-shell: #000000;\n  --statusbar-bg:",
    );
    expect(checkThemeTokens("navy", forked, shared)).toContain(
      "navy: defines --dialog-shell; dark themes use the shared ramp in tokens.css (#556)",
    );
  });
});

describe("boot theme sync (#427)", () => {
  it("keeps the boot script's light list in step with LIGHT_THEMES", () => {
    // boot-theme.js is a standalone pre-paint script and cannot import
    // LIGHT_THEMES, so the pin is textual: editing only one side fails here
    // instead of shipping a boot screen in the wrong colour scheme.
    const boot = readCss("public/boot-theme.js");
    const light = [...LIGHT_THEMES].sort();
    expect(bootLightThemes(boot)).toEqual(light);
    // Prove the extraction notices drift in either direction: swapping a
    // light id for a dark one, and dropping a light id, must both differ.
    expect(bootLightThemes(boot.replace('theme === "light-grey"', 'theme === "navy"'))).not.toEqual(
      light,
    );
    expect(bootLightThemes(boot.replace(' || theme === "light-grey"', ""))).not.toEqual(light);
  });

  it("gives every selectable palette a boot palette", () => {
    const boot = readCss("public/boot-theme.js");
    for (const theme of THEMES) {
      expect(boot, theme).toMatch(new RegExp(`(?:^|\\s)(?:"${theme}"|${theme})\\s*:\\s*\\{`));
    }
    expect(boot).not.toMatch(/^\s*(?:"jade"|jade|graphite)\s*:/m);
  });

  // The boot script is an IIFE over localStorage/window/document, so it can
  // be executed directly in jsdom: this pins the pre-paint migration path,
  // not just the text of the file.
  function runBootTheme(storedTheme: string | null, systemLight?: boolean) {
    const rootEl = document.documentElement;
    rootEl.removeAttribute("data-theme");
    rootEl.style.cssText = "";
    if (storedTheme === null) localStorage.removeItem("gridscalr.preferences.v1");
    else localStorage.setItem("gridscalr.preferences.v1", JSON.stringify({ theme: storedTheme }));
    if (systemLight !== undefined) mockSystem(systemLight);
    new Function(readCss("public/boot-theme.js"))();
    return {
      theme: rootEl.dataset.theme,
      bg: rootEl.style.getPropertyValue("--boot-bg"),
    };
  }

  it("paints Steel by default and migrates Jade/Graphite before first paint (#516)", () => {
    expect(runBootTheme(null)).toEqual({ theme: "steel", bg: "#595959" });
    for (const disabled of ["jade", "graphite", "default"]) {
      expect(runBootTheme(disabled), disabled).toEqual({ theme: "steel", bg: "#595959" });
    }
  });

  it("keeps kept palettes and the System mapping in the boot script (#516)", () => {
    expect(runBootTheme("slate")).toEqual({ theme: "slate", bg: "#2f343b" });
    expect(runBootTheme("medium-grey").theme).toBe("medium-grey");
    expect(runBootTheme("system", false).theme).toBe("steel");
    expect(runBootTheme("system", true).theme).toBe("light-green");
    expect(runBootTheme("unknown-theme")).toEqual({ theme: "steel", bg: "#595959" });
  });
});
