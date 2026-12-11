import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "..");

function readText(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), "utf8");
}

function declarationBlock(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`\\n${escaped}\\s*\\{([^}]*)\\}`).exec(css);
  if (!match) throw new Error(`Missing CSS rule for ${selector}`);
  return match[1];
}

describe("Markups rail label (#506)", () => {
  it("hides the visible label in the collapsed 40px rail", () => {
    const rail = readText("src/styles/rail.css");
    expect(declarationBlock(rail, ".tool-rail:not(.is-expanded) .tool-markups span")).toContain(
      "display: none;",
    );
    // Button size is unchanged: the touch target stays 40px wide.
    const shell = readText("src/styles/shell.css");
    expect(declarationBlock(shell, ".tool-markups")).toContain("width: 40px;");
  });

  it("keeps the visible label in the expanded rail, where it fits", () => {
    const rail = readText("src/styles/rail.css");
    expect(declarationBlock(rail, ".tool-rail.is-expanded .tool-markups")).toContain(
      "width: 100%;",
    );
    expect(rail).not.toContain(".tool-rail.is-expanded .tool-markups span");
  });

  it("keeps the full Swedish and English labels unshortened", () => {
    const sv = JSON.parse(readText("src/i18n/locales/sv.json")) as Record<string, string>;
    const en = JSON.parse(readText("src/i18n/locales/en.json")) as Record<string, string>;
    expect(sv["shell.markups"]).toBe("Markeringar");
    expect(en["shell.markups"]).toBe("Markups");
  });
});
