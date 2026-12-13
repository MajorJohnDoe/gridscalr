import { describe, expect, it } from "vitest";
import {
  HELP_IMAGE_NAMES,
  helpImageNamesForLocale,
  localizedHelpImageUrl,
  resolvableHelpImageNames,
  resolveHelpImage,
} from "../src/help/images";

describe("help images", () => {
  it("bundles the documented screenshots", () => {
    expect(HELP_IMAGE_NAMES).toEqual(
      expect.arrayContaining([
        "export.png",
        "hero.png",
        "layers.png",
        "markups.png",
        "measure.png",
        "markups-list.png",
        "quantities.png",
        "symbols.png",
        "workflows-help.png",
      ]),
    );
  });

  it("resolves a screenshot by basename, including relative paths", () => {
    const url = resolveHelpImage("../../docs/screenshots/hero.png");
    expect(url).toBeTruthy();
    expect(resolveHelpImage("screenshots/hero.png")).toBe(url);
  });

  it("rejects images outside the bundled screenshot set", () => {
    expect(resolveHelpImage("../../README.md")).toBeNull();
    expect(resolveHelpImage("screenshots/missing.png")).toBeNull();
  });

  it("bundles a Swedish screenshot for every documented screenshot", () => {
    expect(helpImageNamesForLocale("sv")).toEqual(HELP_IMAGE_NAMES);
    expect(helpImageNamesForLocale("sv")).toContain("hero.png");
  });

  it("resolves the Swedish image in the Swedish locale and the English one otherwise", () => {
    const english = resolveHelpImage("screenshots/hero.png", "en");
    const swedish = resolveHelpImage("screenshots/hero.png", "sv");
    expect(english).toBeTruthy();
    expect(swedish).toBeTruthy();
    expect(swedish).not.toBe(english);
    expect(resolveHelpImage("screenshots/hero.png", "en-XA")).toBe(english);
    expect(resolveHelpImage("screenshots/missing.png", "sv")).toBeNull();
  });

  it("names every image resolvable in Swedish, including English fallbacks", () => {
    const localized = new Map([
      ["hero.png", "/sv/hero.png"],
      ["sv-only.png", "/sv/sv-only.png"],
    ]);
    const english = new Map([
      ["hero.png", "/hero.png"],
      ["export.png", "/export.png"],
    ]);
    // A Swedish capture missing for export.png does not remove it from the
    // Swedish set: resolveHelpImage falls back to English for that name.
    expect(resolvableHelpImageNames("sv", localized, english)).toEqual([
      "export.png",
      "hero.png",
      "sv-only.png",
    ]);
    expect(resolvableHelpImageNames("en", localized, english)).toEqual(["export.png", "hero.png"]);
    expect(resolvableHelpImageNames("en-XA", localized, english)).toEqual([
      "export.png",
      "hero.png",
    ]);
    // The names helper and the URL resolver agree on every name, partial or not.
    for (const name of resolvableHelpImageNames("sv", localized, english)) {
      expect(localizedHelpImageUrl(name, "sv", localized, english)).not.toBeNull();
    }
    expect(localizedHelpImageUrl("missing.png", "sv", localized, english)).toBeNull();
    expect(resolvableHelpImageNames("sv", localized, english)).not.toContain("missing.png");
  });

  it("falls back to the English image when a Swedish capture is missing", () => {
    const localized = new Map([["hero.png", "/sv/hero.png"]]);
    const english = new Map([
      ["hero.png", "/hero.png"],
      ["export.png", "/export.png"],
    ]);
    expect(localizedHelpImageUrl("hero.png", "sv", localized, english)).toBe("/sv/hero.png");
    expect(localizedHelpImageUrl("export.png", "sv", localized, english)).toBe("/export.png");
    expect(localizedHelpImageUrl("hero.png", "en", localized, english)).toBe("/hero.png");
    expect(localizedHelpImageUrl("missing.png", "sv", localized, english)).toBeNull();
  });
});
