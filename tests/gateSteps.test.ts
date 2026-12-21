import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  CI_BROWSER_SHARDS,
  CI_BROWSER_STEP_IDS,
  CI_FAST_STEP_IDS,
  CI_GUARDS_FULL_STEP_IDS,
  CI_PERFORMANCE_STEP_IDS,
  CI_RUST_STEP_IDS,
  FULL_EXTRA_STEP_IDS,
  GATE_STEPS,
  LOCAL_STEP_IDS,
  formatStepCommand,
  getChannel,
  getStep,
} from "../scripts/gate-steps.mjs";
import { parityProblems, sharedStepInvocationProblems } from "../scripts/gate-parity.mjs";
import {
  executeSteps,
  formatSummary,
  resolveConcurrency,
  resolveStepExecution,
} from "../scripts/gate-runner.mjs";
import type { GateStep } from "../scripts/gate-steps.mjs";

function fakeStep(id: string, extra: Partial<GateStep> = {}): GateStep {
  return { id, name: id, tool: "npm", args: [], ...extra };
}

describe("gate step catalogue", () => {
  it("has no parity problems between local, full and CI channels", () => {
    expect(parityProblems()).toEqual([]);
  });

  it("fails parity when a step is missing from any channel or shard side", () => {
    expect(
      parityProblems({ local: LOCAL_STEP_IDS.filter((id) => id !== "docs") }).join("\n"),
    ).toContain("docs");
    expect(parityProblems({ ciFast: CI_FAST_STEP_IDS.filter((id) => id !== "themes") })).toContain(
      "local vs ci-fast: missing step themes",
    );
    expect(
      parityProblems({
        ciGuardsFull: CI_GUARDS_FULL_STEP_IDS.filter((id) => id !== "coverage"),
      }),
    ).toContain("full guards vs CI: missing step coverage");
    expect(
      parityProblems({
        browserShards: CI_BROWSER_SHARDS.map((shard) =>
          shard.id === "shard-1"
            ? { ...shard, stepIds: shard.stepIds.filter((id) => id !== "test-ui") }
            : shard,
        ),
      }),
    ).toContain("full browser steps vs CI: missing step test-ui");
    expect(
      parityProblems({
        ciPerformance: CI_PERFORMANCE_STEP_IDS.filter((id) => id !== "performance"),
      }),
    ).toContain("full performance steps vs CI: missing step performance");
    expect(parityProblems({ ciRust: CI_RUST_STEP_IDS.slice(0, 2) })).toContain(
      "full Rust steps vs CI: missing step rust-tests",
    );
    expect(parityProblems({ local: [...LOCAL_STEP_IDS, "not-a-step"] })).toContain(
      "local: unknown step not-a-step",
    );
  });

  it("isolates a11y and groups the remaining browser suites into two shards", () => {
    const a11y = CI_BROWSER_SHARDS.find((shard) => shard.id === "a11y");
    expect(a11y?.stepIds).toEqual(["test-a11y"]);
    const grouped = CI_BROWSER_SHARDS.filter((shard) => shard.id !== "a11y");
    expect(grouped).toHaveLength(2);
    expect(new Set(CI_BROWSER_STEP_IDS).size).toBe(CI_BROWSER_STEP_IDS.length);
    for (const id of [
      "test-ui",
      "test-tabs",
      "test-import",
      "test-canvas",
      "test-count",
      "test-touch",
      "test-csp",
      "test-a11y",
      "test-touch-targets",
      "test-ui-scale",
      "test-visual",
    ]) {
      expect(CI_BROWSER_STEP_IDS).toContain(id);
    }
    const browserExtras = FULL_EXTRA_STEP_IDS.filter((id) =>
      String(getStep(id).ciJob ?? "").startsWith("browser-"),
    );
    expect([...CI_BROWSER_STEP_IDS].sort()).toEqual([...browserExtras].sort());
    for (const shard of CI_BROWSER_SHARDS) {
      expect(getChannel(shard.channel).stepIds).toEqual([...shard.stepIds]);
      for (const id of shard.stepIds) expect(getStep(id).ciJob, id).toBe(shard.job);
    }
    expect(getChannel("ci-browser-a11y").stepIds).toEqual(["test-a11y"]);
    const shardStepUnion = CI_BROWSER_SHARDS.flatMap((shard) => [...shard.stepIds]);
    expect([...new Set(shardStepUnion)].sort()).toEqual([...new Set(CI_BROWSER_STEP_IDS)].sort());
  });

  it("replaces unit tests with one coverage run in full and CI full lanes", () => {
    const local = getChannel("local").stepIds;
    const ciFast = getChannel("ci-fast").stepIds;
    const full = getChannel("full").stepIds;
    const guardsFull = getChannel("ci-full-guards").stepIds;
    expect(local).toEqual([...LOCAL_STEP_IDS]);
    expect(ciFast).toEqual([...CI_FAST_STEP_IDS]);
    expect(ciFast).toEqual([...LOCAL_STEP_IDS]);
    expect(local.filter((id) => id === "unit-tests")).toHaveLength(1);
    expect(full.filter((id) => id === "coverage")).toHaveLength(1);
    expect(full).not.toContain("unit-tests");
    expect(guardsFull.filter((id) => id === "coverage")).toHaveLength(1);
    expect(guardsFull).not.toContain("unit-tests");
    for (const id of FULL_EXTRA_STEP_IDS) {
      if (getStep(id).ciJob === "frontend-guards") expect(guardsFull).toContain(id);
    }
    expect(getChannel("ci-performance").stepIds).toEqual(["performance"]);
    expect(getChannel("ci-performance").stepIds).toEqual([...CI_PERFORMANCE_STEP_IDS]);
  });

  it("runs exactly one tsc --noEmit per lane through npm run build", () => {
    const packageJson = JSON.parse(readFileSync(resolve("package.json"), "utf8"));
    expect(packageJson.scripts.build).toBe("tsc --noEmit && vite build");
    expect(packageJson.scripts.build.match(/tsc --noEmit/g)).toHaveLength(1);
    for (const channel of ["local", "full", "ci-fast", "ci-full-guards"]) {
      const ids = getChannel(channel).stepIds;
      expect(ids.filter((id) => formatStepCommand(getStep(id)).includes("tsc"))).toEqual([]);
      expect(ids.filter((id) => id === "production-build")).toHaveLength(1);
    }
    expect(packageJson.scripts["typecheck"]).toBeUndefined();
  });

  it("runs check:agents in local, full and CI fast lanes", () => {
    expect(getStep("agents")).toMatchObject({ tool: "npm", args: ["run", "check:agents"] });
    for (const channel of ["local", "full", "ci-fast", "ci-full-guards"]) {
      expect(getChannel(channel).stepIds, channel).toContain("agents");
    }
  });

  it("keeps dependent steps ordered and full-only steps exclusive", () => {
    expect(getStep("site-check").dependsOn).toEqual(["site-build"]);
    expect(getStep("site-build").dependsOn).toBeUndefined();
    for (const id of FULL_EXTRA_STEP_IDS) {
      expect(getStep(id).exclusive, id).toBe(true);
    }
    expect(getStep("rust-format").cwd).toBe("src-tauri");
  });

  it("is consumed by CI with channel and step invocations and no manual gate list", () => {
    const workflow = readFileSync(resolve(".github/workflows/ci.yml"), "utf8");
    expect(workflow).toContain("node scripts/run-gate.mjs --channel ci-fast");
    expect(workflow).toContain("node scripts/run-gate.mjs --channel ci-full-guards");
    expect(workflow).toContain("node scripts/run-gate.mjs --channel ci-performance");
    for (const shard of CI_BROWSER_SHARDS) {
      expect(workflow).toContain(`node scripts/run-gate.mjs --channel ${shard.channel}`);
    }
    expect(workflow).not.toContain("ci-full-frontend");
    expect(workflow).toContain(
      "node scripts/run-gate.mjs --step dependencies -- --report-dir dependency-reports",
    );
    for (const id of CI_RUST_STEP_IDS) {
      expect(workflow).toContain(`node scripts/run-gate.mjs --step ${id}`);
    }
    expect(workflow).not.toContain("npm run check:versions");
    expect(workflow).not.toContain("npm test -- --run");
    expect(workflow).not.toContain("npm run test:coverage");
    expect(readFileSync(resolve(".github/CODEOWNERS"), "utf8")).toContain(
      "/scripts/ @MajorJohnDoe",
    );
  });

  it("fails when a workflow dependency gate bypasses the shared catalogue", () => {
    const extraArgs = ["--report-dir", "dependency-reports"];
    const shared =
      "node scripts/run-gate.mjs --step dependencies -- --report-dir dependency-reports";
    expect(
      sharedStepInvocationProblems({
        file: "release.yml",
        stepId: "dependencies",
        runs: [shared],
        extraArgs,
      }),
    ).toEqual([]);

    const direct = sharedStepInvocationProblems({
      file: "release.yml",
      stepId: "dependencies",
      runs: ["npm run check:dependencies -- --report-dir dependency-reports"],
      extraArgs,
    }).join("\n");
    expect(direct).toContain("missing shared invocation");
    expect(direct).toContain("bypasses the shared gate catalogue");

    expect(
      sharedStepInvocationProblems({
        file: "release.yml",
        stepId: "dependencies",
        runs: ["node scripts/run-gate.mjs --step dependencies"],
        extraArgs,
      }).join("\n"),
    ).toContain("-- --report-dir dependency-reports");
    expect(
      sharedStepInvocationProblems({
        file: "release.yml",
        stepId: "dependencies",
        runs: [shared, shared],
        extraArgs,
      }).join("\n"),
    ).toContain("duplicate shared invocation for step dependencies");
    for (const extra of [
      "node scripts/run-gate.mjs --step dependencies -- --report-dir other-reports",
      "node scripts/run-gate.mjs --step dependencies",
    ]) {
      const drift = sharedStepInvocationProblems({
        file: "release.yml",
        stepId: "dependencies",
        runs: [shared, extra],
        extraArgs,
      }).join("\n");
      expect(drift).toContain("unexpected run-gate invocation for step dependencies");
      expect(drift).toContain(extra);
    }
    expect(
      sharedStepInvocationProblems({
        file: "release.yml",
        stepId: "not-a-step",
        runs: [],
      }).join("\n"),
    ).toContain("unknown gate step not-a-step");
  });

  it("dry-run prints the same ordered steps as the channel", () => {
    const result = spawnSync(
      process.execPath,
      [resolve("scripts/run-gate.mjs"), "--channel", "ci-fast"],
      { encoding: "utf8", env: { ...process.env, GRIDSCALR_GATE_DRY_RUN: "1" } },
    );
    expect(result.status).toBe(0);
    expect(
      result.stdout
        .trim()
        .split("\n")
        .map((line) => line.split("\t")[0]),
    ).toEqual([...LOCAL_STEP_IDS]);
  });

  it("appends CI extra arguments after the npm script separator", () => {
    const resolved = resolveStepExecution(getStep("dependencies"), [
      "--report-dir",
      "dependency-reports",
    ]);
    expect(resolved.args).toEqual([
      "run",
      "check:dependencies",
      "--",
      "--report-dir",
      "dependency-reports",
    ]);
    expect(resolveStepExecution(getStep("rust-format"), ["--x"]).args).toEqual([
      "fmt",
      "--check",
      "--x",
    ]);
  });
});

