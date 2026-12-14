// chat-conversation r3-02: the end of a Chat conversation, as ca2ef848d ele draws it on a plain chat route (not a local
// session: le = false, so no working row, no status-line marks; turnStatusOwnsSpark is unlisted in host-growthbook, so
// _e = We = false and the footer spark shows):
//   f("div", { ref: a, "data-paints-nothing": ut, className: dt, children: [ft, yt, bt, xt] })     // ft / bt / xt: null here
//   yt = f("div", { ref: Xe, "data-testid": "chat-footer-row", className: gt, children: [_t, vt] })
//   gt = l(pt, "ms-[calc(var(--msg-text-inset,0.5rem)_-_0.25rem)] items-center transition-transform duration-300 ease-out", mt, ht)
//        pt "flex" (rt: Te is false off a local session), mt "mt-6" (et: no status row), ht "-translate-y-[1.625rem]" while
//        streaming (Ge = t && !q; q, lastReplyAtRest, is not passed by the Chat page)
//   _t = st("chat-footer-spark", Ye ? "idle" : ue, …) → Zce (generated ChatFooterSpark) with footerDots He = false
//        (Te false, ze false without _e), so it draws W$ in avatarState ue (shared-153 cW over lse's reading of the reply:
//        "thinking" before the reply has content, "shimmer" while a tool runs, "writing" while it streams, else "idle").
// The host's error card, retry status and reconnect line stay where the host draws them (main.jsx); vt (Dce / Vce) has
// nothing to show for a local chat.
// chat-conversation r4-03: once the streaming reply has content the spark leaves the footer for the live row, as ele:
//   Ke = the last assistant row's anchor (Zle's setSparkRowAnchor: `div.absolute.left-0.top-0.size-0
//        [data-testid=chat-live-row-spark-anchor]`, drawn after the last row while it is the assistant's and may stream)
//   qe = Ke !== null && t && !Y && …   (t isStreaming, Y isLoadingBeforeStream: the reply has no content yet; the other
//        terms are session / error / status-line states a local chat does not have)
//   Ye = qe && useDeferredValue(qe);  lt = ct || Ye || We;  dt = … lt ? "invisible" : …;  "data-paints-nothing": lt ? "" : void 0
//   xt = Ye && Ke && u(dB, { anchor: Ke, footerRowRef: Xe, getScrollElement: B, lifted: Ge, children: st("chat-live-row-spark", ue) })
// and the footer's own spark is `st("chat-footer-spark", Ye ? "idle" : ue, …)`. dB is the generated ChatLiveRowSpark.
import React, { createContext, useContext, useDeferredValue, useRef } from 'react';
import { t } from '../electron/i18n/index.mjs';
import { ChatFooterSpark, ChatLiveRowSpark } from './generated/chat-messages-v4/index.mjs';

/** The transcript's live-row spark scope: { anchor, setAnchor, responding, getScrollElement } (source-transcript.jsx), or null. */
export const ChatLiveSparkScope = createContext(null);
export const CHAT_LIVE_SPARK_ANCHOR_CLASS = 'absolute left-0 top-0 size-0';

export const CHAT_FOOTER_ROW_CLASS = 'flex ms-[calc(var(--msg-text-inset,0.5rem)_-_0.25rem)] items-center transition-transform duration-300 ease-out mt-6';
const TOOL_ITEMS = new Set(['commandExecution', 'webSearch', 'mcpToolCall', 'dynamicToolCall', 'fileChange', 'collabAgentToolCall', 'imageGeneration']);

/** shared-153 cW over the running turn's rows: the spark's avatar state. */
export function chatFooterAvatarState({ working = false, turnId = null, items = null } = {}) {
  if (!working) return 'idle';
  const rows = (items || []).filter((row) => row?.turnId === turnId && row.type !== 'userMessage');
  if (rows.length === 0) return 'thinking';
  const last = rows.at(-1);
  if (TOOL_ITEMS.has(last.type) && last.status !== 'completed' && last.status !== 'failed') return 'shimmer';
  return 'writing';
}

export function SourceChatFooter({ avatarState = 'idle', isStreaming = false, status = null, modelThinking = false }) {
  if (modelThinking) avatarState = 'thinking';
  const scope = useContext(ChatLiveSparkScope);
  const footerRow = useRef(null);
  const anchor = scope?.anchor ?? null;
  const live = anchor !== null && !!isStreaming && avatarState !== 'thinking';
  const settled = useDeferredValue(live);
  const onLiveRow = live && settled;
  const spark = (testId, state) => <ChatFooterSpark testId={testId} hidden={false} collapsed={false} atWorkingRow={false} avatarState={state}
    footerDots={false} isCompacting={false} isStreaming={!!isStreaming} />;
  return <div data-transcript-status={status ?? undefined} data-paints-nothing={onLiveRow ? '' : undefined} className={onLiveRow ? 'invisible' : undefined}>
    <div ref={footerRow} data-testid="chat-footer-row" className={`${CHAT_FOOTER_ROW_CLASS}${isStreaming ? ' -translate-y-[1.625rem]' : ''}`}>
      {spark('chat-footer-spark', onLiveRow ? 'idle' : avatarState)}
      {modelThinking && <span className="ms-xs text-secondary source-shimmer" role="status">{t('Thinking…')}</span>}
    </div>
    {onLiveRow && anchor && <ChatLiveRowSpark anchor={anchor} footerRowRef={footerRow} getScrollElement={scope.getScrollElement} lifted={!!isStreaming}>
      {spark('chat-live-row-spark', avatarState)}
    </ChatLiveRowSpark>}
  </div>;
}
