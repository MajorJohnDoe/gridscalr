// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  HELP_CONTENT,
  QUICK_START_SV,
  SHORTCUTS_SV,
  USER_GUIDE_SV,
  WORKFLOWS_SV,
} from "../src/help/content";
import { renderMarkdown } from "../src/help/markdown";
import {
  helpContentFor,
  isHelpContentLocalized,
  shouldShowEnglishFallbackNote,
} from "../src/i18n/help";
import { setLanguagePreference } from "../src/i18n";
import { openHelp } from "../src/ui/helpDialog";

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

  it("serves the Swedish workflows and shortcuts for Swedish", () => {
    expect(helpContentFor("workflows", "sv")).toBe(WORKFLOWS_SV);
    expect(WORKFLOWS_SV).toContain("# Arbetsflöden");
    expect(helpContentFor("shortcuts", "sv")).toBe(SHORTCUTS_SV);
    expect(SHORTCUTS_SV).toContain("# Kortkommandon");
    expect(helpContentFor("workflows", "en")).toBe(HELP_CONTENT.workflows);
    expect(helpContentFor("shortcuts", "en")).toBe(HELP_CONTENT.shortcuts);
    expect(helpContentFor("quickstart", "sv")).toBe(QUICK_START_SV);
  });

  it("falls back to English for locales without their own help bundle", () => {
    expect(helpContentFor("guide", "en-XA")).toBe(HELP_CONTENT.guide);
    expect(isHelpContentLocalized("guide", "en-XA")).toBe(false);
  });

  it("reports which topics are localized per locale", () => {
    expect(isHelpContentLocalized("guide", "sv")).toBe(true);
    expect(isHelpContentLocalized("quickstart", "sv")).toBe(true);
    expect(isHelpContentLocalized("workflows", "sv")).toBe(true);
    expect(isHelpContentLocalized("shortcuts", "sv")).toBe(true);
    expect(isHelpContentLocalized("guide", "en")).toBe(false);
  });

  it("follows the active UI language without a restart", async () => {
    await setLanguagePreference("sv");
    expect(helpContentFor("guide")).toBe(USER_GUIDE_SV);
    await setLanguagePreference("en");
    expect(helpContentFor("guide")).toBe(HELP_CONTENT.guide);
  });

  it("shows the English-only note only for unlocalized topics in a non-English bundle", () => {
    // English (and the en-XA pseudo-locale sharing its bundle) never get the
    // note: the content shown IS the bundle content, not a fallback.
    for (const topic of ["guide", "quickstart", "workflows", "shortcuts"] as const) {
      expect(shouldShowEnglishFallbackNote(topic, "en"), topic).toBe(false);
      expect(shouldShowEnglishFallbackNote(topic, "en-XA"), topic).toBe(false);
    }
    // Swedish: every topic is localized, so no topic gets the note.
    for (const topic of ["guide", "quickstart", "workflows", "shortcuts"] as const) {
      expect(shouldShowEnglishFallbackNote(topic, "sv"), topic).toBe(false);
    }
  });

  it("follows the active locale for the fallback note", async () => {
    await setLanguagePreference("sv");
    expect(shouldShowEnglishFallbackNote("guide")).toBe(false);
    expect(shouldShowEnglishFallbackNote("workflows")).toBe(false);
    expect(shouldShowEnglishFallbackNote("shortcuts")).toBe(false);
    expect(helpContentFor("workflows")).toBe(WORKFLOWS_SV);
    expect(helpContentFor("shortcuts")).toBe(SHORTCUTS_SV);
    await setLanguagePreference("en");
    expect(shouldShowEnglishFallbackNote("guide")).toBe(false);
    expect(shouldShowEnglishFallbackNote("workflows")).toBe(false);
  });

  it("renders the Swedish workflows without a fallback note and relabels on language change", async () => {
    await setLanguagePreference("sv");
    openHelp("workflows");
    expect(document.querySelector(".help-fallback-note")).toBeNull();
    expect(document.querySelector(".help-dialog")?.textContent).toContain("Arbetsflöden");
    expect(document.querySelector(".help-dialog")?.textContent).toContain("Drifttekniker");

    await setLanguagePreference("en");
    expect(document.querySelector(".help-fallback-note")).toBeNull();
    expect(document.querySelector(".help-dialog")?.textContent).toContain("Workflows");

    document.querySelector(".help-dialog")?.remove();
  });

  it("renders the Swedish shortcuts without a fallback note", async () => {
    await setLanguagePreference("sv");
    openHelp("shortcuts");
    expect(document.querySelector(".help-fallback-note")).toBeNull();
    expect(document.querySelector(".help-dialog")?.textContent).toContain("Kortkommandon");
    document.querySelector(".help-dialog")?.remove();

    await setLanguagePreference("en");
    openHelp("shortcuts");
    expect(document.querySelector(".help-fallback-note")).toBeNull();
    expect(document.querySelector(".help-dialog")?.textContent).toContain("Keyboard shortcuts");
    document.querySelector(".help-dialog")?.remove();
  });

  it("renders no fallback note for English or for the localized Swedish guide", async () => {
    await setLanguagePreference("en");
    openHelp("guide");
    expect(document.querySelector(".help-fallback-note")).toBeNull();
    document.querySelector(".help-dialog")?.remove();

    await setLanguagePreference("sv");
    openHelp("guide");
    expect(document.querySelector(".help-fallback-note")).toBeNull();
    expect(document.querySelector(".help-dialog")?.textContent).toContain(
      "Användarguide för GridScalr",
    );
    document.querySelector(".help-dialog")?.remove();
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

describe("Swedish workflows and shortcuts structure", () => {
  const headingLevels = (markdown: string): number[] =>
    [...markdown.matchAll(/^(#{1,6})\s+/gm)].map((match) => match[1].length);

  const imageSources = (markdown: string): string[] =>
    [...markdown.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)].map((match) => match[1]);

  const codeTokens = (markdown: string): string[] =>
    [...markdown.matchAll(/`[^`]*`/g)].map((match) => match[0]);

  it("keeps the English workflows heading structure and screenshot order", () => {
    expect(headingLevels(WORKFLOWS_SV)).toEqual(headingLevels(HELP_CONTENT.workflows));
    expect(imageSources(WORKFLOWS_SV)).toEqual(imageSources(HELP_CONTENT.workflows));
  });

  it("keeps every shortcut code token byte-identical to the English table", () => {
    expect(headingLevels(SHORTCUTS_SV)).toEqual(headingLevels(HELP_CONTENT.shortcuts));
    expect(codeTokens(SHORTCUTS_SV)).toEqual(codeTokens(HELP_CONTENT.shortcuts));
  });

  it("keeps every workflows code token byte-identical to the English workflows", () => {
    expect(codeTokens(WORKFLOWS_SV)).toEqual(codeTokens(HELP_CONTENT.workflows));
  });

  it("resolves the Swedish workflows cross-links against the Swedish guide headings", () => {
    const links = [...WORKFLOWS_SV.matchAll(/\]\(user-guide\.sv\.md#([^)]+)\)/g)].map(
      (match) => match[1],
    );
    expect(links.length).toBeGreaterThan(0);
    const html = renderMarkdown(USER_GUIDE_SV);
    const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]));
    for (const anchor of links) expect(ids.has(anchor), anchor).toBe(true);
  });
});
