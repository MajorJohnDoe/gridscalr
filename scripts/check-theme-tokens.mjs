import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { repoRoot } from "./ui-harness.mjs";
import { THEMES, checkThemeTokens, parseSharedDarkDialogTokens } from "./theme-token-rules.mjs";

// The shared fixed dark dialog ramp (#556) lives once in tokens.css; the
// dark palettes rely on it, so their dialog contrast pairs are pinned
// against these steps with each palette's own text tokens.
const sharedDialogTokens = parseSharedDarkDialogTokens(
  await readFile(resolve(repoRoot, "src", "styles", "tokens.css"), "utf8"),
);

let failures = 0;
for (const theme of THEMES) {
  const css = await readFile(resolve(repoRoot, "src", "styles", "themes", `${theme}.css`), "utf8");
  const issues = checkThemeTokens(theme, css, sharedDialogTokens);
  for (const issue of issues) console.error(issue);
  failures += issues.length;
}

if (failures) {
  console.error(`Theme token check failed: ${failures} problem(s).`);
  process.exit(1);
}
console.log(`Theme token check passed: ${THEMES.length} themes.`);
