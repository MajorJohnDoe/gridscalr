import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DIALOG_COMPOSITE_MINIMUM,
  checkThemeTokens,
  dialogCompositeChecks,
  parseSharedDarkDialogTokens,
  parseTokens,
} from "../scripts/theme-token-rules.mjs";

const root = resolve(__dirname, "..");

function read(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

/** Shared fixed dark ramp (#649) plus the two tuned light palettes. */
function tokenPalettes() {
  return {
    "light-green": parseTokens(read("src/styles/themes/light-green.css")),
    "light-grey": parseTokens(read("src/styles/themes/light-grey.css")),
    "shared-dark": parseSharedDarkDialogTokens(read("src/styles/tokens.css")),
  };
}

describe("V5 dialog composite contrast (#649)", () => {
  it("computes tinted dialog contrast on real composite washes in every palette", () => {
    const palettes = tokenPalettes();
    const computed = Object.fromEntries(
      Object.entries(palettes).map(([name, tokens]) => [name, dialogCompositeChecks(tokens)]),
    );
    for (const [name, checks] of Object.entries(computed)) {
      expect(checks.length, name).toBeGreaterThan(250);
      for (const check of checks) {
        expect(
          check.ratio,
          `${name}: ${check.foreground} on ${check.background}`,
        ).toBeGreaterThanOrEqual(DIALOG_COMPOSITE_MINIMUM - 0.005);
      }
    }
    const has = (palette: keyof typeof computed, foreground: string, background: string) =>
      computed[palette].some(
        (check) => check.foreground === foreground && check.background === background,
      );
    // Confirmed round-1 failures: light-theme status/accent text on inset and
    // selected-row washes, plus nested selected-row pills.
    for (const palette of ["light-green", "light-grey", "shared-dark"] as const) {
      expect(
        has(palette, "--dialog-accent", "--dialog-accent-soft over --dialog-inset"),
        `${palette}: accent pill/table inset`,
      ).toBe(true);
      expect(
        has(palette, "--dialog-danger", "--dialog-danger-soft over --dialog-inset"),
        `${palette}: danger pill/table inset`,
      ).toBe(true);
      expect(
        has(
          palette,
          "--dialog-accent",
          "--dialog-accent-soft over --dialog-accent-soft over --dialog-panel",
        ),
        `${palette}: nested selected-row accent`,
      ).toBe(true);
      expect(
        has(
          palette,
          "--dialog-danger",
          "--dialog-danger-soft over --dialog-accent-soft over --dialog-panel",
        ),
        `${palette}: nested selected-row pill`,
      ).toBe(true);
      expect(
        has(palette, "--dialog-danger", "--dialog-danger-soft over --dialog-head-grad stop 1"),
        `${palette}: header gradient wash`,
      ).toBe(true);
    }
    expect(has("light-grey", "--dialog-warn", "--dialog-warn-soft over --dialog-inset")).toBe(true);
    expect(has("light-grey", "--dialog-success", "--dialog-success-soft over --dialog-inset")).toBe(
      true,
    );
    expect(has("light-grey", "--dialog-local", "--dialog-local-soft over --dialog-inset")).toBe(
      true,
    );
  });

  it("fails a palette whose tinted V5 roles cannot carry text on composite washes", () => {
    const shared = parseSharedDarkDialogTokens(read("src/styles/tokens.css"));
    const green = read("src/styles/themes/light-green.css")
      .replace(/--dialog-accent:\s*#[0-9a-f]{6};/i, "--dialog-accent: #087c61;")
      .replace(/--dialog-danger:\s*#[0-9a-f]{6};/i, "--dialog-danger: #b42f2f;");
    const greenIssues = checkThemeTokens("light-green", green, shared);
    expect(
      greenIssues.some((issue) =>
        issue.includes("--dialog-accent on --dialog-accent-soft over --dialog-inset"),
      ),
    ).toBe(true);
    expect(
      greenIssues.some((issue) =>
        issue.includes(
          "--dialog-accent on --dialog-accent-soft over --dialog-accent-soft over --dialog-panel",
        ),
      ),
    ).toBe(true);
    expect(
      greenIssues.some((issue) =>
        issue.includes("--dialog-danger on --dialog-danger-soft over --dialog-inset"),
      ),
    ).toBe(true);

    const grey = read("src/styles/themes/light-grey.css")
      .replace(/--dialog-danger:\s*#[0-9a-f]{6};/i, "--dialog-danger: #a12727;")
      .replace(/--dialog-warn:\s*#[0-9a-f]{6};/i, "--dialog-warn: #744600;");
    const greyIssues = checkThemeTokens("light-grey", grey, shared);
    expect(
      greyIssues.some((issue) =>
        issue.includes("--dialog-danger on --dialog-danger-soft over --dialog-inset"),
      ),
    ).toBe(true);
    expect(
      greyIssues.some((issue) =>
        issue.includes("--dialog-warn on --dialog-warn-soft over --dialog-inset"),
      ),
    ).toBe(true);

    const dark = new Map(shared);
    dark.set("--dialog-accent", "#b8d4f1");
    dark.set("--dialog-danger", "#f8cdcd");
    const darkIssues = checkThemeTokens("steel", read("src/styles/themes/steel.css"), dark);
    expect(
      darkIssues.some((issue) =>
        issue.includes(
          "--dialog-accent on --dialog-accent-soft over --dialog-accent-soft over --dialog-panel",
        ),
      ),
    ).toBe(true);
    expect(
      darkIssues.some((issue) =>
        issue.includes(
          "--dialog-danger on --dialog-danger-soft over --dialog-accent-soft over --dialog-head",
        ),
      ),
    ).toBe(true);
  });
});
