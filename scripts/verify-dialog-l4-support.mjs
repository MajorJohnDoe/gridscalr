import assert from "node:assert/strict";
import { openDialogFromModule, settlePage } from "./ui-harness.mjs";

/** Shared browser checks and direct-surface helpers for verify-dialog-l4.mjs. */

export async function inspectDialog(page, selector, label) {
  await settlePage(page);
  const report = await page.evaluate((rootSelector) => {
    const root = document.querySelector(rootSelector);
    if (!root) return { error: "missing root" };
    const rect = root.getBoundingClientRect();
    const body = root.querySelector(".dlg-body");
    const primary = root.querySelector(".dlg-foot .d-btn.is-primary");
    const primaryStyle = primary ? getComputedStyle(primary) : null;
    const rootStyle = getComputedStyle(root);
    const accent = rootStyle.getPropertyValue("--dialog-accent").trim();
    return {
      classes: root.className,
      role: root.getAttribute("role"),
      ariaModal: root.getAttribute("aria-modal"),
      left: Math.round(rect.left),
      top: Math.round(rect.top),
      right: Math.round(rect.right),
      bottom: Math.round(rect.bottom),
      width: Math.round(rect.width),
      subtitle: root.querySelector(".dlg-sub")?.textContent ?? null,
      bodyOverflow: body ? body.scrollWidth - body.clientWidth : 0,
      legacy: root.querySelectorAll(
        ".modal, .modal-header, .modal-body, .modal-footer, .btn, .input, .select, .field, .field-label, .check-row, .form-stack, .form-error",
      ).length,
      hasHeader: Boolean(root.querySelector(".dlg-head .dlg-titles h2")),
      hasClose: Boolean(root.querySelector(".dlg-close")),
      hasFoot: Boolean(root.querySelector(".dlg-foot")),
      badFooter: root.querySelectorAll(".dlg-foot button:not(.d-btn)").length,
      tabs: root.querySelectorAll('[role="tab"]').length,
      selected: root.querySelectorAll('[role="tab"][aria-selected="true"]').length,
      visiblePanels: root.querySelectorAll('[role="tabpanel"]:not([hidden])').length,
      focusInside: Boolean(document.activeElement && root.contains(document.activeElement)),
      primaryBg: primaryStyle?.backgroundColor ?? null,
      primaryBorder: primaryStyle?.borderColor ?? null,
      primaryText: primaryStyle?.color ?? null,
      rootBg: rootStyle.backgroundColor,
      accent,
    };
  }, selector);
  assert.ok(!report.error, `${label}: ${report.error}`);
  const viewport = page.viewportSize();
  assert.ok(
    report.left >= 0 &&
      report.top >= 0 &&
      report.right <= viewport.width &&
      report.bottom <= viewport.height,
    `${label}: outside viewport (${report.left},${report.top} → ${report.right},${report.bottom})`,
  );
  assert.ok(report.classes.split(/\s+/).includes("dlg"), `${label}: not a V5 .dlg`);
  assert.equal(report.role, "dialog", `${label}: role`);
  assert.equal(report.ariaModal, "false", `${label}: non-modal`);
  assert.equal(report.legacy, 0, `${label}: legacy dialog/control classes remained`);
  assert.equal(report.hasHeader, true, `${label}: compact header missing`);
  assert.equal(report.hasClose, true, `${label}: close button missing`);
  assert.equal(report.hasFoot, true, `${label}: footer missing`);
  assert.equal(report.badFooter, 0, `${label}: footer button is not a V5 d-btn`);
  assert.ok(report.bodyOverflow <= 1, `${label}: body overflows ${report.bodyOverflow}px`);
  assert.equal(report.focusInside, true, `${label}: focus should move into the dialog`);
  if (report.primaryBg) {
    assert.notEqual(report.primaryBg, "rgba(0, 0, 0, 0)", `${label}: primary background missing`);
    assert.notEqual(
      report.primaryBg,
      report.primaryBorder,
      `${label}: primary should be accent-tinted with an accent border`,
    );
    assert.notEqual(
      report.primaryBg,
      report.accent,
      `${label}: primary must not be a solid accent fill`,
    );
    assert.notEqual(report.primaryText, report.accent, `${label}: primary text must stay readable`);
  }
  if (report.tabs) {
    assert.equal(report.selected, 1, `${label}: one active tab`);
    assert.equal(report.visiblePanels, 1, `${label}: one visible tabpanel`);
  }
  return report;
}

export async function dismiss(page, selector, label) {
  await page.keyboard.press("Escape");
  await page.locator(selector).waitFor({ state: "detached" });
  const result = await page.evaluate(() => window.__verifyL4Pending ?? null);
  await page.evaluate(() => {
    window.__verifyL4Pending = null;
  });
  return { label, result };
}

export async function directDialog(page, selector, label, modulePath, exportName, args) {
  await openDialogFromModule(page, selector, modulePath, exportName, args);
  return inspectDialog(page, selector, label);
}

export async function openDirect(page, body) {
  await page.evaluate(body);
  await page.waitForFunction(() => Boolean(document.querySelector(".dialog-layer.is-top .dlg")));
}

export async function cycleTabs(root, count, label) {
  const tabs = root.locator(
    '.dlg-tab[role="tab"], .help-tab[role="tab"], .recovery-tab[role="tab"]',
  );
  assert.equal(await tabs.count(), count, `${label}: tab count`);
  for (let index = 0; index < count; index += 1) {
    await tabs.nth(index).click();
    await settlePage(root.page());
    assert.equal(
      await root.locator('[role="tabpanel"]:not([hidden])').count(),
      1,
      `${label}: one visible panel after tab ${index + 1}`,
    );
  }
}
