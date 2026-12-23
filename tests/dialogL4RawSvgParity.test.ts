// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { t } from "../src/i18n";
import { openRawSvgFallbackDialog } from "../src/features/toolChest/ui/rawSvgFallbackDialog";
import { button, cleanupL3, expectL3Shell, nextFrame } from "./helpers/dialogL3";
import type * as RawSvgRasterModule from "../src/features/rawSvgRaster";

const rawMocks = vi.hoisted(() => ({
  rendererAvailable: true,
  addRaw: vi.fn(),
}));

vi.mock("../src/features/rawSvgRaster", async (importOriginal) => {
  const actual = await importOriginal<typeof RawSvgRasterModule>();
  return { ...actual, rawSvgRendererAvailable: () => rawMocks.rendererAvailable };
});

vi.mock("../src/features/toolChest/rawSvgTools", () => ({
  addRawSvgFilesToSet: rawMocks.addRaw,
}));

beforeEach(() => {
  rawMocks.rendererAvailable = true;
  rawMocks.addRaw.mockReset();
});

afterEach(() => {
  cleanupL3();
});

describe("L4 raw SVG fallback parity (#649)", () => {
  const candidate = {
    name: "Complex.svg",
    bytes: new TextEncoder().encode("<svg><text>raw</text></svg>"),
  };

  it("rejects early when no native renderer exists and never opens a dialog", async () => {
    rawMocks.rendererAvailable = false;
    const result = await openRawSvgFallbackDialog({
      home: "project",
      setId: "set",
      candidate,
    });
    expect(result).toMatchObject({
      name: "Complex.svg",
      status: "rejected",
      code: "rawSvgRendererUnavailable",
    });
    expect(document.querySelector(".dialog-layer")).toBeNull();
    expect(rawMocks.addRaw).not.toHaveBeenCalled();
  });

  it("renders the V5 table, facts and consent-gated conversion, preserving rejection errors", async () => {
    const pending = openRawSvgFallbackDialog({
      home: "project",
      setId: "set_project",
      groupId: "grp",
      candidate,
    });
    const root = expectL3Shell(document.querySelector(".raw-svg-fallback-dialog"), {
      className: "raw-svg-fallback-dialog",
      archetype: "a-std",
      footer: 2,
    });
    expect(root.querySelector(".dlg-icon.is-warn")).not.toBeNull();
    expect(root.querySelector(".dlg-sub")?.textContent).toBe(
      t("toolChest.rawSvg.confirmSubtitle", { name: "Complex.svg" }),
    );
    expect(
      [...root.querySelectorAll(".toolchest-raw-file-table th")].map((node) => node.textContent),
    ).toEqual([
      t("toolChest.rawSvg.confirmFileHeader"),
      t("toolChest.rawSvg.confirmSizeHeader"),
      t("toolChest.rawSvg.confirmResultHeader"),
    ]);
    const row = root.querySelector(".toolchest-raw-file-item")!;
    expect(row.querySelector(".toolchest-raw-file-name")?.textContent).toBe("Complex.svg");
    expect(row.querySelector(".d-pill.is-warn")?.textContent).toBe(t("toolChest.rawSvg.badge"));
    const text = root.textContent ?? "";
    expect(text).toContain(t("toolChest.rawSvg.confirmStored"));
    expect(text).toContain(t("toolChest.rawSvg.confirmNative"));
    expect(text).toContain(t("toolChest.rawSvg.confirmPaint"));
    expect(text).toContain(t("toolChest.rawSvg.confirmRaster"));
    const consent = root.querySelector<HTMLInputElement>(".raw-svg-consent input")!;
    const convert = button(root, t("toolChest.rawSvg.confirmAction"))!;
    expect(consent.checked).toBe(false);
    expect(convert.disabled).toBe(true);
    expect(convert.classList.contains("is-primary")).toBe(true);
    consent.click();
    expect(convert.disabled).toBe(false);

    rawMocks.addRaw.mockResolvedValueOnce([
      { name: "Complex.svg", status: "rejected", message: "Native render failed." },
    ]);
    convert.click();
    await nextFrame();
    expect(root.querySelector(".d-error[role=alert]")?.textContent).toBe("Native render failed.");
    expect(document.querySelector(".raw-svg-fallback-dialog")).toBe(root);

    rawMocks.addRaw.mockResolvedValueOnce([
      {
        name: "Complex.svg",
        status: "added",
        message: t("toolChest.rawSvg.resultAdded", { name: "Complex.svg" }),
      },
    ]);
    convert.click();
    await expect(pending).resolves.toMatchObject({ name: "Complex.svg", status: "added" });
    expect(rawMocks.addRaw).toHaveBeenCalledWith(
      "project",
      "set_project",
      [candidate],
      expect.objectContaining({ groupId: "grp", isCancelled: expect.any(Function) }),
    );
  });
});
