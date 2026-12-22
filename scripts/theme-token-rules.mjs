/**
 * Pure rules behind `npm run check:themes`.
 *
 * The palettes are a contract: every theme must define each required token and
 * keep the documented text/background pairs above their WCAG AA ratio. The rules
 * live here so `tests/theme.test.ts` can prove both the palette contract and the
 * component-level token usage without importing the checking script itself.
 */

/**
 * Every selectable palette, including the Steel default. The Jade and
 * Graphite palette files stay in `src/styles/themes/` dormant (no longer
 * selectable or offered); they are not registered here, so the token gate
 * and the picker cover exactly the palettes a user can choose.
 */
export const THEMES = [
  "steel",
  "medium-grey",
  "light-green",
  "light-grey",
  "dark-grey",
  "navy",
  "slate",
];

/**
 * The dialog surface steps (#554), shared by the dark ramp below (#556), plus
 * the dialog border roles (#557): ordinary card/table edges and the stronger
 * head/total edges. The border tokens ride the same shared block.
 */
export const DIALOG_TOKENS = [
  "--dialog-shell",
  "--dialog-panel",
  "--dialog-inset",
  "--dialog-head",
  "--dialog-head-grad",
  "--dialog-side",
  "--dialog-border",
  "--dialog-border-strong",
  "--dialog-text",
  "--dialog-text-2",
  "--dialog-text-3",
  "--dialog-accent",
  "--dialog-accent-hover",
  "--dialog-accent-ink",
  "--dialog-accent-soft",
  "--dialog-accent-line",
  "--dialog-danger",
  "--dialog-danger-soft",
  "--dialog-danger-line",
  "--dialog-danger-ink",
  "--dialog-warn",
  "--dialog-warn-soft",
  "--dialog-warn-line",
  "--dialog-success",
  "--dialog-success-soft",
  "--dialog-success-line",
  "--dialog-local",
  "--dialog-local-soft",
  "--dialog-local-line",
  "--dialog-hover",
  "--dialog-hover-strong",
  "--dialog-shadow",
  "--dialog-pop",
  "--dialog-scroll",
  "--dialog-scroll-hover",
];

/**
 * Dark palettes that share the ONE fixed dialog ramp in `tokens.css` (#556)
 * instead of defining `--dialog-*` steps of their own. Every non-light
 * palette shares the neutral charcoal ramp: Steel, Medium Grey, Navy, Slate
 * and Dark Grey are selectable; Graphite and Jade are dormant palette files
 * (migrated to Steel by `normalizeThemePreference`, not in `THEMES`) listed
 * so a re-enabled palette inherits the ramp. The light palettes are
 * deliberately absent: they define their own steps.
 */
export const SHARED_DARK_DIALOG_THEMES = [
  "steel",
  "medium-grey",
  "navy",
  "slate",
  "dark-grey",
  "graphite",
  "jade",
];

/** Tokens every palette must effectively define (see `checkThemeTokens`). */
export const REQUIRED = [
  "--bg",
  "--bg-deep",
  "--panel",
  "--panel-raised",
  "--text",
  "--text-strong",
  "--muted",
  "--jade",
  "--jade-bright",
  "--on-accent",
  "--danger",
  "--warning",
  "--border",
  /* Scrollbar thumb roles: every palette defines all three states so the
     thumb stays a visible, grabbable control on its panels (#496). */
  "--scrollbar",
  "--scrollbar-hover",
  "--scrollbar-active",
  "--markups-bg",
  "--markups-head",
  "--markups-toolbar",
  "--statusbar-bg",
  "--surface-tab",
  "--surface-sunken",
  "--surface-inset",
  "--surface-inset-foot",
  /* Verktygslådan (Tool Chest) frame surfaces: darker panel/header/rail
     steps, each carrying the ordinary text and muted roles. */
  "--toolchest-panel",
  "--toolchest-header",
  "--toolchest-rail",
  /* Dialog surface hierarchy (#554/#556) and the V5 semantic roles (#649):
     Steel, Medium Grey and the light palettes define their own steps; the
     shared dark palettes get theirs from the fixed ramp block in tokens.css
     (merged by checkThemeTokens). */
  ...DIALOG_TOKENS,
  "--chrome-topbar",
  "--chrome-rail",
  /* The canvas and welcome glows read this token without a literal fallback. */
  "--canvas-glow",
  /* The welcome card is a surface of its own; every palette defines it so the
     dark fallback in welcome.css never meets light-green text. */
  "--glass-welcome",
  /* Placed takeoff table: a printed-document contract, not chrome. */
  "--table-paper",
  "--table-band-head",
  "--table-band-row-alt",
  "--table-band-group",
  "--table-band-subtotal",
  "--table-band-total",
  "--table-ink",
  "--table-ink-strong",
  "--table-ink-inverse",
  "--table-ink-muted",
  "--table-rule",
  "--table-rule-strong",
];

