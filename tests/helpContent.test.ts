// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { HELP_CONTENT, QUICK_START_SV, USER_GUIDE_SV } from "../src/help/content";
import { renderMarkdown } from "../src/help/markdown";
import { helpContentFor, isHelpContentLocalized } from "../src/i18n/help";
import { setLanguagePreference } from "../src/i18n";

afterEach(async () => {
  await setLanguagePreference("en");
});

describe("help content locale selection", () => {
  it("serves the Swedish guide for Swedish and the English guide otherwise", () => {
    expect(helpContentFor("guide", "sv")).toBe(USER_GUIDE_SV);
    expect(USER_GUIDE_SV).toContain("# Användarguide för GridScalr");
    expect(helpContentFor("guide", "en")).toBe(HELP_CONTENT.guide);
    expect(helpContentFor("guide", "en")).toContain("# GridScalr User Guide");
  });

  it("falls back to English for topics without a Swedish translation", () => {
    expect(helpContentFor("workflows", "sv")).toBe(HELP_CONTENT.workflows);
    expect(helpContentFor("shortcuts", "sv")).toBe(HELP_CONTENT.shortcuts);
    expect(helpContentFor("quickstart", "sv")).toBe(QUICK_START_SV);
  });

  it("falls back to English for locales without their own help bundle", () => {
    expect(helpContentFor("guide", "en-XA")).toBe(HELP_CONTENT.guide);
    expect(isHelpContentLocalized("guide", "en-XA")).toBe(false);
  });

  it("reports which topics are localized per locale", () => {
    expect(isHelpContentLocalized("guide", "sv")).toBe(true);
    expect(isHelpContentLocalized("quickstart", "sv")).toBe(true);
    expect(isHelpContentLocalized("workflows", "sv")).toBe(false);
    expect(isHelpContentLocalized("shortcuts", "sv")).toBe(false);
    expect(isHelpContentLocalized("guide", "en")).toBe(false);
  });

  it("follows the active UI language without a restart", async () => {
    await setLanguagePreference("sv");
    expect(helpContentFor("guide")).toBe(USER_GUIDE_SV);
    await setLanguagePreference("en");
    expect(helpContentFor("guide")).toBe(HELP_CONTENT.guide);
  });
});

describe("Swedish user guide structure", () => {
  const headingLevels = (markdown: string): number[] =>
    [...markdown.matchAll(/^(#{1,6})\s+/gm)].map((match) => match[1].length);

  const imageSources = (markdown: string): string[] =>
    [...markdown.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)].map((match) => match[1]);

  it("keeps the English heading structure and screenshot order", () => {
    expect(headingLevels(USER_GUIDE_SV)).toEqual(headingLevels(HELP_CONTENT.guide));
    expect(imageSources(USER_GUIDE_SV)).toEqual(imageSources(HELP_CONTENT.guide));
  });

  it("resolves every internal anchor against the rendered heading ids", () => {
    for (const guide of [HELP_CONTENT.guide, USER_GUIDE_SV]) {
      const html = renderMarkdown(guide);
      const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]));
      const anchors = [...html.matchAll(/ href="#([^"]+)"/g)].map((match) => match[1]);
      expect(anchors.length).toBeGreaterThan(0);
      for (const anchor of anchors) expect(ids.has(anchor), anchor).toBe(true);
    }
  });

  it("slugifies Swedish headings with Unicode letters intact", () => {
    const html = renderMarkdown("## Mät och räkna\n\nText.\n");
    expect(html).toContain('<h2 id="mät-och-räkna">Mät och räkna</h2>');
  });
});
