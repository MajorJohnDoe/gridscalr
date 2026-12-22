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
});
