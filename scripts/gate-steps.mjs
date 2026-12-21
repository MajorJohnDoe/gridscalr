/**
 * Single source for the pre-push, full and CI gate steps.
 *
 * Local/CI channel membership lives here so `check:local`, `check:full`, the CI
 * workflow runner and the parity test cannot drift apart. The runner
 * (`gate-runner.mjs`) executes these definitions; `check-local.mjs` and
 * `run-gate.mjs` are thin CLI entry points. A step added only to one channel
 * fails `parityProblems()` until the matching channel is updated.
 *
 * The CI frontend jobs are also defined here: one guards job, an isolated
 * accessibility browser shard, two grouped browser shards and a separate
 * performance job. The workflow YAML test compares the workflow against these
 * definitions, so a shard cannot list a different set of suites than CI runs.
 */

function step(id, name, tool, args, extra = {}) {
  return { id, name, tool, args, ...extra };
}

/**
 * Browser shards run in separate Chromium-only jobs. `a11y` is deliberately
 * isolated in its own job; the remaining Playwright suites are split across two
 * shards to balance wall time. `stepIds` is the single source for both the
 * shard channels and the `ciJob` field on each step definition below.
 */
const BROWSER_SHARD_DEFS = [
  {
    id: "a11y",
    job: "browser-a11y",
    channel: "ci-browser-a11y",
    name: "Browser accessibility",
    stepIds: ["test-a11y"],
  },
  {
    id: "shard-1",
    job: "browser-shard-1",
    channel: "ci-browser-shard-1",
    name: "Browser shard 1",
    stepIds: ["test-ui", "test-import", "test-canvas", "test-touch", "test-touch-targets"],
  },
  {
    id: "shard-2",
    job: "browser-shard-2",
    channel: "ci-browser-shard-2",
    name: "Browser shard 2",
    stepIds: ["test-tabs", "test-count", "test-csp", "test-ui-scale", "test-visual"],
  },
];

export const CI_BROWSER_SHARDS = Object.freeze(
  BROWSER_SHARD_DEFS.map((shard) =>
    Object.freeze({ ...shard, stepIds: Object.freeze([...shard.stepIds]) }),
  ),
);
export const CI_BROWSER_SHARD_JOB_IDS = Object.freeze(CI_BROWSER_SHARDS.map((shard) => shard.job));
export const CI_BROWSER_STEP_IDS = Object.freeze(
  CI_BROWSER_SHARDS.flatMap((shard) => shard.stepIds),
);
const BROWSER_JOB_BY_STEP = new Map(
  CI_BROWSER_SHARDS.flatMap((shard) => shard.stepIds.map((id) => [id, shard.job])),
);

export const CI_FRONTEND_GUARDS_JOB_ID = "frontend-guards";
export const CI_PERFORMANCE_JOB_ID = "performance";
export const CI_FRONTEND_JOB_IDS = Object.freeze([
  CI_FRONTEND_GUARDS_JOB_ID,
  ...CI_BROWSER_SHARD_JOB_IDS,
  CI_PERFORMANCE_JOB_ID,
]);

