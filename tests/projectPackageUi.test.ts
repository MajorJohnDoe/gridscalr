// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { t } from "../src/i18n";
import {
  packageDestinationDialog,
  packageOptionsDialog,
  runPackageJob,
} from "../src/features/projectPackage/ui";

function button(label: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (entry) => entry.textContent === label,
  );
}

afterEach(() => {
  document.querySelectorAll(".dialog-layer").forEach((node) => node.remove());
  document.body.replaceChildren();
});

describe("project package dialogs", () => {
  it("keeps every optional feature off until the user selects it", async () => {
    const pending = packageOptionsDialog(2, 1, true);
    const card = document.querySelector(".package-options-window .package-contents-card");
    expect(card?.classList.contains("d-card")).toBe(true);
    expect(card?.querySelector(".d-card-head")?.textContent).toBe(t("package.contentsTitle"));
    expect(document.querySelector(".package-options-window .d-notice")?.textContent).toBe(
      t("package.localOnlyNotice"),
    );
    const checkboxes = document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    expect(checkboxes).toHaveLength(3);
    expect([...checkboxes].every((input) => !input.checked)).toBe(true);

    checkboxes[0].checked = true;
    checkboxes[2].checked = true;
    button("Create package")?.click();

    await expect(pending).resolves.toEqual({
      includeQuantityExports: true,
      includeDrawingPdf: false,
      includeSourceScans: true,
      includeLocalToolSets: false,
      localToolSetIds: [],
    });
  });

  it("shows the expected package size and updates it with the options", async () => {
    const pending = packageOptionsDialog(2, 1, true, (options) =>
      options.includeSourceScans ? 3 * 1024 * 1024 : 2 * 1024 * 1024,
    );
    expect(document.body.textContent).toContain("Expected uncompressed size: 2.0 MB");
    const scans = document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[2];
    scans.checked = true;
    scans.dispatchEvent(new Event("change"));
    expect(document.body.textContent).toContain("Expected uncompressed size: 3.0 MB");
    button("Create package")?.click();
    await expect(pending).resolves.toEqual({
      includeQuantityExports: false,
      includeDrawingPdf: false,
      includeSourceScans: true,
      includeLocalToolSets: false,
      localToolSetIds: [],
    });
  });

  it("disables package creation in the browser fallback", async () => {
    const pending = packageOptionsDialog(1, 0, false);
    expect(button("Create package")?.disabled).toBe(true);
    expect(document.body.textContent).toContain("Project packages require the desktop app.");
    expect(button("Cancel")).toBeDefined();
    button("Cancel")?.click();
    await expect(pending).resolves.toBeNull();
  });

  it("offers reuse or replacement for an existing extraction", async () => {
    const reuse = packageDestinationDialog("Plan", "/tmp/Plan", true);
    expect(button("Replace folder")).toBeDefined();
    button("Open existing")?.click();
    await expect(reuse).resolves.toBe("reuse");

    const replace = packageDestinationDialog("Plan", "/tmp/Plan", true);
    button("Replace folder")?.click();
    await expect(replace).resolves.toBe("replace");

    const fresh = packageDestinationDialog("Plan", "/tmp/Plan", false);
    expect(button("Open existing")).toBeUndefined();
    button("Extract here")?.click();
    await expect(fresh).resolves.toBe("extract");
  });

  it("shows the uncompressed size before extraction", async () => {
    const pending = packageDestinationDialog("Plan", "/tmp/Plan", false, 5 * 1024 * 1024);
    expect(document.body.textContent).toContain("Uncompressed size: 5.0 MB");
    const card = document.querySelector(".package-destination-card");
    expect(card?.classList.contains("d-card")).toBe(true);
    expect(card?.querySelector(".d-card-head")?.textContent).toBe(t("package.destinationFolder"));
    expect(card?.querySelector(".package-destination")?.textContent).toBe("/tmp/Plan");
    expect(document.querySelector(".package-destination-size")?.textContent).toContain("5.0 MB");
    button("Extract here")?.click();
    await expect(pending).resolves.toBe("extract");
  });

  it("keeps local Tool Chest sets opt-in and returns the selected set ids", async () => {
    const pending = packageOptionsDialog(1, 0, true, undefined, [
      { id: "set_a", name: "Site tools", count: 2, sizeBytes: 512 },
      { id: "set_b", name: "Office tools", count: 1, sizeBytes: 256 },
    ]);
    const checkboxes = document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    expect(checkboxes).toHaveLength(5);
    expect(checkboxes[3].checked).toBe(false);
    expect(checkboxes[4].checked).toBe(false);
    expect(document.body.textContent).toContain("Site tools");
    checkboxes[4].checked = true;
    button("Create package")?.click();
    await expect(pending).resolves.toEqual({
      includeQuantityExports: false,
      includeDrawingPdf: false,
      includeSourceScans: false,
      includeLocalToolSets: true,
      localToolSetIds: ["set_b"],
    });
  });

  it("uses exportable counts and shows a notice for skipped template references", async () => {
    const pending = packageOptionsDialog(1, 0, true, undefined, [
      {
        id: "set_a",
        name: "Site tools",
        count: 1,
        sizeBytes: 512,
        skippedTemplateRefs: 2,
      },
    ]);
    expect(document.body.textContent).toContain("Site tools");
    expect(document.body.textContent).toContain("1 tool");
    expect(document.body.textContent).not.toContain("template references will be skipped");
    const localRow = document.querySelector(".package-local-set-row");
    expect(localRow?.querySelector(".package-local-home")?.textContent).toContain(
      t("toolChest.sources.local"),
    );
    expect(localRow?.querySelector(".package-local-home svg")).not.toBeNull();
    const checkbox = document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[3];
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event("change"));
    expect(document.body.textContent).toContain(
      "2 template references will be skipped — templates are stored separately.",
    );
    const skipped = document.querySelector<HTMLElement>(".package-tool-skipped");
    expect(skipped?.classList.contains("d-notice")).toBe(true);
    expect(skipped?.classList.contains("is-warn")).toBe(true);
    expect(skipped?.hidden).toBe(false);
    expect(skipped?.getAttribute("role")).toBe("status");
    button("Create package")?.click();
    await expect(pending).resolves.toEqual({
      includeQuantityExports: false,
      includeDrawingPdf: false,
      includeSourceScans: false,
      includeLocalToolSets: true,
      localToolSetIds: ["set_a"],
    });
  });

  it("reports progress and resolves a completed job", async () => {
    const outcome = await runPackageJob(
      "Test package",
      async (report) => {
        report.update({
          phase: "Writing package",
          processedBytes: 5,
          totalBytes: 10,
          currentFile: "documents/Plan.pdf",
        });
        return 42;
      },
      () => undefined,
    );

    expect(outcome).toEqual({ status: "ok", value: 42 });
    expect(document.querySelector(".dialog-layer")).toBeNull();
  });

  it("asks the job to cancel and reports a cancelled outcome", async () => {
    let cancelCalled = false;
    const pending = runPackageJob<number>(
      "Test package",
      (_report, isCancelled) =>
        new Promise((_resolve, reject) => {
          const timer = setInterval(() => {
            if (!isCancelled()) return;
            clearInterval(timer);
            const error = new Error("Cancelled.");
            (error as Error & { kind?: string }).kind = "cancelled";
            reject(error);
          }, 1);
        }),
      () => {
        cancelCalled = true;
      },
    );

    expect(document.body.textContent).toContain("Starting");
    const progressCard = document.querySelector(".package-progress-window .package-progress-card");
    expect(progressCard?.classList.contains("d-card")).toBe(true);
    expect(progressCard?.querySelector(".package-progress-status")?.textContent).toBe("Starting…");
    expect(progressCard?.querySelector(".d-progress")).not.toBeNull();
    button("Cancel")?.click();
    const outcome = await pending;

    expect(cancelCalled).toBe(true);
    expect(outcome).toEqual({ status: "cancelled" });
  });
});

describe("package size warnings", () => {
  it("warns above the total and selected-local-set thresholds without blocking the package", async () => {
    const pending = packageOptionsDialog(
      1,
      0,
      true,
      (options) => (options.includeLocalToolSets ? 120 * 1024 * 1024 : 2 * 1024 * 1024),
      [{ id: "set_big", name: "Large set", count: 2, sizeBytes: 60 * 1024 * 1024 }],
    );
    expect(document.body.textContent).not.toContain("Uncompressed package content exceeds");
    const localCheck = document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[3];
    localCheck.checked = true;
    localCheck.dispatchEvent(new Event("change"));
    expect(document.body.textContent).toContain("Uncompressed package content exceeds 100.0 MB.");
    expect(document.body.textContent).toContain("Local set “Large set” exceeds 50.0 MB.");
    const warning = document.querySelector<HTMLElement>(".package-size-warning");
    expect(warning?.classList.contains("d-notice")).toBe(true);
    expect(warning?.classList.contains("is-warn")).toBe(true);
    expect(warning?.getAttribute("role")).toBe("status");
    button("Create package")?.click();
    await expect(pending).resolves.toMatchObject({
      includeLocalToolSets: true,
      localToolSetIds: ["set_big"],
    });
  });
});
