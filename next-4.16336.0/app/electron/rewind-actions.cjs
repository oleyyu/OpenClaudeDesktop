// The Code rewind in main (official 18.57950.2 ce21b32e2 rewindSession / undoRewind, c1c1ec7b9 zI confirm): what a
// rewind of a session can do on its core (plan), the rewind itself (conversation, code, or both; held for Undo rewind
// where it can be), and Undo rewind.
//
// Per core (capabilities from the core's initialize answer):
//   conversation   every core that serves thread/revert with paginated history (Codex, the DeepSeek Harness, OpenCode)
//   undo           the conversation half is held in main (rewind-undo.cjs) until the next message: the same cores
//   code only      capabilities.rewindCodeOnly: codeDesktop/thread/restoreFiles (OpenCode 2.x, the bridge's
//                  v2/restore-files.js). A core with only capabilities.rewindFiles restores the code together with the
//                  conversation in one thread/revert, which can't be held, so that rewind can't be undone.
// Side chats (btw-sessions.cjs): a /btw child shares its parent's folder, so it never restores code (official Iy
// sideChat); a rewind that would restore code while one of the session's side chats is working is refused (official $V).
const { isBtwChild, liveSideSessionsOf } = require("./btw-sessions.cjs");
const { rawRequest } = require("./rewind-undo.cjs");

const capabilitiesOf = (owner) => owner?.serverInfo?.capabilities ?? {};
const unsupported = (error) => Number(error?.code) === -32601 || /not supported yet|method not found/i.test(error?.message ?? "");

/**
 * @param {object} deps
 * @param {() => object} deps.getClient
 * @param {() => object} deps.getConfig
 * @param {ReturnType<import('./rewind-undo.cjs').createRewindUndo>} deps.undo
 * @param {(threadId: string) => () => void} deps.reserveMessage
 * @param {(threadId: string) => boolean} deps.working  a turn of the session runs
 * @param {(threadId: string) => void} [deps.onReverted]
 */