/**
 * Solid-hex foreground/background pairs and the minimum contrast ratio.
 *
 * These are the text-on-surface pairs the components actually use, not only the
 * two base surfaces. The accessibility gate (F-116) found the Light Green
 * palette below 4.5:1 on tinted cards, inset list surfaces, the status bar and
 * the tab strip while the base pairs passed, so each real text surface is
 * pinned here as a token contract.
 */
const PAIRS = [
  ["--text", "--bg", 4.5],
  ["--text-strong", "--bg", 4.5],
  ["--text", "--panel", 4.5],
  /* #526: the inspector's text actions are plain `btn btn-small`, so they
     rest on --panel-raised with --text like every standard button, and the
     panel's boxed icon buttons use the same resting pair. The hover pairs
     stay AA contracts for the standard button hover, the dialog ghost
     hover and the panel icon hover below. */
  ["--text", "--panel-raised", 4.5],
  ["--text", "--panel-hover", 4.5],
  ["--text-strong", "--panel-hover", 4.5],
  /* Tool Chest frame surfaces are ordinary text and muted-text grounds. */
  ["--text", "--toolchest-panel", 4.5],
  ["--text", "--toolchest-header", 4.5],
  ["--text", "--toolchest-rail", 4.5],
  ["--muted", "--toolchest-panel", 4.5],
  ["--muted", "--toolchest-header", 4.5],
  ["--muted", "--toolchest-rail", 4.5],
  ["--muted", "--bg", 4.5],
  ["--muted", "--bg-deep", 4.5],
  ["--muted-2", "--panel", 4.5],
  ["--muted-2", "--bg-deep", 4.5],
  ["--muted-2", "--statusbar-bg", 4.5],
  ["--muted-2", "--surface-tab", 4.5],
  ["--jade", "--panel", 4.5],
  ["--jade-bright", "--bg", 3],
  ["--jade-bright", "--bg-deep", 4.5],
  /* The shared row-drag insertion line is drawn over the panel, so it must
     stay visible on it in every palette. */
  ["--jade-bright", "--panel", 3],
  ["--on-accent", "--jade", 4.5],
  ["--on-accent", "--jade-bright", 4.5],
  /* Dialog hierarchy (#554/#556): primary and muted text on every dialog
     step, strong text on the panel step and the header band (the modal title
     row and table heads). Muted-2 is deliberately not pinned on these steps:
     inside .modal it steps up to --muted, and table heads use --text. For a
     shared dark palette the background here is the fixed ramp merged in by
     checkThemeTokens, checked against that palette's own text tokens. */
  ["--text", "--dialog-shell", 4.5],
  ["--text", "--dialog-panel", 4.5],
  ["--text", "--dialog-inset", 4.5],
  ["--text", "--dialog-head", 4.5],
  ["--muted", "--dialog-shell", 4.5],
  ["--muted", "--dialog-panel", 4.5],
  ["--muted", "--dialog-inset", 4.5],
  /* Workspace side rail and the warm computer-home marker: both text roles
     must carry on the side rail, and the marker must clear AA on every
     dialog step it can label. */
  ["--text", "--dialog-side", 4.5],
  ["--muted", "--dialog-side", 4.5],
  ["--dialog-local", "--dialog-shell", 4.5],
  ["--dialog-local", "--dialog-panel", 4.5],
  ["--dialog-local", "--dialog-inset", 4.5],
  ["--dialog-local", "--dialog-side", 4.5],
  ["--dialog-local", "--dialog-pop", 4.5],
  ["--text-strong", "--dialog-panel", 4.5],
  ["--text-strong", "--dialog-head", 4.5],
  /* V5 dialog text and semantic roles (#649): all dark palettes share the
     fixed ramp; Light Green and Light Grey tune their own values. Every solid
     text/status pair is pinned on all six dialog steps here, while the
     translucent washes and nested composites are computed by
     `dialogCompositeChecks` below (called from `checkThemeTokens`). */
  ["--dialog-text", "--dialog-shell", 4.5],
  ["--dialog-text", "--dialog-panel", 4.5],
  ["--dialog-text", "--dialog-inset", 4.5],
  ["--dialog-text", "--dialog-head", 4.5],
  ["--dialog-text", "--dialog-side", 4.5],
  ["--dialog-text", "--dialog-pop", 4.5],
  ["--dialog-text-2", "--dialog-shell", 4.5],
  ["--dialog-text-2", "--dialog-panel", 4.5],
  ["--dialog-text-2", "--dialog-inset", 4.5],
  ["--dialog-text-2", "--dialog-head", 4.5],
  ["--dialog-text-2", "--dialog-side", 4.5],
  ["--dialog-text-2", "--dialog-pop", 4.5],
  ["--dialog-text-3", "--dialog-shell", 4.5],
  ["--dialog-text-3", "--dialog-panel", 4.5],
  ["--dialog-text-3", "--dialog-inset", 4.5],
  ["--dialog-text-3", "--dialog-head", 4.5],
  ["--dialog-text-3", "--dialog-side", 4.5],
  ["--dialog-text-3", "--dialog-pop", 4.5],
  ["--dialog-accent", "--dialog-shell", 4.5],
  ["--dialog-accent", "--dialog-panel", 4.5],
  ["--dialog-accent", "--dialog-inset", 4.5],
  ["--dialog-accent", "--dialog-head", 4.5],
  ["--dialog-accent", "--dialog-side", 4.5],
  ["--dialog-accent", "--dialog-pop", 4.5],
  ["--dialog-accent-hover", "--dialog-shell", 4.5],
  ["--dialog-accent-hover", "--dialog-panel", 4.5],
  ["--dialog-accent-hover", "--dialog-inset", 4.5],
  ["--dialog-accent-hover", "--dialog-head", 4.5],
  ["--dialog-accent-hover", "--dialog-side", 4.5],
  ["--dialog-accent-hover", "--dialog-pop", 4.5],
  ["--dialog-accent-ink", "--dialog-accent", 4.5],
  ["--dialog-danger", "--dialog-shell", 4.5],
  ["--dialog-danger", "--dialog-panel", 4.5],
  ["--dialog-danger", "--dialog-inset", 4.5],
  ["--dialog-danger", "--dialog-head", 4.5],
  ["--dialog-danger", "--dialog-side", 4.5],
  ["--dialog-danger", "--dialog-pop", 4.5],
  ["--dialog-danger-ink", "--dialog-danger", 4.5],
  ["--dialog-warn", "--dialog-shell", 4.5],
  ["--dialog-warn", "--dialog-panel", 4.5],
  ["--dialog-warn", "--dialog-inset", 4.5],
  ["--dialog-warn", "--dialog-head", 4.5],
  ["--dialog-warn", "--dialog-side", 4.5],
  ["--dialog-warn", "--dialog-pop", 4.5],
  ["--dialog-success", "--dialog-shell", 4.5],
  ["--dialog-success", "--dialog-panel", 4.5],
  ["--dialog-success", "--dialog-inset", 4.5],
  ["--dialog-success", "--dialog-head", 4.5],
  ["--dialog-success", "--dialog-side", 4.5],
  ["--dialog-success", "--dialog-pop", 4.5],
  /* Dialog borders (#557, v8 ramp #562): a border is drawn between two
     neighbouring surfaces, so each role must stay visible against shell,
     panel and inset alike — never only against the surface it happens to
     sit on in one screenshot. The thresholds are the shipped v8 minima
     across all seven palettes (border #444B56 clears the panel step at
     1.36:1, strong #5A6371 at 1.97:1); the strong role clears a higher
     bar everywhere. */
  ["--dialog-border", "--dialog-shell", 1.3],
  ["--dialog-border", "--dialog-panel", 1.3],
  ["--dialog-border", "--dialog-inset", 1.3],
  ["--dialog-border-strong", "--dialog-shell", 1.9],
  ["--dialog-border-strong", "--dialog-panel", 1.9],
  ["--dialog-border-strong", "--dialog-inset", 1.9],
  /* Scrollbar thumbs are UI-component affordances drawn over the panel and
     Markups surfaces (the track is transparent), so each state must clear
     the WCAG non-text 3:1 bar there; hover and active only get stronger. */
  ["--scrollbar", "--panel", 3],
  ["--scrollbar", "--markups-bg", 3],
  ["--scrollbar", "--bg-deep", 3],
  ["--scrollbar-hover", "--panel", 3],
  ["--scrollbar-hover", "--markups-bg", 3],
  ["--scrollbar-hover", "--bg-deep", 3],
  ["--scrollbar-active", "--panel", 3],
  ["--scrollbar-active", "--markups-bg", 3],
  ["--scrollbar-active", "--bg-deep", 3],
  ["--cyan", "--statusbar-bg", 4.5],
  ["--amber", "--panel", 4.5],
  ["--warning", "--bg", 3],
  ["--warning", "--bg-deep", 4.5],
  ["--danger", "--bg", 3],
  /*
   * Placed takeoff table. Every ink is checked against the band it is actually
   * drawn on, so the table cannot ship black text on a black band in any
   * palette. The same pairs guard the PDF document palette in
   * `src/features/schedules/layoutStyle.ts`.
   */
  ["--table-ink", "--table-paper", 4.5],
  ["--table-ink", "--table-band-row-alt", 4.5],
  ["--table-ink", "--table-band-group", 4.5],
  ["--table-ink", "--table-band-subtotal", 4.5],
  ["--table-ink-strong", "--table-band-head", 4.5],
  ["--table-ink-strong", "--table-band-group", 4.5],
  ["--table-ink-strong", "--table-band-subtotal", 4.5],
  ["--table-ink-inverse", "--table-band-total", 4.5],
  ["--table-ink-muted", "--table-paper", 4.5],
];