const STEP_LIST = [
  // Local fast lane (also the CI guards fast lane).
  step("versions", "App versions", "npm", ["run", "check:versions"]),
  step("file-budgets", "File budgets", "npm", ["run", "check:file-budgets"]),
  step("write-sites", "Write sites", "npm", ["run", "check:write-sites"]),
  step("modules", "Module boundaries", "npm", ["run", "check:modules"]),
  step("cycles", "Import cycles", "npm", ["run", "check:cycles"]),
  step("security", "Security policy", "npm", ["run", "check:security"]),
  step("actions", "Action pins", "npm", ["run", "check:actions"]),
  step("agents", "Agent rules", "npm", ["run", "check:agents"]),
  step("docs", "Documentation", "npm", ["run", "check:docs"]),
  step("site-build", "Site build", "npm", ["run", "site:build"]),
  step("site-check", "Site check", "npm", ["run", "site:check"], { dependsOn: ["site-build"] }),
  step("format-check", "Formatting", "npm", ["run", "format:check"]),
  step("lint", "Lint", "npm", ["run", "lint"]),
  step("i18n", "Translations", "npm", ["run", "check:i18n"]),
  step("themes", "Themes", "npm", ["run", "check:themes"]),
  step("unit-tests", "Unit tests", "npm", ["test", "--", "--run"]),
  step("robustness", "Robustness suite", "npm", ["run", "test:robustness"]),
  // `npm run build` runs `tsc --noEmit && vite build`, so the build is the one
  // type check per lane; there is no separate `tsc --noEmit` step.
  step("production-build", "Production build", "npm", ["run", "build"]),

  // Full-only steps run after the fast steps. They are exclusive so browser
  // suites (shared Vite port) and cargo commands never overlap.
  step("dependencies", "Dependency audit", "npm", ["run", "check:dependencies"], {
    exclusive: true,
    ciJob: "dependencies",
  }),
  step("coverage", "Coverage", "npm", ["run", "test:coverage"], {
    exclusive: true,
    ciJob: CI_FRONTEND_GUARDS_JOB_ID,
  }),
  step("test-ui", "Browser smoke", "npm", ["run", "test:ui"], {
    exclusive: true,
    ciJob: BROWSER_JOB_BY_STEP.get("test-ui"),
  }),
  step("test-tabs", "Open-pages tabs", "npm", ["run", "test:tabs"], {
    exclusive: true,
    ciJob: BROWSER_JOB_BY_STEP.get("test-tabs"),
  }),
  step("test-import", "Project import", "npm", ["run", "test:import"], {
    exclusive: true,
    ciJob: BROWSER_JOB_BY_STEP.get("test-import"),
  }),
  step("test-canvas", "Canvas regression", "npm", ["run", "test:canvas"], {
    exclusive: true,
    ciJob: BROWSER_JOB_BY_STEP.get("test-canvas"),
  }),
  step("test-count", "Count workflow", "npm", ["run", "test:count"], {
    exclusive: true,
    ciJob: BROWSER_JOB_BY_STEP.get("test-count"),
  }),
  step("test-touch", "Touch regression", "npm", ["run", "test:touch"], {
    exclusive: true,
    ciJob: BROWSER_JOB_BY_STEP.get("test-touch"),
  }),
  step("test-csp", "CSP regression", "npm", ["run", "test:csp"], {
    exclusive: true,
    ciJob: BROWSER_JOB_BY_STEP.get("test-csp"),
  }),
  step("test-a11y", "Accessibility", "npm", ["run", "test:a11y"], {
    exclusive: true,
    ciJob: BROWSER_JOB_BY_STEP.get("test-a11y"),
  }),
  step("test-touch-targets", "Touch targets", "npm", ["run", "test:touch-targets"], {
    exclusive: true,
    ciJob: BROWSER_JOB_BY_STEP.get("test-touch-targets"),
  }),
  step("test-ui-scale", "UI scale", "npm", ["run", "test:ui-scale"], {
    exclusive: true,
    ciJob: BROWSER_JOB_BY_STEP.get("test-ui-scale"),
  }),
  step("test-visual", "Visual regression", "npm", ["run", "test:visual"], {
    exclusive: true,
    ciJob: BROWSER_JOB_BY_STEP.get("test-visual"),
  }),
  step("test-docs-capture", "Docs capture dry run", "npm", ["run", "test:docs-capture"], {
    exclusive: true,
  }),
  step("performance", "Performance budget", "npm", ["run", "check:performance"], {
    exclusive: true,
    ciJob: CI_PERFORMANCE_JOB_ID,
  }),
  step("rust-format", "Rust format", "cargo", ["fmt", "--check"], {
    cwd: "src-tauri",
    exclusive: true,
    ciJob: "rust",
  }),
  step("rust-check", "Rust check", "cargo", ["check"], {
    cwd: "src-tauri",
    exclusive: true,
    ciJob: "rust",
  }),
  step("rust-tests", "Rust tests", "cargo", ["test", "--lib"], {
    cwd: "src-tauri",
    exclusive: true,
    ciJob: "rust",
  }),
];

/** Immutable step definitions keyed by stable id. */
export const GATE_STEPS = Object.freeze(
  STEP_LIST.map((definition) =>
    Object.freeze({ ...definition, args: Object.freeze([...definition.args]) }),
  ),
);
const STEPS_BY_ID = new Map(GATE_STEPS.map((definition) => [definition.id, definition]));

/** Channel membership. CI channels are compared with local by `parityProblems`. */
export const LOCAL_STEP_IDS = Object.freeze([
  "versions",
  "file-budgets",
  "write-sites",
  "modules",
  "cycles",
  "security",
  "actions",
  "agents",
  "docs",
  "site-build",
  "site-check",
  "format-check",
  "lint",
  "i18n",
  "themes",
  "unit-tests",
  "robustness",
  "production-build",
]);