function createRewindActions({ getClient, getConfig, undo, reserveMessage, working, onReverted = () => {} }) {
  function bind(p) {
    const owner = getClient(), connection = owner?.connection;
    const matches = () => owner === getClient() && connection && !connection.closed && connection.approvalConnectionId === p?.expected?.connectionId && connection.approvalConnectionEpoch === p?.expected?.connectionEpoch;
    if (!matches() || !getConfig().threadIds?.includes?.(p?.threadId) || typeof p?.beforeTurnId !== "string" || !p.beforeTurnId) throw new Error("This session changed. Reopen it before rewinding.");
    const raw = rawRequest(owner);
    return { owner, connection, matches, request: (method, params, timeout = 120000) => raw(method, params, timeout, connection) };
  }
  /** Background terminals keep running after a rewind, and a finished one starts a turn with the whole conversation. */
  async function backgroundWork(request, threadId) {
    try {
      const result = await request("thread/backgroundTerminals/list", { threadId, limit: 100 });
      return !Array.isArray(result?.data) || !!result.nextCursor || result.data.some((entry) => !["completed", "exited"].includes(entry?.status));
    } catch (error) { return !unsupported(error); }
  }
  /** Why the code can't be restored in this session (official Iy) or a side chat is working (official $V), else null. */
  function sideChat(threadId) {
    const config = getConfig();
    if (isBtwChild(config.sessionMetadata?.[threadId])) return { reason: "sideChat" };
    const busy = liveSideSessionsOf(config, threadId).find((id) => working(id));
    if (busy) return { reason: "sideChatWorking", title: config.threadMetadata?.[busy]?.name ?? null };
    return null;
  }
  async function history(owner, request, threadId) {
    const response = await request("thread/read", { threadId, includeTurns: false });
    if (response?.thread?.historyMode !== "paginated") throw new Error("Rewind is not available for legacy sessions.");
  }

  return {
    /**
     * What the confirm offers: {codeOnly, rewindFiles, undo, files (absolute paths, or null: unknown), codeOff
     * ('sideChat'|null), sideChatWorking ({title}|null)}.
     */
    async plan(p) {
      const { owner, request } = bind(p);
      const caps = capabilitiesOf(owner);
      const side = sideChat(p.threadId);
      const codeOff = side?.reason === "sideChat" ? "sideChat" : null;
      let files = null;
      if (caps.rewindCodeOnly === true && !codeOff) {
        try { files = (await request("codeDesktop/thread/restoreFiles", { threadId: p.threadId, beforeTurnId: p.beforeTurnId, dryRun: true }))?.files ?? null; }
        catch { files = null; }
      }
      const undoable = !(await backgroundWork(request, p.threadId));
      return {
        codeOnly: caps.rewindCodeOnly === true && !codeOff,
        rewindFiles: (caps.rewindCodeOnly === true || caps.rewindFiles === true) && !codeOff,
        undo: undoable,
        files: Array.isArray(files) ? files.filter((file) => typeof file === "string") : null,
        codeOff,
        sideChatWorking: side?.reason === "sideChatWorking" ? { title: side.title } : null,
      };
    },

    /**
     * The rewind. p: {threadId, beforeTurnId, expected, restore: 'both'|'conversation'|'code' (restoreFiles: true is
     * 'both'), undoable, expectedFiles, text}. Answers:
     *   {status: 'done', restore, held, files}                   held: the Undo rewind record, or null (can't be undone)
     *   {status: 'refused', reason: 'newFiles', files}           nothing was rewound; the new files first
     *   {status: 'refused', reason: 'sideChat'|'sideChatWorking', title}
     *   {status: 'failed', tried: 'code'|'both'}                 the code couldn't be restored; nothing was rewound
     *   {status: 'partial', reason: 'conversationFailed'}        the code was restored, the conversation wasn't
     */
    async rewind(p) {
      const restore = p.restore === "code" || p.restore === "conversation" || p.restore === "both" ? p.restore : p.restoreFiles === true ? "both" : "conversation";
      const { owner, matches, request } = bind(p);
      const caps = capabilitiesOf(owner);
      const release = reserveMessage(p.threadId);
      try {
        await history(owner, request, p.threadId);
        if (!matches()) throw new Error("Connection changed before rewind.");
        const code = restore !== "conversation";
        if (code) {
          const side = sideChat(p.threadId);
          if (side) return { status: "refused", ...side };
          if (caps.rewindCodeOnly !== true && !(restore === "both" && caps.rewindFiles === true)) throw new Error("This session can’t restore code.");
        }
        let files = [];
        if (code && caps.rewindCodeOnly === true) {
          let result;
          try {
            result = await request("codeDesktop/thread/restoreFiles", { threadId: p.threadId, beforeTurnId: p.beforeTurnId,
              ...(Array.isArray(p.expectedFiles) ? { expectedFiles: p.expectedFiles.filter((file) => typeof file === "string") } : {}) }, 600000);
          } catch { return { status: "failed", tried: restore }; }
          if (result?.refused === "newFiles") return { status: "refused", reason: "newFiles", files: Array.isArray(result.files) ? result.files : [] };
          files = Array.isArray(result?.files) ? result.files : [];
          if (restore === "code") return { status: "done", restore, held: undo.get(p.threadId), files };
        }
        if (!matches()) return code ? { status: "partial", reason: "conversationFailed" } : (() => { throw new Error("Connection changed before rewind."); })();
        // The conversation: held for Undo rewind, or sent now (an atomic code + conversation revert, background work,
        // or a resend that sends its own message right after).
        const atomic = restore === "both" && caps.rewindCodeOnly !== true;
        const hold = p.undoable === true && !atomic && !(await backgroundWork(request, p.threadId));
        try {
          if (hold) {
            const held = await undo.hold(request, p.threadId, p.beforeTurnId, { text: p.text });
            return { status: "done", restore, held, files };
          }
          // A hold of this session from an earlier rewind goes first (owner.request: rewind-undo's commit).
          await owner.request("thread/revert", { threadId: p.threadId, beforeTurnId: p.beforeTurnId, ...(atomic ? { codeDesktop: { restoreFiles: true } } : {}) });
          onReverted(p.threadId);
          return { status: "done", restore, held: null, files };
        } catch (error) {
          if (code && !atomic) return { status: "partial", reason: "conversationFailed", message: error?.message ?? String(error) };
          throw error;
        }
      } finally { release(); }
    },

    /** Undo rewind: {outcome: 'undone'|'sent'|'gone', text?}. */
    async undoRewind(p) {
      const owner = getClient(), connection = owner?.connection;
      if (!connection || connection.closed || connection.approvalConnectionId !== p?.expected?.connectionId || connection.approvalConnectionEpoch !== p?.expected?.connectionEpoch) throw new Error("This session changed. Reopen it before rewinding.");
      if (working(p.threadId)) return { outcome: "busy" };
      const raw = rawRequest(owner);
      return undo.undo((method, params) => raw(method, params, 120000, connection), p.threadId);
    },

    list: () => undo.list(),
  };
}

module.exports = { createRewindActions };
