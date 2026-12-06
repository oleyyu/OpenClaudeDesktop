// port-v01 (0.3 → 0.1, code lane): the nested sessions question inside the archive / delete session actions (3.6556.2
// c48ea26ad X / Be, as the 0.3 host's askNestedFamily / nestedSessionsGate / requestSessionDelete). main.jsx creates one
// flow per window and hands it its latest state through `host()`:
//   { connected, sessions, metadata (sessionMetadata), active (state.active), call,
//     ask(request)                               askNestedSessions (source-nested-sessions-confirm.jsx),
//     sessionAction(action, target, payload)     main.jsx sessionAction (a member's own archive / delete),
//     applySidebarState(snapshot), toast(message), formatMessage(descriptor, values) }
//
// nestedSessionsGate(action, target, payload) answers false (called off), "go" (nothing to ask or already settled), or a
// `proceed()` the action runs after its own worktree confirm: "all" archives / deletes every member first (each member
// through its own worktree confirm, which here also covers a delete whose worktree could not be read: 0.1 keeps no merged
// "Couldn’t check…" confirm); "only" moves the detachable children to the top level (main.cjs sidebar-state
// detach-side-session, the local stand-in for the core's btw-session detach). A failed move calls the action off with a
// danger toast.
import { nestedSessionFamily, nestedFamilyAsks, familyWorktreeProbe, singleDeleteStep } from "./nested-sessions-family.mjs";
import { NESTED_SESSIONS_MESSAGES } from "./nested-sessions-model.mjs";
import { sessionArchived } from "./sidebar-model.js";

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
    // X `checkAll: i === "delete" ? () => (d = g(q(e, i))).done : void 0` (q: the nested sessions, then the session).
    const checkAll = action === "delete" ? () => {
      const probe = familyWorktreeProbe([...family.nested, target.id], h.call);
      probes.set(target.id, probe);
      return probe.done;
    } : undefined;
    return h.ask({ action, sessionTitle: target.name || target.title || undefined, nestedCount: family.nested.length,
      // 0.1's archive refuses a running session ("Stop the running task before archiving it."), so a working member is not
      // stopped by "all" as in 0.3: the "still working and stops" line is left out (workingCount 0).
      boundCount: family.boundCount, workingCount: 0, checkAll });
  }

  async function nestedSessionsGate(action, target, payload = {}) {
    if (payload.nestedSettled) return "go";
    const answer = "nestedAnswer" in payload ? payload.nestedAnswer : await askNestedFamily(action, target);
    if (answer === null) return false;
    if (answer === undefined) return "go";
    if (answer === "all") {
      const probe = probes.get(target.id);
      probes.delete(target.id);
      const members = familyNow(target.id, action).nested;
      const proceed = async () => {
        for (const id of members) {
          const member = host().sessions.find((entry) => entry.id === id);
          if (!member || (action === "archive" && sessionArchived(member))) continue;
          const probed = action === "delete" ? probe?.statusFor(id) : undefined;
          if (await host().sessionAction(action, member, { nestedSettled: true, keepView: true, ...(probed ? { probed } : {}) }) === false) return false;
        }
        return true;
      };
      if (action === "delete" && probe) proceed.probed = probe.statusFor(target.id);
      return proceed;
    }
    // X: an archive whose family has nothing to move goes on as if nothing was asked.
    if (action === "archive" && familyNow(target.id, action).detachable.length === 0) return "go";
    return async () => {
      const now = host();
      const detachable = familyNow(target.id, action).detachable;
      if (detachable.length === 0) return true;
      const results = await Promise.allSettled(detachable.map((id) => Promise.resolve().then(() => now.call("sidebar-state", { operation: "detach-side-session", id }))));
      // Each detach answers the sidebar snapshot it saved; the newest revision wins (applySidebarState drops older ones).
      const latest = results.flatMap((result) => result.status === "fulfilled" && result.value && !result.value.detached ? [result.value] : [])
        .sort((a, b) => (b.revision ?? 0) - (a.revision ?? 0))[0];
      if (latest) now.applySidebarState(latest);
      const failed = results.filter((result) => result.status === "rejected").length;
      if (failed > 0) {
        now.toast(now.formatMessage(action === "delete" ? NESTED_SESSIONS_MESSAGES.deleteMoveFailed : NESTED_SESSIONS_MESSAGES.archiveMoveFailed, { count: failed }));
        return false;
      }
      return true;
    };
  }

  /** A single delete from a menu: the nested question first; only when nothing was asked does the Delete session?
   * confirm open (`confirm(target)`), otherwise the delete runs with the answer (`remove(target, payload)`). */
  async function requestSessionDelete(target, { confirm, remove }) {
    const answer = await askNestedFamily("delete", target), step = singleDeleteStep(answer);
    if (step === "cancel") return "cancel";
    if (step === "delete") {
      await remove(target, { nestedAnswer: answer });
      return "delete";
    }
    confirm(target);
    return "confirm";
  }

  return { askNestedFamily, nestedSessionsGate, requestSessionDelete, probeFor: (id) => probes.get(id) };
}