/** Parses `--token: value;` declarations from a stylesheet. */
export function parseTokens(css) {
  const tokens = new Map();
  for (const match of css.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    tokens.set(match[1], match[2].trim());
  }
  return tokens;
}

/**
 * Extracts the shared fixed dark dialog ramp (#556) from `tokens.css`: the
 * `--dialog-*` declarations of the one selector group that lists exactly
 * `SHARED_DARK_DIALOG_THEMES`. A group listing any other set (a theme added
 * to the ramp, or dropped from it, without updating the contract here) is
 * not the ramp and yields an empty map, so the dark palettes then correctly
 * report their dialog tokens as missing.
 */
export function parseSharedDarkDialogTokens(css) {
  for (const match of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const listed = [...match[1].matchAll(/data-theme="([^"]+)"/g)].map((entry) => entry[1]);
    if (!listed.length) continue;
    const isRamp =
      listed.length === SHARED_DARK_DIALOG_THEMES.length &&
      SHARED_DARK_DIALOG_THEMES.every((theme) => listed.includes(theme));
    if (!isRamp) continue;
    const block = parseTokens(match[2]);
    return new Map(
      DIALOG_TOKENS.filter((token) => block.has(token)).map((token) => [token, block.get(token)]),
    );
  }
  return new Map();
}

