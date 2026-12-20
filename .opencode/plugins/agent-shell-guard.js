// GridScalr agent shell guard for OpenCode 2.1.4.
// The permission evaluate hook runs after configured rules/saved approvals and
// protects resource-scanned calls; the tool execute.before hook sees the full
// shell command string before execution so declarations and env-prefix/chdir
// chains omitted from scanner resources cannot bypass the policy. The shell
// hook hardens Git's environment before the process starts.
import { evaluatePermissionEvent, evaluateToolBeforeEvent } from "../../scripts/agent-shell-policy.mjs";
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
    if (typeof ctx.tool?.hook !== "function") {
      throw new Error("GridScalr agent guard requires ctx.tool.hook(execute.before)");
    }
    await ctx.tool.hook("execute.before", (event) => {
      try {
        const decision = evaluateToolBeforeEvent(event, { agent: event?.agent, root });
        if (!decision.allowed) {
          throw new Error(`GridScalr agent guard: ${decision.reason}`);
        }
      } catch (error) {
        if (error instanceof Error && error.message.startsWith("GridScalr agent guard")) {
          throw error;
        }
        throw new Error(
          `GridScalr agent guard failed closed: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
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
          // The permission and tool hooks still enforce the command policy.
        }
      });
    }
  },
};
