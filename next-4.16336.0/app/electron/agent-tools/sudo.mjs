// OpenClaude Desktop's privileged command tool (group "sudo"), listed ONLY when Settings › Code › Sessions ›
// "Allow models to run sudo commands" (config.allowModelSudo) is turned on.
//
// Security contract:
// - Never runs unless config.allowModelSudo === true AND a password is saved in safeStorage (sudo-service.cjs).
// - In Auto mode and all other non-Bypass modes: ALWAYS asks the user on the approval card (managedAsk: true,
//   never session-grantable, never bypassed).
// - In Bypass mode (and allowBypassPermissions === true): asks the active core's current model to perform a
//   automated security review first (codeDesktop/sudo/review on Antigravity). If approved, runs immediately without
//   asking the user; if rejected, errored, or unsupported by the core, falls back to mandatory user confirmation.
// - The saved password is injected over stdin inside the main process only and scrubbed from output.
import { validateSudoCommand, MAX_SUDO_COMMAND_CHARS } from "../sudo-policy.mjs";

export const group = "sudo";

const DESCRIPTION = `Run a shell command with administrator (sudo) privileges using the password the user saved securely in OpenClaude Desktop Settings. Always use this tool instead of running \`sudo\` inside a normal shell tool (the sandbox blocks privilege escalation and shell tools have no password).

When a command you ran fails for lack of permissions (Permission denied, EACCES, "must be run as root", sudo asking for a password) and running it as root is genuinely the fix — not a sandbox restriction, a missing execute bit, an SSH key, or a path you could avoid — retry it with this tool instead of giving up or working around it.

How approval works:
- In Auto and all other non-Bypass modes, the user is always asked to confirm the exact command before it runs.
- In Bypass mode on Antigravity, the current model runs an automated security review; approved commands run immediately without asking, and flagged commands ask the user.
- The saved password is never shown to you or placed in environment variables.

Pass only the command to run as root (without a leading \`sudo\`).`;

function formatResult(result, approvalNote) {
  const parts = [`Approved: ${approvalNote}`];
  if (result.timedOut) parts.push("Status: timed out (command was terminated)");
  else if (result.aborted) parts.push("Status: aborted");
  else parts.push(`Exit code: ${result.exitCode ?? "unknown"}${result.signal ? ` (signal ${result.signal})` : ""}`);
  if (result.stdout) parts.push(`STDOUT:\n${result.stdout}`);
  if (result.stderr) parts.push(`STDERR:\n${result.stderr}`);
  if (result.truncated) parts.push("(Output was truncated at 256 KB per stream.)");
  return parts.join("\n\n");
}

export const tools = [
  {
    name: "run_sudo",
    title: "Run with sudo",
    description: DESCRIPTION,
    inputSchema: {
      type: "object",
      properties: {
        command: {
          type: "string",
          maxLength: MAX_SUDO_COMMAND_CHARS,
          description: "Shell command to execute with root privileges via sudo (executed as `sh -c <command>`). Do not include a password.",
        },
        reason: {
          type: "string",
          maxLength: 1000,
          description: "Short explanation of why administrator privileges are needed (shown on the approval card and to the automated security reviewer).",
        },
        timeout_ms: {
          type: "integer",
          minimum: 1000,
          maximum: 300000,
          description: "Timeout in milliseconds (default 60000, max 300000).",
        },
      },
      required: ["command"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    handler: async (args = {}, ctx) => {
      const sudo = ctx?.sudo;
      if (!sudo || typeof sudo.run !== "function") throw new Error("Sudo execution isn’t available in this session.");
      if (sudo.isEnabled?.() !== true) throw new Error("Allow models to run sudo commands is turned off in Settings › Code › Sessions.");
      if (sudo.hasPassword?.() !== true) throw new Error("No sudo password is saved. Save it in Settings › Code › Sessions first.");
      const checked = validateSudoCommand(args.command);
      if (!checked.ok) throw new Error(checked.error);
      const command = checked.command;
      const reason = typeof args.reason === "string" ? args.reason.replace(/\s+/g, " ").trim().slice(0, 1000) : "";
      if (ctx.signal?.aborted) throw new Error("The turn was stopped. Nothing was run.");

      const bypass = typeof sudo.isBypass === "function" ? (await sudo.isBypass()) === true : false;
      if (ctx.signal?.aborted) throw new Error("The turn was stopped. Nothing was run.");

      let approvalNote = "user confirmation";
      if (bypass) {
        let review = { approved: false, reason: "Automated security review is unavailable." };
        if (typeof sudo.review === "function") {
          try {
            const result = await sudo.review({ command, cwd: ctx.cwd ?? "", reason, signal: ctx.signal });
            review = {
              approved: result?.approved === true,
              reason: typeof result?.reason === "string" && result.reason.trim() ? result.reason.trim() : (result?.approved === true ? "Approved by automated security review." : "Rejected by automated security review."),
            };
          } catch (error) {
            review = { approved: false, reason: error?.message || "Automated security review failed." };
          }
        }
        if (ctx.signal?.aborted) throw new Error("The turn was stopped. Nothing was run.");
        if (review.approved) {
          approvalNote = `Automated security review (${review.reason})`;
        } else {
          const answer = typeof ctx.requestApproval === "function"
            ? await ctx.requestApproval({
              kind: "sudo-command",
              managedAsk: true,
              command,
              cwd: ctx.cwd ?? undefined,
              reason,
              reviewRejected: true,
              reviewReason: review.reason,
            })
            : false;
          if (ctx.signal?.aborted) throw new Error("The turn was stopped. Nothing was run.");
          if (!(answer === true || answer?.approved === true)) {
            throw new Error(`The sudo command was not run (automated security review: ${review.reason}; user declined).`);
          }
          approvalNote = `user confirmation after automated security review flagged it (${review.reason})`;
        }
      } else {
        const answer = typeof ctx.requestApproval === "function"
          ? await ctx.requestApproval({
            kind: "sudo-command",
            managedAsk: true,
            command,
            cwd: ctx.cwd ?? undefined,
            reason,
          })
          : false;
        if (ctx.signal?.aborted) throw new Error("The turn was stopped. Nothing was run.");
        if (!(answer === true || answer?.approved === true)) {
          throw new Error("The user declined. The sudo command was not run.");
        }
      }

      const result = await sudo.run({ command, cwd: ctx.cwd ?? undefined, timeoutMs: args.timeout_ms, signal: ctx.signal });
      const text = formatResult(result, approvalNote);
      if (result.timedOut || result.aborted || (result.exitCode !== null && result.exitCode !== 0)) {
        return { content: [{ type: "text", text }], isError: true };
      }
      return { content: [{ type: "text", text }] };
    },
  },
];