function rgbOf(value) {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value);
  if (!hex) return null;
  const full =
    hex[1].length === 3
      ? hex[1]
          .split("")
          .map((part) => part + part)
          .join("")
      : hex[1];
  const int = Number.parseInt(full, 16);
  return [((int >> 16) & 255) / 255, ((int >> 8) & 255) / 255, (int & 255) / 255];
}

function luminance([r, g, b]) {
  const channel = (value) =>
    value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a, b) {
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

/** A WCAG-relevant colour with channels and alpha in the 0–1 range. */
function parseColor(value) {
  if (!value) return null;
  const text = value.trim().toLowerCase();
  if (text === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(text);
  if (hex) {
    let digits = hex[1];
    if (digits.length === 3 || digits.length === 4) {
      digits = digits
        .split("")
        .map((part) => part + part)
        .join("");
    }
    const int = Number.parseInt(digits.slice(0, 6), 16);
    return {
      r: ((int >> 16) & 255) / 255,
      g: ((int >> 8) & 255) / 255,
      b: (int & 255) / 255,
      a: digits.length === 8 ? Number.parseInt(digits.slice(6, 8), 16) / 255 : 1,
    };
  }
  const fn = /^rgba?\(([^)]+)\)$/i.exec(text);
  if (!fn) return null;
  const parts = fn[1].split(/[,\s/]+/).filter(Boolean);
  if (parts.length < 3) return null;
  const channel = (part) =>
    part.endsWith("%") ? Number.parseFloat(part) / 100 : Number.parseFloat(part) / 255;
  const [r, g, b] = parts.slice(0, 3).map(channel);
  const alpha = parts[3]
    ? parts[3].endsWith("%")
      ? Number.parseFloat(parts[3]) / 100
      : Number.parseFloat(parts[3])
    : 1;
  if ([r, g, b, alpha].some((entry) => !Number.isFinite(entry) || entry < 0 || entry > 1)) {
    return null;
  }
  return { r, g, b, a: alpha };
}

/** Every colour literal in a token value, so a gradient yields its stops. */
function colorsIn(value) {
  const matches = value.match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi) ?? [];
  return matches.map(parseColor).filter(Boolean);
}

