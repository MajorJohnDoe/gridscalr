/**
 * Single source for the pre-push, full and CI gate steps.
 *
 * Local/CI channel membership lives here so `check:local`, `check:full`, the CI
 * workflow runner and the parity test cannot drift apart. The runner
 * (`gate-runner.mjs`) executes these definitions; `check-local.mjs` and
 * `run-gate.mjs` are thin CLI entry points. A step added only to one channel
 * fails `parityProblems()` until the matching channel is updated.
 */

function step(id, name, tool, args, extra = {}) {
  return { id, name, tool, args, ...extra };
}

const STEP_LIST = [
  // Local fast lane (also the CI fast lane).
  step("versions", "App versions", "npm", ["run", "check:versions"]),
  step("file-budgets", "File budgets", "npm", ["run", "check:file-budgets"]),
  step("write-sites", "Write sites", "npm", ["run", "check:write-sites"]),
  step("modules", "Module boundaries", "npm", ["run", "check:modules"]),
  step("cycles", "Import cycles", "npm", ["run", "check:cycles"]),
  step("security", "Security policy", "npm", ["run", "check:security"]),
  step("actions", "Action pins", "npm", ["run", "check:actions"]),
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
    ciJob: "frontend",
  }),
  step("test-ui", "Browser smoke", "npm", ["run", "test:ui"], {
    exclusive: true,
    ciJob: "frontend",
  }),
  step("test-tabs", "Open-pages tabs", "npm", ["run", "test:tabs"], {
    exclusive: true,
    ciJob: "frontend",
  }),
  step("test-import", "Project import", "npm", ["run", "test:import"], {
    exclusive: true,
    ciJob: "frontend",
  }),
  step("test-canvas", "Canvas regression", "npm", ["run", "test:canvas"], {
    exclusive: true,
    ciJob: "frontend",
  }),
  step("test-count", "Count workflow", "npm", ["run", "test:count"], {
    exclusive: true,
    ciJob: "frontend",
  }),
  step("test-touch", "Touch regression", "npm", ["run", "test:touch"], {
    exclusive: true,
    ciJob: "frontend",
  }),
  step("test-csp", "CSP regression", "npm", ["run", "test:csp"], {
    exclusive: true,
    ciJob: "frontend",
  }),
  step("test-a11y", "Accessibility", "npm", ["run", "test:a11y"], {
    exclusive: true,
    ciJob: "frontend",
  }),
  step("test-touch-targets", "Touch targets", "npm", ["run", "test:touch-targets"], {
    exclusive: true,
    ciJob: "frontend",
  }),
  step("test-ui-scale", "UI scale", "npm", ["run", "test:ui-scale"], {
    exclusive: true,
    ciJob: "frontend",
  }),
  step("test-visual", "Visual regression", "npm", ["run", "test:visual"], {
    exclusive: true,
    ciJob: "frontend",
  }),
  step("test-docs-capture", "Docs capture dry run", "npm", ["run", "test:docs-capture"], {
    exclusive: true,
  }),
  step("performance", "Performance budget", "npm", ["run", "check:performance"], {
    exclusive: true,
    ciJob: "frontend",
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

export const CI_FAST_STEP_IDS = Object.freeze([
  "versions",
  "file-budgets",
  "write-sites",
  "modules",
  "cycles",
  "security",
  "actions",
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

export const CI_FULL_FRONTEND_EXTRA_STEP_IDS = Object.freeze([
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
]);

export const CI_DEPENDENCY_STEP_IDS = Object.freeze(["dependencies"]);
export const CI_RUST_STEP_IDS = Object.freeze(["rust-format", "rust-check", "rust-tests"]);

const CHANNEL_META = Object.freeze({
  local: { label: "local gate (fast lane)" },
  full: { label: "full gate" },
  "ci-fast": { label: "CI fast lane" },
  "ci-full-frontend": { label: "CI full frontend lane" },
  "ci-dependencies": { label: "CI dependency gate" },
  "ci-rust": { label: "CI Rust gate" },
});

/** Full channel: local fast lane with unit tests replaced by one coverage run. */
export function fullChannelStepIds() {
  return [...LOCAL_STEP_IDS.filter((id) => id !== "unit-tests"), ...FULL_EXTRA_STEP_IDS];
}

/** CI full frontend channel: fast lane without unit tests plus frontend extras. */
export function ciFullFrontendStepIds() {
  return [
    ...CI_FAST_STEP_IDS.filter((id) => id !== "unit-tests"),
    ...CI_FULL_FRONTEND_EXTRA_STEP_IDS,
  ];
}

/** Looks up one step definition; throws on an unknown id. */
export function getStep(id) {
  const definition = STEPS_BY_ID.get(id);
  if (!definition) throw new Error(`Unknown gate step: ${id}`);
  return definition;
}

/** Returns a channel descriptor with its ordered step ids. */
export function getChannel(name) {
  const meta = CHANNEL_META[name];
  if (!meta) throw new Error(`Unknown gate channel: ${name}`);
  let stepIds;
  if (name === "local") stepIds = LOCAL_STEP_IDS;
  else if (name === "full") stepIds = fullChannelStepIds();
  else if (name === "ci-fast") stepIds = CI_FAST_STEP_IDS;
  else if (name === "ci-full-frontend") stepIds = ciFullFrontendStepIds();
  else if (name === "ci-dependencies") stepIds = CI_DEPENDENCY_STEP_IDS;
  else stepIds = CI_RUST_STEP_IDS;
  return { name, label: meta.label, stepIds: [...stepIds] };
}

/** Human-readable command line for logs and summaries. */
export function formatStepCommand(definition) {
  return `${definition.tool} ${definition.args.join(" ")}`;
}
