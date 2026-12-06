// Chat lane (0.3 → 0.1 port): the Chat surface's incognito chats, locally kept Good / Bad ratings for every core, and
// reply versions (Retry → a forked version, Previous / Next version). The logic follows 0.3 (main.jsx w13-chatfn-history
// / w13-chatfn-branches / w13-chatui-message-actions, chat-*-model.mjs) as 0.2 ported it; the controls are 0.1's own:
// the titlebar's ghost ToolButton, the turn footer's stf buttons, the 0.1 greeting and a 2.31226.0 SourceDialog with the
// generated TextArea (as the Projects dialogs use them). main.jsx calls useChatLane once per App and only wires its
// results in.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { incognitoLeft, isIncognitoSession, withIncognito } from '../electron/chat-incognito-model.mjs';
import { useChatBranches, useChatFeedback, turnAttachments, withChatBranchMetadata } from './chat-lane-hooks.mjs';
import { SourceDialog } from './source-dialog.jsx';
import { SourceSettingsButton as Button } from './source-settings-button.jsx';
import { $v as TextArea } from './generated/chat/shared-frame-C_2npUJq.js';
import { Icon } from './icons.jsx';
import { t } from '../electron/i18n/index.mjs';
import './source-chat-lane.css';

export { isIncognitoSession, withIncognito };

/**
 * ctx (from App): mode, side, current, session, sessions, sessionMetadata, items, state, running, sending, loading,
 * connected, historyAt, settingsOpen, splitActiveRef, call, navigate, sessionAction, resend(text, entries) (the version's
 * first turn), setSessionMetadata, setSessions, currentRef, splitStore, forkServed, revertServed, forkParams(),
 * textOf(item), coreRatings (the core keeps its own ratings: the DeepSeek bridge's messageFeedback), notifyError(error),
 * notify(message).
 */
