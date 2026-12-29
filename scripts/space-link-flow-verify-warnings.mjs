import assert from "node:assert/strict";

const EXPECTED = {
  hiddenReason: "Hidden measurements cannot be selected.",
  lockedReason: "Locked measurements cannot be selected.",
  alreadyReason: "The measurement is already linked to this space.",
  excludedFlag: "Excluded from takeoff",
  noScaleFlag: "No scale",
  hiddenFlag: "Hidden",
  lockedFlag: "Locked",
  missingArea: "No area",
};

async function rowState(panel, id) {
  return panel.locator(`[data-space-link-candidate="${id}"]`).evaluate((node) => {
    const text = (selector) =>
      [...node.querySelectorAll(selector)].map((entry) => entry.textContent?.trim() ?? "");
    return {
      label: text(".space-link-flow-row-title")[0] ?? "",
      flags: text(".space-link-flow-flag"),
      reasons: text(".space-link-flow-row-reason"),
      area: text(".space-link-flow-area-pill")[0] ?? "",
      disabled: node.disabled === true,
    };
  });
}

/**
 * Asserts the rendered candidate state (flags, area pill, reason copy and
 * disabled state) rather than loose whole-row text, so fixture labels cannot
 * satisfy warning checks by accident.
 */
export async function verifyCandidateWarnings(panel) {
  const hidden = await rowState(panel, "item_verify_hidden");
  const locked = await rowState(panel, "item_verify_locked");
  const already = await rowState(panel, "item_verify_already");
  const excluded = await rowState(panel, "item_verify_excluded");
  const noScale = await rowState(panel, "item_verify_noscale");
  const rows = { hidden, locked, already, excluded, noScale };

  for (const [name, row] of Object.entries(rows)) {
    assert.doesNotMatch(
      row.label,
      /hidden|locked|already|excluded|scale/i,
      `${name}: fixture label must not mention a reason or flag (${row.label})`,
    );
  }
  assert.equal(hidden.disabled, true);
  assert.equal(hidden.reasons[0], EXPECTED.hiddenReason);
  assert.ok(hidden.flags.includes(EXPECTED.hiddenFlag));
  assert.equal(locked.disabled, true);
  assert.equal(locked.reasons[0], EXPECTED.lockedReason);
  assert.ok(locked.flags.includes(EXPECTED.lockedFlag));
  assert.equal(already.disabled, true);
  assert.equal(already.reasons[0], EXPECTED.alreadyReason);
  assert.ok(already.area.endsWith("m²"), `already: expected an area, got ${already.area}`);
  assert.equal(excluded.disabled, false);
  assert.deepEqual(excluded.reasons, []);
  assert.ok(excluded.flags.includes(EXPECTED.excludedFlag));
  assert.ok(excluded.area.endsWith("m²"), `excluded: expected an area, got ${excluded.area}`);
  assert.equal(noScale.disabled, false);
  assert.deepEqual(noScale.reasons, []);
  assert.ok(noScale.flags.includes(EXPECTED.noScaleFlag));
  assert.equal(noScale.area, EXPECTED.missingArea, "no-scale candidate must show no area");
  return rows;
}

export async function verifySelectedWarningRows(panel) {
  const rows = await panel.locator(".space-link-flow-selected-row").evaluateAll((nodes) =>
    nodes.map((node) => {
      const text = (selector) =>
        [...node.querySelectorAll(selector)].map((entry) => entry.textContent?.trim() ?? "");
      return {
        title: text(".space-link-flow-row-title")[0] ?? "",
        flags: text(".space-link-flow-flag"),
        meta: text(".space-link-flow-row-meta")[0] ?? "",
      };
    }),
  );
  const excluded = rows.find((row) => row.title === "Probe alpha");
  const noScale = rows.find((row) => row.title === "Probe beta");
  assert.ok(excluded, "selected warning rows should include Probe alpha");
  assert.ok(excluded.flags.includes(EXPECTED.excludedFlag));
  assert.ok(excluded.meta.endsWith("m²"), `excluded selected meta: ${excluded.meta}`);
  assert.ok(noScale, "selected warning rows should include Probe beta");
  assert.ok(noScale.flags.includes(EXPECTED.noScaleFlag));
  assert.ok(noScale.meta.includes(EXPECTED.missingArea));
  return {
    excluded: { flags: excluded.flags, meta: excluded.meta },
    noScale: { flags: noScale.flags, meta: noScale.meta },
  };
}

export async function verifyLinkWarningToasts(page) {
  const messages = await page
    .locator(".toast")
    .evaluateAll((nodes) =>
      nodes.map((node) => node.querySelector("span")?.textContent?.trim() ?? "").filter(Boolean),
    );
  const excluded = messages.find((message) =>
    message.includes("1 linked measurement is excluded from takeoff"),
  );
  const noScale = messages.find((message) =>
    message.includes("1 linked measurement has no page scale"),
  );
  assert.ok(excluded, `expected the excluded warning toast, got ${JSON.stringify(messages)}`);
  assert.ok(noScale, `expected the no-scale warning toast, got ${JSON.stringify(messages)}`);
  return { excluded, noScale, count: messages.length };
}
