import assert from "node:assert/strict";
import { resolve } from "node:path";
import { settlePage, setLanguage } from "./ui-harness.mjs";
import { openFlow, workspaceOpen } from "./space-link-flow-verify-helpers.mjs";

async function readLayout(panel) {
  return panel.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const confirm = node.querySelector(".space-link-flow-confirm");
    const cancel = node.querySelector(".space-link-flow-cancel");
    const inside = (box) =>
      box.left >= 7.5 &&
      box.top >= 7.5 &&
      box.right <= innerWidth - 7.5 &&
      box.bottom <= innerHeight - 7.5;
    const hit = (element) => {
      const box = element.getBoundingClientRect();
      const target = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return Boolean(target && (target === element || element.contains(target)));
    };
    return {
      box: {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        right: rect.right,
        bottom: rect.bottom,
      },
      within: inside(rect),
      footerWithin:
        inside(confirm.getBoundingClientRect()) && inside(cancel.getBoundingClientRect()),
      confirmHit: hit(confirm),
      cancelHit: hit(cancel),
      confirmDisabled: confirm.disabled === true,
    };
  });
}

function assertLayout(layout, label) {
  assert.equal(
    layout.within,
    true,
    `${label}: panel ${JSON.stringify(layout.box)} must stay inside the viewport`,
  );
  assert.equal(layout.footerWithin, true, `${label}: footer actions must stay inside the viewport`);
  if (!layout.confirmDisabled) {
    assert.equal(layout.confirmHit, true, `${label}: Confirm must be clickable`);
  }
  assert.equal(layout.cancelHit, true, `${label}: Cancel must be clickable`);
}

async function dragNearBottom(page, panel) {
  const viewport = page.viewportSize();
  const box = await panel.locator(".space-link-flow-header").boundingBox();
  await page.mouse.move(box.x + 70, box.y + 16);
  await page.mouse.down();
  await page.mouse.move(box.x + 70, viewport.height - 2, { steps: 6 });
  await page.mouse.up();
  await settlePage(page);
}

/**
 * Exercises the content-driven panel growth fix on page 3 (a small candidate
 * set): drag to the bottom margin, select several measurements including the
 * warning rows, trigger a panel notice and language change, then resize the
 * viewport. The panel must re-clamp upward without losing its valid position or
 * making the footer unreachable.
 */
export async function verifyPanelGrowthClamp(page, workspace, rail, outDir) {
  await page.evaluate(() => window.__gridscalr.store.setPage(3));
  await settlePage(page);
  const panel = await openFlow(page, rail, "space_verify_kitchen", "link");
  await settlePage(page);
  await dragNearBottom(page, panel);
  const initial = await readLayout(panel);
  assertLayout(initial, "after dragging to the bottom");
  const initialHeight = initial.box.height;

  const candidateIds = await panel
    .locator(".space-link-flow-candidate:not(:disabled)")
    .evaluateAll((nodes) => nodes.map((node) => node.dataset.spaceLinkCandidate));
  assert.ok(
    candidateIds.length >= 2,
    `page 3 should expose the fixed plus warning candidates (${candidateIds.length})`,
  );
  for (const id of candidateIds) {
    await panel.locator(`[data-space-link-candidate="${id}"]`).click();
  }
  await settlePage(page);
  const afterSelect = await readLayout(panel);
  assert.equal(afterSelect.confirmDisabled, false, "Confirm should enable after selecting rows");
  assertLayout(afterSelect, "after selecting rows");
  assert.ok(
    afterSelect.box.height > initialHeight + 20,
    `panel should grow after selection (${initialHeight} -> ${afterSelect.box.height})`,
  );
  assert.ok(
    afterSelect.box.y < initial.box.y,
    `panel should shift upward when growth would overflow (${initial.box.y} -> ${afterSelect.box.y})`,
  );

  await page.locator('.tool-rail [data-tool="pan"]').dispatchEvent("click");
  await settlePage(page);
  assert.match(
    await panel.locator(".space-link-flow-live").innerText(),
    /Drawing tools are unavailable/,
  );
  const afterNotice = await readLayout(panel);
  assertLayout(afterNotice, "after notice growth");

  await setLanguage(page, "sv");
  assert.match(await panel.locator("#space-link-flow-title").innerText(), /^Länka mätningar/);
  const afterLanguage = await readLayout(panel);
  assertLayout(afterLanguage, "after language switch");
  await page.screenshot({ path: resolve(outDir, "verify-panel-growth-clamp.png") });

  await page.setViewportSize({ width: 900, height: 600 });
  await settlePage(page);
  const afterResize = await readLayout(panel);
  assertLayout(afterResize, "after shrinking the viewport");
  await page.setViewportSize({ width: 1280, height: 800 });
  await settlePage(page);
  const afterRestore = await readLayout(panel);
  assertLayout(afterRestore, "after restoring the viewport");
  await setLanguage(page, "en");

  const revision = await page.evaluate(() => window.__gridscalr.store.revision);
  await panel.locator(".space-link-flow-confirm").click({ trial: true });
  await panel.locator(".space-link-flow-cancel").click();
  await workspaceOpen(page, workspace);
  const revisionUnchanged = await page.evaluate(
    (before) => window.__gridscalr.store.revision === before,
    revision,
  );
  assert.equal(revisionUnchanged, true);
  await page.evaluate(() => window.__gridscalr.store.setPage(1));
  await settlePage(page);
  const stages = [initial, afterSelect, afterNotice, afterLanguage, afterResize, afterRestore];
  const clamped = stages.every(
    (layout) =>
      layout.within &&
      layout.footerWithin &&
      layout.cancelHit &&
      (layout.confirmDisabled || layout.confirmHit),
  );
  assert.equal(clamped, true);
  return {
    candidates: candidateIds.length,
    initialHeight,
    selectedHeight: afterSelect.box.height,
    initialTop: initial.box.y,
    shiftedTop: afterSelect.box.y,
    stageHeights: {
      notice: afterNotice.box.height,
      language: afterLanguage.box.height,
      resized: afterResize.box.height,
      restored: afterRestore.box.height,
    },
    clamped,
    resizeClamped: afterResize.within && afterResize.footerWithin,
    footerClickable:
      afterSelect.confirmHit &&
      afterLanguage.confirmHit &&
      afterResize.confirmHit &&
      afterRestore.cancelHit,
    revisionUnchanged,
    screenshot: "verify-panel-growth-clamp.png",
  };
}
