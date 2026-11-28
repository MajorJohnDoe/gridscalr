/**
 * True when a script was started as the process entry point rather than
 * imported by a test or another module. A CLI module must not run its main
 * routine on import: `tests/localCiTooling.test.ts` imports the setup and gate
 * scripts, and the worktree setup would otherwise remove `node_modules` and
 * start an install during collection.
 */
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function invokedDirectly(metaUrl, argv1 = process.argv[1]) {
  if (!argv1) return false;
  try {
    return resolve(argv1) === fileURLToPath(metaUrl);
  } catch {
    return false;
  }
}
