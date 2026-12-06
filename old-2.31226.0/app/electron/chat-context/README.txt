Chat context contributors (electron/chat-context.mjs reads every *.mjs file here, in file-name order).

The official Chat gets memory, project knowledge and the conversation's tool switches from claude.ai when it
completes a message. OpenClaude Desktop adds the local equivalents here, when main decorates a Chat or Cowork
session's thread/start or thread/resume (main.cjs requestRpc / requestCowork, right after applyProjectContext).
A Code session is never decorated.

A contributor file exports:

  export const id = "memory";            // unique, lowercase letters, digits and "-"; blocks are joined in id order
  export const surfaces = ["chat"];      // "chat" and/or "cowork"
  export async function apply({ config, method, params, surface, project, threadId, dataDir }) {
    // method: "thread/start" | "thread/resume"; params: a copy of the request (changing it has no effect);
    // project: the local project the session belongs to, or null; threadId: null on thread/start.
    return "Developer instructions to add";                          // or
    return { instructions: "…", config: { "some.key": "value" } };   // or null for nothing
  }

Only additions: the instructions are appended to params.developerInstructions (MAX_BLOCK_CHARS per contributor,
MAX_TOTAL_CHARS for all of them, longer text is cut), and config keys are added to params.config without replacing a
key the request (or an earlier contributor) already has. A contributor that throws is skipped; the message still goes.

Agent tools for one surface only: 0.1's agent-tools-host.cjs does not read a module's `surfaces`; main.cjs lists the
past-chat tools (agent-tools/past-chats.mjs) to a Chat session's server only (isToolListed, agentToolSurfaces).
(Ported to 0.1 from 0.3, port-v01-shell; only the memory contributor is here.)