function mixOpaque(first, second, firstWeight) {
  return {
    r: first.r * firstWeight + second.r * (1 - firstWeight),
    g: first.g * firstWeight + second.g * (1 - firstWeight),
    b: first.b * firstWeight + second.b * (1 - firstWeight),
    a: 1,
  };
}

/** Composites a translucent fill over an opaque background. */
function composite(foreground, background) {
  const alpha = foreground.a + background.a * (1 - foreground.a);
  if (alpha === 0) return { r: 0, g: 0, b: 0, a: 0 };
  return {
    r: (foreground.r * foreground.a + background.r * background.a * (1 - foreground.a)) / alpha,
    g: (foreground.g * foreground.a + background.g * background.a * (1 - foreground.a)) / alpha,
    b: (foreground.b * foreground.a + background.b * background.a * (1 - foreground.a)) / alpha,
    a: alpha,
  };
}

function contrastOf(first, second) {
  return contrast([first.r, first.g, first.b], [second.r, second.g, second.b]);
}

export const DIALOG_COMPOSITE_MINIMUM = 4.5;

const DIALOG_SOLID_SURFACES = [
  "--dialog-shell",
  "--dialog-panel",
  "--dialog-inset",
  "--dialog-head",
  "--dialog-side",
  "--dialog-pop",
];

const DIALOG_SOFT_ROLES = [
  ["--dialog-accent-soft", ["--dialog-accent", "--dialog-accent-hover"]],
  ["--dialog-danger-soft", ["--dialog-danger"]],
  ["--dialog-warn-soft", ["--dialog-warn"]],
  ["--dialog-success-soft", ["--dialog-success"]],
  ["--dialog-local-soft", ["--dialog-local"]],
];

/**
 * Computes the V5 dialog contrast contract against the composite grounds the
 * shared `.dlg` primitives actually paint on (#649): solid steps, header
 * gradient stops, accent-selected washes, semantic washes, nested washes
 * (status pill inside a selected row), hover washes, danger hover and tinted
 * primary mixes. The caller compares each `ratio` against AA (4.5:1).
 */
