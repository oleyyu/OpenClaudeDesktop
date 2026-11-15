// Ported from 0.3 (electron/chat-history.mjs, w13-chatfn-history), trimmed to what 0.2 keeps beside a chat's thread:
// its locally kept Good / Bad ratings (chat-feedback.mjs) and its other versions (chat-branches.mjs). 0.2 has no chat
// artifacts store, history index, memory switch or chat tool switches, so the cascade has no such steps.
//
// cascade(threadId): after the app's own thread/delete (main.cjs requestRpc) the chat's ratings go and, when it was the
// version a branched conversation showed, the other versions too (prune deletes them through the same thread/delete,
// so it is started, not awaited). Every step is best effort: a failure is logged and never fails the delete.
// sweepIncognito(): incognito chats a crash or a quit left behind are deleted once the core is connected; the chats
// started in this run (noteLive) stay until their window leaves them.
// windowClosed(window, isShown): a closed window never gets to delete its incognito chat itself, so main deletes every
// incognito chat of this run no remaining window shows, unless another still-open window started it.
// quit(): every incognito chat of this run is deleted while the core still runs, within a time budget.

import { incognitoLeftovers, isIncognitoSession } from './chat-incognito-model.mjs';

export function createChatHistory({ getConfig, feedback = async () => null, branches = async () => null, deleteThread = null,
  connected = () => true, log = () => {} }) {
  const live = new Set(), owners = new Map();
  const step = async (name, run) => { try { await run(); } catch (error) { log(`chat-history: ${name} failed`, error); } };

  async function cascade(threadId) {
    if (typeof threadId !== 'string' || !threadId) return;
    live.delete(threadId); owners.delete(threadId);
    await step('feedback', async () => (await feedback())?.forget(threadId));
    void step('versions', async () => (await branches())?.run({ operation: 'prune' }));
  }

  function noteLive(threadId, owner = null) {
    if (typeof threadId !== 'string' || !threadId) return;
    live.add(threadId);
    owners.set(threadId, owner ?? null);
  }

  async function windowClosed(window, isShown = () => false) {
    const deleted = [], failed = [];
    if (!deleteThread) return { deleted, failed };
    const metadata = getConfig()?.sessionMetadata;
    for (const id of [...live]) {
      const owner = owners.get(id) ?? null;
      const ownerOpen = owner && owner !== window && !(typeof owner.isDestroyed === 'function' && owner.isDestroyed());
      if (ownerOpen || !isIncognitoSession(id, metadata)) continue;
      let shown = false;
      try { shown = isShown(id) === true; } catch { shown = false; }
      if (shown) continue;
      try { await deleteThread(id); deleted.push(id); }
      catch (error) { failed.push(id); log('chat-history: incognito delete on window close failed', error); }
      live.delete(id); owners.delete(id);
    }
    return { deleted, failed };
  }

  async function quit({ budgetMs = 1500, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
    const deleted = [], failed = [];
    if (!deleteThread) return { deleted, failed };
    const metadata = getConfig()?.sessionMetadata;
    const ids = [...live].filter(id => isIncognitoSession(id, metadata));
    if (!ids.length) return { deleted, failed };
    let timer = null;
    const all = Promise.all(ids.map(async (id) => {
      try { await deleteThread(id); deleted.push(id); live.delete(id); owners.delete(id); }
      catch (error) { failed.push(id); log('chat-history: incognito delete on quit failed', error); }
    }));
    await Promise.race([all, new Promise((resolve) => { timer = setTimer(resolve, budgetMs); timer?.unref?.(); })]);
    if (timer) clearTimer(timer);
    return { deleted: [...deleted], failed: [...failed, ...ids.filter(id => !deleted.includes(id) && !failed.includes(id))] };
  }

  async function sweepIncognito() {
    const deleted = [], failed = [];
    if (!deleteThread) return { deleted, failed };
    for (const id of incognitoLeftovers(getConfig(), live)) {
      try { await deleteThread(id); deleted.push(id); } catch (error) { failed.push(id); log('chat-history: incognito sweep failed', error); }
    }
    return { deleted, failed };
  }

  function startSweep({ delayMs = 10_000, intervalMs = 30_000, attempts = 20, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
    let timer = null, left = attempts, stopped = false;
    const tick = async () => {
      timer = null;
      if (stopped) return;
      if (!connected()) { if (--left > 0) arm(intervalMs); return; }
      if (!incognitoLeftovers(getConfig(), live).length) return;
      const { failed } = await sweepIncognito();
      if (failed.length && --left > 0) arm(intervalMs);
    };
    const arm = (ms) => { timer = setTimer(() => { void tick(); }, ms); timer?.unref?.(); };
    arm(delayMs);
    return () => { stopped = true; if (timer) clearTimer(timer); };
  }

  return { cascade, noteLive, windowClosed, quit, sweepIncognito, startSweep, live };
}