/** CI fast lane runs the same fast lane in the guards job; no duplicate list. */
export const CI_FAST_STEP_IDS = LOCAL_STEP_IDS;

export const FULL_EXTRA_STEP_IDS = Object.freeze([
  "dependencies",
  "coverage",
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
  "performance",
  "rust-format",
  "rust-check",
  "rust-tests",
]);

const ciJobOf = (id) => (STEPS_BY_ID.has(id) ? STEPS_BY_ID.get(id).ciJob : undefined);

export const CI_GUARDS_FULL_EXTRA_STEP_IDS = Object.freeze(
  FULL_EXTRA_STEP_IDS.filter((id) => ciJobOf(id) === CI_FRONTEND_GUARDS_JOB_ID),
);

/** CI guards full lane: fast lane with unit tests replaced by one coverage run. */
export const CI_GUARDS_FULL_STEP_IDS = Object.freeze([
  ...CI_FAST_STEP_IDS.filter((id) => id !== "unit-tests"),
  ...CI_GUARDS_FULL_EXTRA_STEP_IDS,
]);

export const CI_PERFORMANCE_STEP_IDS = Object.freeze(
  FULL_EXTRA_STEP_IDS.filter((id) => ciJobOf(id) === CI_PERFORMANCE_JOB_ID),
);

/** All frontend extras across the guards, browser and performance jobs. */
export const CI_FULL_FRONTEND_EXTRA_STEP_IDS = Object.freeze(
  FULL_EXTRA_STEP_IDS.filter((id) => {
    const job = ciJobOf(id);
    return (
      job === CI_FRONTEND_GUARDS_JOB_ID ||
      job === CI_PERFORMANCE_JOB_ID ||
      CI_BROWSER_SHARD_JOB_IDS.includes(job)
    );
  }),
);

export const CI_DEPENDENCY_STEP_IDS = Object.freeze(
  FULL_EXTRA_STEP_IDS.filter((id) => ciJobOf(id) === "dependencies"),
);
export const CI_RUST_STEP_IDS = Object.freeze(
  FULL_EXTRA_STEP_IDS.filter((id) => ciJobOf(id) === "rust"),
);

const CHANNEL_META = Object.freeze({
  local: { label: "local gate (fast lane)" },
  full: { label: "full gate" },
  "ci-fast": { label: "CI fast lane" },
  "ci-full-guards": { label: "CI full guards lane" },
  ...Object.fromEntries(
    CI_BROWSER_SHARDS.map((shard) => [shard.channel, { label: `CI ${shard.name} shard` }]),
  ),
  "ci-performance": { label: "CI performance budget gate" },
  "ci-dependencies": { label: "CI dependency gate" },
  "ci-rust": { label: "CI Rust gate" },
});

/** Full channel: local fast lane with unit tests replaced by one coverage run. */
export function fullChannelStepIds() {
  return [...LOCAL_STEP_IDS.filter((id) => id !== "unit-tests"), ...FULL_EXTRA_STEP_IDS];
}

/** Looks up one step definition; throws on an unknown id. */
export function getStep(id) {
  const definition = STEPS_BY_ID.get(id);
  if (!definition) throw new Error(`Unknown gate step: ${id}`);
  return definition;
}

const BROWSER_SHARD_BY_CHANNEL = new Map(CI_BROWSER_SHARDS.map((shard) => [shard.channel, shard]));

/** Returns a channel descriptor with its ordered step ids. */
export function getChannel(name) {
  const meta = CHANNEL_META[name];
  if (!meta) throw new Error(`Unknown gate channel: ${name}`);
  let stepIds;
  if (name === "local") stepIds = LOCAL_STEP_IDS;
  else if (name === "full") stepIds = fullChannelStepIds();
  else if (name === "ci-fast") stepIds = CI_FAST_STEP_IDS;
  else if (name === "ci-full-guards") stepIds = CI_GUARDS_FULL_STEP_IDS;
  else if (name === "ci-performance") stepIds = CI_PERFORMANCE_STEP_IDS;
  else if (BROWSER_SHARD_BY_CHANNEL.has(name)) stepIds = BROWSER_SHARD_BY_CHANNEL.get(name).stepIds;
  else if (name === "ci-dependencies") stepIds = CI_DEPENDENCY_STEP_IDS;
  else stepIds = CI_RUST_STEP_IDS;
  return { name, label: meta.label, stepIds: [...stepIds] };
}

/** Human-readable command line for logs and summaries. */
export function formatStepCommand(definition) {
  return `${definition.tool} ${definition.args.join(" ")}`;
}