export function dialogCompositeChecks(tokens) {
  const checks = [];
  const seen = new Set();
  const readColor = (token) => parseColor(tokens.get(token));
  const add = (foreground, backgroundLabel, background) => {
    const fg = readColor(foreground);
    if (!fg) return;
    const key = `${foreground}|${backgroundLabel}`;
    if (seen.has(key)) return;
    seen.add(key);
    checks.push({
      foreground,
      background: backgroundLabel,
      ratio: contrastOf(fg, background),
    });
  };

  const solids = DIALOG_SOLID_SURFACES.map((token) => ({ token, color: readColor(token) })).filter(
    (entry) => entry.color,
  );
  const softRoles = DIALOG_SOFT_ROLES.map(([softToken, foregrounds]) => ({
    softToken,
    foregrounds,
    color: readColor(softToken),
  })).filter((entry) => entry.color);
  const accentSoft = readColor("--dialog-accent-soft");
  const hover = readColor("--dialog-hover");
  const hoverStrong = readColor("--dialog-hover-strong");
  const danger = readColor("--dialog-danger");
  const accent = readColor("--dialog-accent");
  const panel = readColor("--dialog-panel");

  for (const { token, color: solid } of solids) {
    for (const role of [
      "--dialog-text",
      "--dialog-text-2",
      "--dialog-text-3",
      "--dialog-accent",
      "--dialog-accent-hover",
      "--dialog-danger",
      "--dialog-warn",
      "--dialog-success",
      "--dialog-local",
    ]) {
      add(role, token, solid);
    }

    if (hover) {
      const hovered = composite(hover, solid);
      for (const role of ["--dialog-text", "--dialog-text-2", "--dialog-text-3"]) {
        add(role, `--dialog-hover over ${token}`, hovered);
      }
    }
    if (hoverStrong) {
      add("--dialog-text", `--dialog-hover-strong over ${token}`, composite(hoverStrong, solid));
    }

    const accentWash = accentSoft ? composite(accentSoft, solid) : null;
    if (accentWash) {
      for (const role of [
        "--dialog-text",
        "--dialog-text-2",
        "--dialog-text-3",
        "--dialog-danger",
        "--dialog-warn",
        "--dialog-success",
        "--dialog-local",
      ]) {
        add(role, `--dialog-accent-soft over ${token}`, accentWash);
      }
    }

    for (const { softToken, foregrounds, color: soft } of softRoles) {
      const wash = composite(soft, solid);
      for (const role of foregrounds) add(role, `${softToken} over ${token}`, wash);
      add("--dialog-text", `${softToken} over ${token}`, wash);
      add("--dialog-text-2", `${softToken} over ${token}`, wash);
      if (accentWash) {
        // A status pill inside a selected row: its wash over the accent wash.
        const nested = composite(soft, accentWash);
        for (const role of foregrounds) {
          add(role, `${softToken} over --dialog-accent-soft over ${token}`, nested);
        }
      }
    }

    if (danger) {
      // `.d-btn.is-danger:hover` mixes the danger token 20% over its ground.
      add(
        "--dialog-danger",
        `--dialog-danger 20% over ${token}`,
        composite({ ...danger, a: 0.2 }, solid),
      );
    }
  }

  if (accent && panel) {
    for (const weight of [0.14, 0.22, 0.28]) {
      add(
        "--dialog-text",
        `--dialog-accent ${Math.round(weight * 100)}% mixed with --dialog-panel`,
        mixOpaque(accent, panel, weight),
      );
    }
  }

  const headGradStops = colorsIn(tokens.get("--dialog-head-grad") ?? "");
  for (const [index, stop] of headGradStops.entries()) {
    const label = `--dialog-head-grad stop ${index + 1}`;
    for (const role of ["--dialog-text", "--dialog-text-2", "--dialog-text-3", "--dialog-accent"]) {
      add(role, label, stop);
    }
    if (hoverStrong) {
      add("--dialog-text", `--dialog-hover-strong over ${label}`, composite(hoverStrong, stop));
    }
    if (accentSoft) {
      const wash = composite(accentSoft, stop);
      add("--dialog-accent", `--dialog-accent-soft over ${label}`, wash);
      add("--dialog-accent-hover", `--dialog-accent-soft over ${label}`, wash);
    }
    for (const { softToken, foregrounds, color: soft } of softRoles) {
      const wash = composite(soft, stop);
      for (const role of foregrounds) add(role, `${softToken} over ${label}`, wash);
    }
  }

  return checks;
}

/* The component mixes in shell.css; tests/theme.test.ts pins the same numbers. */
const DANGER_TEXT_MIX = 0.22;
const DANGER_TINTS = { default: 0.12, hover: 0.22, disabled: 0.04 };
const WELCOME_TEXT_TOKENS = ["--text", "--text-strong", "--muted", "--muted-2"];

/**
 * Returns the problems found in one palette stylesheet: a missing required
 * token, a solid pair that is not a hex pair or is below its minimum ratio, a
 * gradient welcome surface whose text stops below AA, or a danger-button state
 * below AA. An empty list means the palette passes.
 *
 * `sharedDialogTokens` (from `parseSharedDarkDialogTokens`) supplies the
 * `--dialog-*` steps for a shared dark palette (#556): those themes must not
 * define dialog steps of their own, and the pinned dialog pairs are checked
 * against the shared ramp with the theme's own text tokens. Steel, Medium
 * Grey and the light palettes ignore it (they must define their own steps);
 * a shared dark palette checked without it reports the dialog tokens missing.
 */
