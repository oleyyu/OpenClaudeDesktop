// Chat lane (0.3 → 0.2 port): the renderer side of locally kept Good / Bad ratings and Chat versions. The logic is
// 0.3's (src/source-chat-message-actions.jsx useChatFeedback / useChatBranches / turnAttachments); 0.2 draws the
// buttons in its own turn footer (source-turn-footer.jsx), so this file holds only the hooks, no generated UI.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ratingOfType, retryPrompt, typeOfRating } from '../electron/chat-feedback-model.mjs';
import { applyMetadataPatch, normalizeGroups, turnIndexIn, versionsAt } from '../electron/chat-branches-model.mjs';
import { userMessageContent } from './composer-attachments-model.mjs';

/**
 * A chat's locally kept ratings ("chat-feedback" host call, electron/chat-feedback.mjs), as the 0.2 footer reads them:
 * ratings[itemId] = 'positive' | 'negative'. rate(itemId, rating, reason?) stores it, rate(itemId, null) clears it.
 * Only for a conversation whose core keeps no ratings of its own (`enabled`).
 */
export function useChatFeedback({ threadId, call, enabled = true, onError }) {
  const [state, setState] = useState({ threadId: null, feedback: null });
  const active = enabled && !!threadId && typeof call === 'function';
  useEffect(() => {
    if (!active) return undefined;
    let live = true;
    call('chat-feedback', { operation: 'list', threadId }).then((result) => {
      if (live) setState({ threadId, feedback: result?.data ?? {} });
    }, () => { if (live) setState({ threadId, feedback: {} }); });
    return () => { live = false; };
  }, [active, threadId, call]);
  const feedback = active && state.threadId === threadId ? state.feedback : null;
  const ratings = useMemo(() => Object.fromEntries(Object.entries(feedback ?? {}).map(([id, entry]) => [id, ratingOfType(entry?.type)]).filter(([, value]) => value)), [feedback]);
  const rate = useCallback((itemId, rating, reason) => {
    if (!active || !itemId) return Promise.resolve(null);
    const type = typeOfRating(rating);
    const params = type ? { operation: 'put', threadId, itemId, type, ...(typeof reason === 'string' && reason.trim() ? { reason } : {}) }
      : { operation: 'delete', threadId, itemId };
    return call('chat-feedback', params).then((result) => {
      setState((current) => current.threadId === threadId ? { threadId, feedback: result?.data ?? current.feedback } : current);
      return result;
    }, (error) => { onError?.(error); throw error; });
  }, [active, threadId, call, onError]);
  return { ratings: active ? ratings : null, rate: active ? rate : null };
}

/**
 * This chat's versions (electron/chat-branches.mjs through the "chat-branches" host call), 0.3's useChatBranches.
 *   canBranch   the core forks at a turn and the chat is idle, live and not archived; firstTurn: it also reverts.
 *   params()    the fork's { permission, expected, afterPlan } as the sidebar Fork sends them.
 *   onChange({ metadata, thread, show })  apply the sessionMetadata patch, add the version's thread, open `show`.
 * retry(turnId, prompt) makes a version of the turn and leaves the prompt pending for that thread (pendingFor /
 * clearPending: the host sends it once the version is open); select(versions, ±1) opens the previous / next version.
 */
export function useChatBranches({ threadId, call, canBranch = false, firstTurn = false, params = () => ({}), onChange, onError }) {
  const [state, setState] = useState({ threadId: null, group: null, turnIds: null });
  const [pending, setPending] = useState(null);
  const pruned = useRef(false);
  useEffect(() => {
    if (!threadId || typeof call !== 'function') return undefined;
    let live = true;
    const list = () => call('chat-branches', { operation: 'list', threadId }).then((result) => {
      if (live) setState({ threadId, group: result?.group ?? null, turnIds: Array.isArray(result?.turnIds) ? result.turnIds : null });
    }, () => { if (live) setState({ threadId, group: null, turnIds: null }); });
    // Once per window: a deleted conversation's other versions go with it (the service's prune).
    if (!pruned.current) { pruned.current = true; void call('chat-branches', { operation: 'prune' }).catch(() => {}).finally(list); }
    else void list();
    return () => { live = false; };
  }, [threadId, call]);
  const group = state.threadId === threadId ? state.group : null;
  const turnIds = state.threadId === threadId ? state.turnIds : null;
  const groups = useMemo(() => normalizeGroups(group ? { [group.root]: group } : {}), [group]);
  const versionsFor = useCallback((index, sender = 'assistant') => threadId ? versionsAt(groups, threadId, index, { sender }) : null, [groups, threadId]);
  const canRetry = useCallback((index) => !!threadId && canBranch && Number.isInteger(index) && (index > 0 || (index === 0 && firstTurn)),
    [threadId, canBranch, firstTurn]);
  const retry = useCallback((turnId, prompt, { kind, attachments = null } = {}) => {
    if (!threadId || !turnId || typeof prompt !== 'string' || !prompt.trim()) return Promise.resolve(null);
    return call('chat-branches', { operation: 'create-variant', threadId, turnId, ...(kind === 'edit' ? { kind } : {}), ...params() }).then((result) => {
      const id = result?.thread?.id;
      if (!id) return null;
      setState({ threadId: id, group: result.group ?? null, turnIds: null });
      setPending({ threadId: id, text: prompt, attachments });
      onChange?.({ metadata: result.metadata, thread: result.thread, show: id, from: threadId });
      return result;
    }, (error) => { onError?.(error); return null; });
  }, [threadId, call, params, onChange, onError]);
  const select = useCallback((versions, step) => {
    const target = versions && (step < 0 ? versions.previous : versions.next);
    if (!threadId || !target) return Promise.resolve(null);
    return call('chat-branches', { operation: 'select', threadId: target }).then((result) => {
      setState({ threadId: target, group: result?.group ?? null, turnIds: null });
      onChange?.({ metadata: result?.metadata, show: target });
      return result;
    }, (error) => { onError?.(error); return null; });
  }, [threadId, call, onChange, onError]);
  /** One reply's part: its versions and, where a version can be made, Retry. */
  const forTurn = (items, turnId, textOf, attachmentsOf = turnAttachments) => {
    const index = turnIndexIn(turnIds, items, turnId);
    const prompt = canRetry(index) ? retryPrompt(items, turnId, textOf) : null;
    return { versions: versionsFor(index), onRetry: prompt ? () => void retry(turnId, prompt, { attachments: attachmentsOf?.(items, turnId) ?? null }) : null };
  };
  const pendingFor = useCallback((id) => pending && pending.threadId === id ? pending : null, [pending]);
  const clearPending = useCallback(() => setPending(null), []);
  return { group, versionsFor, canRetry, retry, select, forTurn, pending, pendingFor, clearPending };
}

/** The turn's prompt files and images as ready composer entries, so a Retry sends them again with the text. */
export function turnAttachments(items, turnId) {
  const user = Array.isArray(items) && turnId ? items.find((item) => item?.turnId === turnId && item.type === 'userMessage') : null;
  const entries = [];
  for (const part of userMessageContent(user?.content || [])) {
    if (typeof part?.path !== 'string' || !part.path) continue;
    const name = part.name || part.path.split(/[\\/]/).pop();
    const kind = part.type === 'localImage' || part.type === 'image' ? 'image' : part.type === 'mention' ? 'file' : null;
    if (kind) entries.push({ id: `resend:${turnId}:${entries.length}`, kind, status: 'ready', path: part.path, name });
  }
  return entries;
}

/** sessionMetadata after a "chat-branches" result. */
export const withChatBranchMetadata = applyMetadataPatch;