export function useChatLane(ctx) {
  const { mode, side, current, sessionMetadata, historyAt, call } = ctx;
  const chat = mode === 'chat';
  const live = useRef(ctx);
  live.current = ctx;

  // ---- Incognito (0.3 chat-incognito-model.mjs): the New chat page is armed for its history entry; the chat sent from
  // it starts with codeDesktop.incognito, stays out of every list, and is deleted once this window leaves it.
  const [incognitoArm, setIncognitoArm] = useState(null);
  useEffect(() => { if (incognitoArm && (historyAt !== incognitoArm.at || !chat)) setIncognitoArm(null); }, [historyAt, chat, incognitoArm]);
  const incognitoDraft = chat && !current && incognitoArm?.at === historyAt;
  const incognitoSession = chat && isIncognitoSession(current, sessionMetadata);
  const incognitoActive = incognitoDraft || incognitoSession;
  const toggleIncognito = useCallback(() => {
    const c = live.current;
    if (c.mode !== 'chat') return;
    if (!c.current) setIncognitoArm((arm) => arm?.at === c.historyAt ? null : { at: c.historyAt });
    else if (isIncognitoSession(c.current, c.sessionMetadata)) c.navigate(null);
    else { c.navigate(null); setIncognitoArm({ at: c.historyAt + 1 }); }
  }, []);
  // ⇧⌘I (0.3: the official `incognito` shortcut). In Chat it toggles incognito; Code keeps ⇧⌘I for the model menu
  // (main.jsx's chin chord stands down in Chat).
  useEffect(() => {
    if (!chat) return undefined;
    const onKey = (e) => {
      if (e.defaultPrevented || e.isComposing || !e.metaKey || !e.shiftKey || e.altKey || e.ctrlKey || e.code !== 'KeyI') return;
      if (live.current.splitActiveRef && !live.current.splitActiveRef.current) return;
      if (live.current.settingsOpen) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat) toggleIncognito();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [chat, toggleIncognito]);
  const incognitoOpen = useRef(null), incognitoLeaving = useRef(new Set());
  useEffect(() => {
    const c = live.current;
    const shown = chat ? current : null, left = incognitoLeft(incognitoOpen.current, shown, sessionMetadata);
    if (left) incognitoLeaving.current.add(left);
    incognitoOpen.current = isIncognitoSession(shown, sessionMetadata) ? shown : null;
    for (const id of [...incognitoLeaving.current]) {
      // A running chat goes when its turn ends.
      if (c.state?.active?.[id]) continue;
      incognitoLeaving.current.delete(id);
      // Another split side still showing it keeps it; that side deletes it when it leaves.
      if (c.splitStore?.getState?.().sides?.some((other, index) => index !== side && other?.current === id)) continue;
      void c.sessionAction('delete', c.sessions.find((thread) => thread.id === id) ?? { id }).catch(() => {});
    }
  }, [current, chat, sessionMetadata, ctx.state?.active, side]);
  /** startParams.codeDesktop with the incognito mark when the draft is incognito (main strips it before the core). */
  const startDesktop = useCallback((codeDesktop) => withIncognito(codeDesktop, { surface: live.current.mode, incognito: incognitoDraft }), [incognitoDraft]);

  // ---- Good / Bad response kept on this computer (0.3 chat-feedback.mjs), for a Chat whose core keeps none itself.
  const localRatings = chat && !!current && !ctx.coreRatings && !incognitoSession;
  const notifyError = useCallback((error) => live.current.notifyError?.(error), []);
  const feedback = useChatFeedback({ threadId: current, call, enabled: localRatings, onError: notifyError });
  const [feedbackDialog, setFeedbackDialog] = useState(null);
  const rateLocal = useCallback((itemId, rating, pressed) => {
    if (!feedback.rate) return;
    // Pressing the pressed thumb clears it (as the footer's core ratings do); a new rating asks for details first.
    if (pressed === rating) { void feedback.rate(itemId, null).catch(() => {}); return; }
    setFeedbackDialog({ itemId, rating });
  }, [feedback.rate]);
  const submitFeedback = useCallback(async (reason) => {
    const entry = feedbackDialog;
    if (!entry || !feedback.rate) return;
    await feedback.rate(entry.itemId, entry.rating, reason);
    setFeedbackDialog(null);
    live.current.notify?.(t('Feedback sent'));
  }, [feedbackDialog, feedback.rate]);

  // ---- Versions (0.3 chat-branches.mjs): Retry forks before the reply's turn and sends the same prompt there.
  const canBranch = chat && !!current && !incognitoSession && !ctx.running && !ctx.sending && !ctx.loading && !ctx.session?.archived && !!ctx.connected && !!ctx.forkServed;
  // The version opens after the render that holds its metadata: App's navigate picks the surface from sessionMetadata,
  // and a version opened in the same tick would still read it without the new thread (and open it in Code).
  const [showVersion, setShowVersion] = useState(null);
  // A Retry is a fork under the hood: its parent's "Session forked" strip (session-operations.cjs) is not shown.
  const retriedFrom = useRef(new Set());
  const onChange = useCallback(({ metadata, thread, show, from }) => {
    const c = live.current;
    if (from) retriedFrom.current.add(from);
    c.setSessionMetadata((value) => withChatBranchMetadata(value, metadata));
    if (thread?.id) c.setSessions((value) => [thread, ...value.filter((entry) => entry.id !== thread.id)]);
    if (show && show !== c.currentRef.current) setShowVersion(show);
  }, []);
  useEffect(() => {
    if (!showVersion) return;
    setShowVersion(null);
    if (showVersion !== live.current.currentRef.current) live.current.navigate(showVersion);
  }, [showVersion]);
  const forkParams = useCallback(() => live.current.forkParams?.() ?? {}, []);
  const branches = useChatBranches({ threadId: chat ? current : null, call, canBranch, firstTurn: !!ctx.revertServed,
    params: forkParams, onChange, onError: notifyError });
  useEffect(() => {
    const c = live.current;
    const next = branches.pendingFor(current);
    if (!next || c.loading || c.running || c.sending || !c.connected) return;
    branches.clearPending();
    void Promise.resolve(c.resend?.(next.text, next.attachments ?? [])).catch(notifyError);
  }, [branches.pending, current, ctx.loading, ctx.running, ctx.sending, ctx.connected]);

  /** The Chat parts of one turn footer: rating (local), retry, versions; {} off Chat. */
  const footer = (turnId, { imported = false, streaming = false } = {}) => {
    if (!chat || !current || !turnId || imported) return {};
    const items = ctx.items;
    const out = {};
    const replyId = items.findLast?.((row) => row.turnId === turnId && row.type === 'agentMessage')?.id;
    if (localRatings && replyId && feedback.ratings) {
      const value = feedback.ratings[replyId] ?? null;
      out.rating = { value, onRate: (rating) => rateLocal(replyId, rating, value) };
    }
    const turn = branches.forTurn(items, turnId, ctx.textOf, turnAttachments);
    if (turn.onRetry && !streaming) out.retry = { onRetry: () => { retriedFrom.current.add(current); turn.onRetry(); } };
    if (turn.versions && !streaming) out.versions = { ...turn.versions, onStep: (step) => void branches.select(turn.versions, step) };
    return out;
  };

  const dialog = feedbackDialog ? <SourceChatFeedbackDialog rating={feedbackDialog.rating} onSubmit={submitFeedback}
    onClose={() => setFeedbackDialog(null)} /> : null;

  return { incognitoDraft, incognitoSession, incognitoActive, toggleIncognito, startDesktop,
    incognitoButton: chat && (!current || incognitoSession) ? { active: incognitoActive, onToggle: toggleIncognito } : null,
    footer, dialog, branches, hidesForkStatus: (id) => !!id && retriedFrom.current.has(id) };
}

/** The incognito line under the greeting and atop an incognito conversation, in the 0.1 notice look. */
export function SourceIncognitoNotice({ inConversation = false }) {
  return <div className="chat-incognito-notice" role="note" data-chat-incognito={inConversation ? 'conversation' : 'home'}>
    <Icon name="GhostFilled" size={16} />
    <span className="chat-incognito-notice-text">
      <strong>{t('Incognito chat')}</strong>
      <span>{t('Incognito chats stay out of your chat list and are deleted from this computer when you leave them.')}</span>
    </span>
  </div>;
}

/** Good / Bad response details (0.3: shared-6 iT "Please provide details: (optional)"), as a 0.1 SourceDialog. */
export function SourceChatFeedbackDialog({ rating, onSubmit, onClose }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const send = async () => {
    setBusy(true); setError('');
    try { await onSubmit(reason); }
    catch (failure) { setError(failure?.message || String(failure)); setBusy(false); }
  };
  return <SourceDialog title={rating === 'positive' ? t('Good response') : t('Bad response')} density="comfortable" className="chat-feedback-dialog"
    onClose={busy ? undefined : onClose}
    footer={<><Button variant="ghost" disabled={busy} onClick={onClose}>{t('Cancel')}</Button>
      <Button variant="primary" busy={busy} disabled={busy} onClick={() => void send()}>{t('Submit')}</Button></>}>
    <form className="chat-feedback-form flex flex-col gap-sm pt-3" onSubmit={(event) => { event.preventDefault(); void send(); }}>
      <label className="flex flex-col gap-sm text-body">{t('Please provide details: (optional)')}
        <TextArea resize="y" rows={4} autoFocus maxLength={4000} value={reason} disabled={busy} data-chat-feedback-note=""
          placeholder={rating === 'positive' ? t('What was satisfying about this response?') : t('What was unsatisfying about this response?')}
          onChange={(event) => setReason(event.target.value)} /></label>
      <p className="text-sm text-muted">{t('Your feedback stays on this computer.')}</p>
      {error && <p role="alert" className="text-danger text-body">{error}</p>}
    </form>
  </SourceDialog>;
}