export function checkThemeTokens(theme, css, sharedDialogTokens) {
  const own = parseTokens(css);
  const tokens = new Map(own);
  const issues = [];
  if (SHARED_DARK_DIALOG_THEMES.includes(theme)) {
    for (const token of DIALOG_TOKENS) {
      if (own.has(token)) {
        issues.push(
          `${theme}: defines ${token}; dark themes use the shared ramp in tokens.css (#556)`,
        );
      }
    }
    if (sharedDialogTokens) {
      for (const token of DIALOG_TOKENS) {
        if (!tokens.has(token) && sharedDialogTokens.has(token)) {
          tokens.set(token, sharedDialogTokens.get(token));
        }
      }
    }
  }
  const missing = REQUIRED.filter((token) => !tokens.has(token));
  if (missing.length) issues.push(`${theme}: missing ${missing.join(", ")}`);

  for (const [foreground, background, minimum] of PAIRS) {
    const fg = tokens.get(foreground);
    const bg = tokens.get(background);
    if (!fg || !bg) continue;
    const fgRgb = rgbOf(fg);
    const bgRgb = rgbOf(bg);
    if (!fgRgb || !bgRgb) {
      issues.push(`${theme}: ${foreground}/${background} is not a solid hex pair`);
      continue;
    }
    const ratio = contrast(fgRgb, bgRgb);
    if (ratio + 0.005 < minimum) {
      issues.push(
        `${theme}: ${foreground} on ${background} is ${ratio.toFixed(2)}:1 (needs ${minimum}:1)`,
      );
    }
  }

  // Hover and active scrollbar states must get strictly stronger on every
  // surface they are drawn over, not merely clear the same 3:1 bar (#498):
  // a hover thumb no stronger than the resting thumb reads as unresponsive,
  // and an active thumb no stronger than hover loses the grabbed feedback.
  // A missing or non-hex token is already reported by REQUIRED/PAIRS above.
  const scrollbarStates = ["--scrollbar", "--scrollbar-hover", "--scrollbar-active"];
  for (const surface of ["--panel", "--markups-bg", "--bg-deep"]) {
    const bgRgb = rgbOf(tokens.get(surface) ?? "");
    const ratios = scrollbarStates.map((token) => {
      const rgb = rgbOf(tokens.get(token) ?? "");
      return rgb && bgRgb ? contrast(rgb, bgRgb) : null;
    });
    if (ratios.some((ratio) => ratio === null)) continue;
    const [baseRatio, hoverRatio, activeRatio] = ratios;
    if (!(hoverRatio > baseRatio)) {
      issues.push(
        `${theme}: --scrollbar-hover on ${surface} is ${hoverRatio.toFixed(2)}:1, not stronger than --scrollbar at ${baseRatio.toFixed(2)}:1`,
      );
    }
    if (!(activeRatio > hoverRatio)) {
      issues.push(
        `${theme}: --scrollbar-active on ${surface} is ${activeRatio.toFixed(2)}:1, not stronger than --scrollbar-hover at ${hoverRatio.toFixed(2)}:1`,
      );
    }
  }

  if (tokens.has("--dialog-head-grad") && !colorsIn(tokens.get("--dialog-head-grad")).length) {
    issues.push(`${theme}: --dialog-head-grad is not a gradient or colour`);
  }
  // V5 dialog composite contrast (#649): composite washes, selected-row
  // overlays, header gradient stops, hover tints and primary mixes are
  // computed and checked here, so a palette cannot pass on flat pairs alone.
  for (const check of dialogCompositeChecks(tokens)) {
    if (check.ratio + 0.005 < DIALOG_COMPOSITE_MINIMUM) {
      issues.push(
        `${theme}: ${check.foreground} on ${check.background} is ${check.ratio.toFixed(2)}:1 (needs ${DIALOG_COMPOSITE_MINIMUM}:1)`,
      );
    }
  }

  // The welcome card is a gradient (or a solid colour in Light Green), so its
  // text cannot use the solid PAIRS table. Composite every stop over the app
  // background and pin the four welcome text roles at AA.
  const base = parseColor(tokens.get("--bg"));
  const welcome = tokens.get("--glass-welcome");
  if (welcome && base) {
    const stops = colorsIn(welcome);
    if (!stops.length) {
      issues.push(`${theme}: --glass-welcome is not a colour or gradient`);
    } else {
      const surfaces = stops.map((stop) => composite(stop, base));
      for (const token of WELCOME_TEXT_TOKENS) {
        const foreground = parseColor(tokens.get(token));
        if (!foreground) continue;
        const ratio = Math.min(...surfaces.map((surface) => contrastOf(foreground, surface)));
        if (ratio + 0.005 < 4.5) {
          issues.push(
            `${theme}: ${token} on --glass-welcome is ${ratio.toFixed(2)}:1 (needs 4.5:1)`,
          );
        }
      }
    }
  }

  // Danger buttons mix --danger with --text-strong and lay a translucent tint
  // over the panel, raised panel or modal gradient. Check every state the
  // component defines, so the pale label on a light tint cannot ship again.
  const danger = parseColor(tokens.get("--danger"));
  const dangerTextStrong = parseColor(tokens.get("--text-strong"));
  if (danger && dangerTextStrong) {
    const text = mixOpaque(danger, dangerTextStrong, DANGER_TEXT_MIX);
    const surfaces = [];
    for (const token of ["--panel", "--panel-raised"]) {
      const color = parseColor(tokens.get(token));
      if (color) surfaces.push({ label: token, color });
    }
    for (const [index, stop] of colorsIn(tokens.get("--modal-grad") ?? "").entries()) {
      surfaces.push({ label: `--modal-grad stop ${index + 1}`, color: stop });
    }
    for (const [state, alpha] of Object.entries(DANGER_TINTS)) {
      const tint = { ...danger, a: alpha };
      for (const surface of surfaces) {
        const ratio = contrastOf(text, composite(tint, surface.color));
        if (ratio + 0.005 < 4.5) {
          issues.push(
            `${theme}: danger text on the ${state} button over ${surface.label} is ${ratio.toFixed(2)}:1 (needs 4.5:1)`,
          );
        }
      }
    }
  }

  // Inspector mixes: the active section tab lays a 12 % --jade tint over
  // --panel under --text-strong, and a hovered panel icon button mixes
  // --text into --panel-hover under --text-strong (#522 hover, kept by
  // #526). Neither surface is a solid PAIRS entry, so composite/mix them
  // here like the danger button above.
  const jade = parseColor(tokens.get("--jade"));
  const panel = parseColor(tokens.get("--panel"));
  const panelHover = parseColor(tokens.get("--panel-hover"));
  const text = parseColor(tokens.get("--text"));
  if (jade && panel && dangerTextStrong) {
    const tint = composite({ ...jade, a: 0.12 }, panel);
    const ratio = contrastOf(dangerTextStrong, tint);
    if (ratio + 0.005 < 4.5) {
      issues.push(
        `${theme}: --text-strong on the active inspector section tab tint is ${ratio.toFixed(2)}:1 (needs 4.5:1)`,
      );
    }
  }
  if (panelHover && text && dangerTextStrong) {
    const hoverSurface = mixOpaque(panelHover, text, 0.92);
    const ratio = contrastOf(dangerTextStrong, hoverSurface);
    if (ratio + 0.005 < 4.5) {
      issues.push(
        `${theme}: --text-strong on the hovered inspector icon button is ${ratio.toFixed(2)}:1 (needs 4.5:1)`,
      );
    }
  }

  // #523 dialog chrome: the title row lays --text-strong on every
  // --modal-grad stop, and a dialog primary lays a 15 % --jade mix of
  // --text-strong on a translucent --jade tint over the flat --panel body
  // (22 % resting, 30 % hovered, 10 % disabled; see .modal .btn-primary in
  // dialogs.css). The ghost pairs are already pinned above (--text on
  // --panel-raised resting and on --panel-hover hovered, plus --text-strong
  // on --panel-hover hovered, and --text on --panel).
  if (dangerTextStrong) {
    for (const [index, stop] of colorsIn(tokens.get("--modal-grad") ?? "").entries()) {
      const ratio = contrastOf(dangerTextStrong, stop);
      if (ratio + 0.005 < 4.5) {
        issues.push(
          `${theme}: --text-strong on the dialog title row (--modal-grad stop ${index + 1}) is ${ratio.toFixed(2)}:1 (needs 4.5:1)`,
        );
      }
    }
  }
  // Inside a dialog the subtle role steps up to --muted (see .modal in
  // dialogs.css), and dialog sections lay a 2 % white wash over --panel
  // (the settings-section card). Pin --muted on that composite and on the
  // plain panel at AA, since axe now measures the flat dialog body.
  const muted = parseColor(tokens.get("--muted"));
  if (muted && panel) {
    const wash = composite({ r: 1, g: 1, b: 1, a: 0.02 }, panel);
    for (const [label, surface] of [
      ["--panel", panel],
      ["the dialog section wash", wash],
    ]) {
      const ratio = contrastOf(muted, surface);
      if (ratio + 0.005 < 4.5) {
        issues.push(
          `${theme}: dialog subtle text (--muted) on ${label} is ${ratio.toFixed(2)}:1 (needs 4.5:1)`,
        );
      }
    }
  }
  if (jade && panel && dangerTextStrong) {
    const primaryText = mixOpaque(jade, dangerTextStrong, 0.15);
    for (const [state, alpha] of [
      ["default", 0.22],
      ["hover", 0.3],
      ["disabled", 0.1],
    ]) {
      const surface = composite({ ...jade, a: alpha }, panel);
      const ratio = contrastOf(primaryText, surface);
      if (ratio + 0.005 < 4.5) {
        issues.push(
          `${theme}: dialog primary text on the ${state} tint is ${ratio.toFixed(2)}:1 (needs 4.5:1)`,
        );
      }
    }
  }
  return issues;
}
