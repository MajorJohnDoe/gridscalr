/**
 * Resolves a command name for the current platform.
 *
 * On Windows `npm`, `npx` and the `node_modules/.bin` entries are `.cmd` shims,
 * while `cargo` is a real `.exe` from rustup. Only a shim may gain `.cmd`.
 * The local gate and the worktree setup both spawn commands, so they share this
 * one rule instead of carrying their own copy.
 */
export function commandFor(name, platform = process.platform) {
  if (platform !== "win32" || name.endsWith(".cmd")) return name;
  const isShim =
    name === "npm" || name === "npx" || /(^|[\\/])node_modules[\\/]\.bin[\\/][^\\/]+$/.test(name);
  return isShim ? `${name}.cmd` : name;
}