describe("gate runner scheduling", () => {
  it("caps concurrency and runs independent steps", async () => {
    const steps = ["a", "b", "c", "d"].map((id) => fakeStep(id));
    let active = 0;
    let peak = 0;
    const results = await executeSteps(steps, {
      concurrency: 2,
      execute: async () => {
        active += 1;
        peak = Math.max(peak, active);
        await new Promise((resolveDelay) => setTimeout(resolveDelay, 8));
        active -= 1;
        return { code: 0, output: "" };
      },
    });
    expect(peak).toBe(2);
    expect(results.map((result) => result.status)).toEqual([
      "passed",
      "passed",
      "passed",
      "passed",
    ]);
  });

  it("waits for a dependency before starting the dependent step", async () => {
    const order: string[] = [];
    const steps = [fakeStep("a"), fakeStep("b", { dependsOn: ["a"] }), fakeStep("c")];
    const results = await executeSteps(steps, {
      concurrency: 3,
      execute: async (step) => {
        order.push(step.id);
        await new Promise((resolveDelay) => setTimeout(resolveDelay, step.id === "a" ? 12 : 2));
        return { code: 0, output: "" };
      },
    });
    expect(order.indexOf("a")).toBeLessThan(order.indexOf("b"));
    expect(results.every((result) => result.status === "passed")).toBe(true);
  });

  it("skips pending steps on fail-fast and still returns failure", async () => {
    const executed: string[] = [];
    const results = await executeSteps([fakeStep("bad"), fakeStep("second"), fakeStep("third")], {
      concurrency: 1,
      failFast: true,
      execute: async (step) => {
        executed.push(step.id);
        return { code: step.id === "bad" ? 2 : 0, output: "" };
      },
    });
    expect(executed).toEqual(["bad"]);
    expect(results.map((result) => result.status)).toEqual(["failed", "skipped", "skipped"]);
    expect(results[1].skippedReason).toBe("fail-fast after an earlier failure");
  });

  it("runs every step with fail-fast disabled but records the failure", async () => {
    const executed: string[] = [];
    const results = await executeSteps([fakeStep("bad"), fakeStep("second")], {
      concurrency: 1,
      failFast: false,
      execute: async (step) => {
        executed.push(step.id);
        return { code: step.id === "bad" ? 1 : 0, output: "" };
      },
    });
    expect(executed).toEqual(["bad", "second"]);
    expect(results.map((result) => result.status)).toEqual(["failed", "passed"]);
  });

  it("never overlaps an exclusive step with another step", async () => {
    let active = 0;
    let exclusivePeak = 0;
    const order: string[] = [];
    const results = await executeSteps(
      [fakeStep("p1"), fakeStep("p2"), fakeStep("exclusive", { exclusive: true })],
      {
        concurrency: 2,
        execute: async (step) => {
          active += 1;
          order.push(`start:${step.id}`);
          if (step.exclusive) exclusivePeak = Math.max(exclusivePeak, active);
          await new Promise((resolveDelay) => setTimeout(resolveDelay, 10));
          active -= 1;
          order.push(`end:${step.id}`);
          return { code: 0, output: "" };
        },
      },
    );
    expect(exclusivePeak).toBe(1);
    expect(order.indexOf("start:exclusive")).toBeGreaterThan(order.indexOf("end:p1"));
    expect(order.indexOf("start:exclusive")).toBeGreaterThan(order.indexOf("end:p2"));
    expect(results.every((result) => result.status === "passed")).toBe(true);
  });

  it("validates concurrency, duplicate ids and missing dependencies", async () => {
    expect(resolveConcurrency(undefined)).toBe(4);
    expect(resolveConcurrency("2")).toBe(2);
    expect(() => resolveConcurrency("0")).toThrow(/positive integer/);
    const execute = async () => ({ code: 0, output: "" });
    await expect(executeSteps([fakeStep("a"), fakeStep("a")], { execute })).rejects.toThrow(
      /Duplicate/,
    );
    await expect(
      executeSteps([fakeStep("a", { dependsOn: ["missing"] })], { execute }),
    ).rejects.toThrow(/missing step/);
  });

  it("formats a deterministic summary with skips and failures", () => {
    const summary = formatSummary(
      [
        { id: "a", name: "A", status: "passed", code: 0, durationMs: 1200, output: "" },
        { id: "b", name: "B", status: "failed", code: 1, durationMs: 2500, output: "" },
        {
          id: "c",
          name: "C",
          status: "skipped",
          code: null,
          durationMs: 0,
          output: "",
          skippedReason: "fail-fast",
        },
      ],
      { label: "local gate", concurrency: 2, totalMs: 4000 },
    );
    expect(summary).toContain("local gate: 1/3 passed, 1 failed, 1 skipped in 4.0s");
    expect(summary).toContain("PASS  A");
    expect(summary).toContain("FAIL  B");
    expect(summary).toMatch(/SKIP\s+C\s+\(fail-fast\)/);
  });

  it("keeps GATE_STEPS ids unique", () => {
    const ids = GATE_STEPS.map((step) => step.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
