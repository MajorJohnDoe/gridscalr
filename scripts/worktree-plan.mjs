/**
 * Pure planning rule for a worktree's `node_modules` entry.
 *
 * Kept in its own module so a test can prove the rule without statically
 * importing `worktree-setup.mjs`, whose import guard has real filesystem and
 * child-process side effects when the guard regresses.
 */

/** What to do with the current `node_modules` entry. Pure so it can be tested. */
export function nodeModulesPlan(entry) {
  if (!entry) return { action: "install", reason: "node_modules is absent" };
  if (entry.isSymbolicLink) {
    return { action: "replace-symlink", reason: "node_modules is a symbolic link" };
  }
  if (entry.isDirectory) {
    return { action: "keep", reason: "node_modules is a real directory" };
  }
  return {
    action: "refuse",
    reason: "node_modules exists but is neither a directory nor a symbolic link",
  };
}
