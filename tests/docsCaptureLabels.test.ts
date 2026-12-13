import { describe, expect, it } from "vitest";
import {
  CAPTURE_LABEL_KEYS,
  captureLabels,
  type CaptureLabels,
} from "../scripts/docs-capture-labels.mjs";
import en from "../src/i18n/locales/en.json";
import sv from "../src/i18n/locales/sv.json";

const catalogs: Record<"en" | "sv", Record<string, string>> = { en, sv };

describe("docs capture labels", () => {
  it("resolves every label verbatim from the locale catalogs", () => {
    for (const locale of ["en", "sv"] as const) {
      const labels = captureLabels(locale);
      for (const [semantic, key] of Object.entries(CAPTURE_LABEL_KEYS)) {
        expect(labels[semantic], `${locale} ${semantic}`).toBe(catalogs[locale][key]);
      }
    }
  });

  it("keeps the English accessible-name shapes the flow has always used", () => {
    const labels = captureLabels("en") as CaptureLabels & Record<string, unknown>;
    const pattern = (name: string) => labels[name] as RegExp;
    expect(pattern("exportGroupPattern").test("Export")).toBe(true);
    expect(pattern("legendPattern").test("Legend")).toBe(true);
    expect(pattern("newMeasurementOptionsPattern").test("New measurement options: category")).toBe(
      true,
    );
    expect(pattern("manageFieldsPattern").test("Manage fields…")).toBe(true);
    expect(pattern("statusChipPattern").test("Show save, backup and autosave status.")).toBe(true);
    expect(pattern("expandMeasurementsPattern").test("Expand Measurements (3 items)")).toBe(true);
    expect(pattern("collapseMeasurementsPattern").test("Collapse Measurements (3 items)")).toBe(
      true,
    );
    // Pre-#493 shape restored (#494): an optional single character, not `.*`.
    expect(pattern("expandMeasurementsPattern").source).toBe("Expand .?Measurements");
    expect(pattern("collapseMeasurementsPattern").source).toBe("Collapse .?Measurements");
    expect(labels.countTypeNameFor("Socket")).toBe("Count type name: Socket");
    expect(labels.helpSearchQuery).toBe("quantities");
  });

  it("derives the Swedish patterns from the Swedish catalog text", () => {
    const labels = captureLabels("sv") as CaptureLabels & Record<string, unknown>;
    const pattern = (name: string) => labels[name] as RegExp;
    expect(pattern("exportGroupPattern").test("Exportera")).toBe(true);
    expect(pattern("legendPattern").test("Teckenförklaring")).toBe(true);
    expect(
      pattern("newMeasurementOptionsPattern").test("Alternativ för ny mätning: kategori, rum, typ"),
    ).toBe(true);
    expect(pattern("manageFieldsPattern").test("Hantera fält…")).toBe(true);
    expect(
      pattern("statusChipPattern").test(
        "Visa status för sparning, säkerhetskopior och autosparning.",
      ),
    ).toBe(true);
    expect(pattern("expandMeasurementsPattern").test("Expandera Measurements (3 objekt)")).toBe(
      true,
    );
    expect(pattern("collapseMeasurementsPattern").test("Fäll ihop Measurements (3 objekt)")).toBe(
      true,
    );
    expect(pattern("expandMeasurementsPattern").source).toBe("Expandera .?Measurements");
    expect(pattern("collapseMeasurementsPattern").source).toBe("Fäll ihop .?Measurements");
    expect(labels.countTypeNameFor("Socket")).toBe("Antalstypens namn: Socket");
    expect(labels.helpSearchQuery).toBe("mängd");
  });

  it("rejects an unsupported locale instead of guessing translations", () => {
    expect(() => captureLabels("de")).toThrow(/Unsupported docs capture locale/);
  });
});
