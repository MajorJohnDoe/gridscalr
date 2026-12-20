// GridScalr agent shell guard for OpenCode 2.1.4.
// The permission evaluate hook runs after configured rules/saved approvals and
// before a tool executes; a deny is final. The shell hook hardens Git's env.
import { evaluatePermissionEvent } from "../../scripts/agent-shell-policy.mjs";
import { hardenedGitEnv } from "../../scripts/agent-git-hardening.mjs";

export default {
  id: "gridscalr.agent-shell-guard",
  async setup(ctx) {
    const root = ctx.location?.directory ?? ctx.location?.project?.directory ?? process.cwd();
    await ctx.permission.hook("evaluate", (event) => {
      try {
        const decision = evaluatePermissionEvent(event, { root });
        if (!decision.allowed) {
          event.effect = "deny";
          event.message = `GridScalr agent guard: ${decision.reason}`;
        }
      } catch (error) {
        event.effect = "deny";
        event.message = `GridScalr agent guard failed closed: ${
          error instanceof Error ? error.message : String(error)
        }`;
      }
    });
    if (ctx.shell?.hook) {
      await ctx.shell.hook("create.before", (event) => {
        try {
          const hardened = hardenedGitEnv(event.env ?? {});
          for (const [key, value] of Object.entries(hardened)) {
            if (value !== undefined) event.env[key] = value;
          }
        } catch {
          // The permission hook still enforces the command policy.
        }
      });
    }
  },
};
