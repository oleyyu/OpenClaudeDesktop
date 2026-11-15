// 0.3 → 0.2 port: the nested sessions question inside the archive / delete session actions (3.6556.2 c48ea26ad X / Be,
// moved from 0.3 main.jsx askNestedFamily / nestedSessionsGate / requestSessionDelete). main.jsx creates one flow per
// window and hands it its latest state through `host()`:
//   { connected        the core keeps /btw child sessions (capabilities.btwChildSessions) and is connected,
//     sessions, metadata, active (state.active), call, expected() ({connectionId, connectionEpoch}),
//     ask(request)     askNestedSessions (source-nested-sessions-confirm.jsx),
//     sessionWorktree(action, target, payload)   the worktree confirm gate,
//     sessionAction(action, target, payload)     main.jsx sessionAction (a member's own archive / delete),
//     confirmCouldntCheck(titles, count), applyMetadata(entries), toast(message), formatMessage(descriptor, values), t }
//
// nestedSessionsGate(action, target, payload) answers false (called off), "go" (nothing to ask or already settled), or a
// `proceed()` the action runs after its own confirm: "all" archives / deletes every confirmed member first; "only" moves
// the detachable children to the top level (btw-session detach). A failed move calls the action off with a danger toast.
import { nestedSessionFamily, nestedFamilyAsks, familyWorktreeProbe, familyUnknownRead, singleDeleteStep } from "./sidebar-bulk-model.mjs";
import { NESTED_SESSIONS_MESSAGES } from "./nested-sessions-model.mjs";

export function createNestedSessionsFlow(host) {
  const probes = new Map();
  const familyNow = (id, action) => {
    const h = host();
    return nestedSessionFamily(id, action, { sessions: h.sessions, metadata: h.metadata, isWorking: (member) => !!h.active?.[member] });
  };

  /** c48ea26ad X's question: undefined (nothing to ask), null (called off), "only" or "all". */
  async function askNestedFamily(action, target) {
    const h = host();
    if (!h.connected) return undefined;
    const family = familyNow(target.id, action);
    if (!nestedFamilyAsks(family, action)) return undefined;
    probes.delete(target.id);
    // c48ea26ad X `checkAll: i === "delete" ? () => (d = g(q(e, i))).done : void 0` (q: the nested sessions, then the session).
    const checkAll = action === "delete" ? () => {
      const probe = familyWorktreeProbe([...family.nested, target.id], h.call);
      probes.set(target.id, probe);
      return probe.done;
    } : undefined;
    return h.ask({ action, sessionTitle: target.name || undefined, nestedCount: family.nested.length,
      boundCount: family.boundCount, workingCount: family.workingCount, checkAll });
  }

  async function nestedSessionsGate(action, target, payload = {}) {
    if (payload.nestedSettled) return "go";
    const answer = "nestedAnswer" in payload ? payload.nestedAnswer : await askNestedFamily(action, target);
    if (answer === null) return false;
    if (answer === undefined) return "go";
    const h = host();
    if (answer === "all") {
      const confirmed = [], probe = probes.get(target.id);
      probes.delete(target.id);
      // c48ea26ad Be (delete only): each member's confirm asks only about uncommitted changes; the members whose worktree
      // could not be read go into one "Couldn’t check…" confirm, whose cancel calls the whole delete off.
      const merge = action === "delete", unknown = [];
      const check = async (member, probed) => {
        if (!merge) return h.sessionWorktree(action, member, probed ? { probed } : {});
        const status = await Promise.resolve(probed ?? h.call("worktree-status", { threadId: member.id })).catch(() => null);
        if (familyUnknownRead(status)) unknown.push(member);
        return h.sessionWorktree(action, member, { probed: Promise.resolve(status), mergeUnknown: true });
      };
      const members = familyNow(target.id, action).nested;
      for (const id of members) {
        const member = host().sessions.find((entry) => entry.id === id);
        if (!member || (action === "archive" && member.archived === true)) continue;
        const worktree = await check(member, action === "delete" ? probe?.statusFor(id) : undefined);
        if (worktree === false) return false;
        confirmed.push([member, worktree]);
      }
      const targetWorktree = merge ? await check(target, payload.probed ?? probe?.statusFor(target.id)) : undefined;
      if (targetWorktree === false) return false;
      if (unknown.length && !await h.confirmCouldntCheck(unknown.map((member) => member.name?.trim() || h.t("A session")), members.length + 1)) return false;
      const proceed = async () => {
        for (const [member, worktree] of confirmed)
          if (await host().sessionAction(action, member, { nestedSettled: true, keepView: true, worktreeChecked: true, worktree }) === false) return false;
        return true;
      };
      if (merge) proceed.worktree = targetWorktree;
      return proceed;
    }
    // X: an archive whose family has nothing to move goes on as if nothing was asked.
    if (action === "archive" && familyNow(target.id, action).detachable.length === 0) return "go";
    return async () => {
      const now = host();
      const detachable = familyNow(target.id, action).detachable;
      if (detachable.length === 0) return true;
      const expected = now.expected();
      const results = await Promise.allSettled(detachable.map((id) => Promise.resolve().then(() => now.call("btw-session", { op: "detach", sessionId: id, expected }))
        .then((result) => { if (result?.status === "disabled") throw new Error(result.reason); return result; })));
      const moved = results.flatMap((result, index) => result.status === "fulfilled" && result.value?.sessionMetadata ? [[detachable[index], result.value.sessionMetadata]] : []);
      if (moved.length) now.applyMetadata(Object.fromEntries(moved));
      const failed = results.filter((result) => result.status === "rejected").length;
      if (failed > 0) {
        now.toast(now.formatMessage(action === "delete" ? NESTED_SESSIONS_MESSAGES.deleteMoveFailed : NESTED_SESSIONS_MESSAGES.archiveMoveFailed, { count: failed }));
        return false;
      }
      return true;
    };
  }

  /** A single delete from a menu: the nested question first; only when nothing was asked does the Delete session?
   * confirm open (`confirm(target, answer)`), otherwise the delete runs with the answer (`remove(target, payload)`). */
  async function requestSessionDelete(target, { confirm, remove }) {
    const answer = await askNestedFamily("delete", target), step = singleDeleteStep(answer);
    if (step === "cancel") return "cancel";
    if (step === "delete") {
      const probed = answer === "all" ? probes.get(target.id)?.statusFor(target.id) : undefined;
      await remove(target, { nestedAnswer: answer, ...(probed ? { probed } : {}) });
      return "delete";
    }
    confirm(target);
    return "confirm";
  }

  /** The nested sessions the bulk flow asks about (c39a247c4 nestedSessionsToAsk), or null. */
  function nestedSessionsToAsk(id, action) {
    if (!host().connected) return null;
    const family = familyNow(id, action);
    return nestedFamilyAsks(family, action) ? { nested: family.nested, canStay: family.canStay } : null;
  }

  return { askNestedFamily, nestedSessionsGate, requestSessionDelete, nestedSessionsToAsk, probeFor: (id) => probes.get(id) };
}
