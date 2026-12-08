// chat-cowork-1to1-20261126 transcript lane (U-ALL-FIX-1126 Q13: the 3.6556.2 side chat area is retired): the host services
// the Chat side chat needs whichever graph draws it, moved here verbatim from source-chat-side-chat-adapters.jsx so the
// running app (source-chat-side-chat.jsx, the 4.16336.0 graph's adapters) no longer loads the 3.6556.2 output
// (src/generated/chat-side-chat, whose store that module imports). The 3.6556.2 adapter module re-exports these for its
// own (test-only) graph.
//
// Host facts behind these answers: no claude.ai account or organization and no GrowthBook client (E59); the side
// question is asked of the conversation's own core through codeDesktop/sideQuestion, the read-only side question the
// Code side chat already uses (session-command-model.mjs sideQuestionsSupported says where a core serves it).
import { createContext, useCallback, useMemo } from 'react';
import { SHORTCUT_DESCRIPTIONS, shortcutBindings, shortcutMatches, shortcutString } from './chat-side-chat-model.mjs';
import { isMacPlatform } from './pane-keys-model.mjs';
import { t } from '../electron/i18n/index.mjs';

// { enabled }: whether this Chat conversation offers the side chat (p1's `enabled`, see useChatSideChatToggle).
export const ChatSideChatHost = createContext({ enabled: false });

// shared-1 WV (useShortcut): `{ description, shortcutString, matchShortcut, bindings }` for a command of the shortcut
// table, filtered to this platform and the desktop app; a matching repeat is swallowed (`t.repeat ? (t.preventDefault(),
// null)`). The host table holds the one command the side chat asks for (chat-side-chat-model.mjs SHORTCUT_BINDINGS); WV's
// VV (the shortcut analytics) is not sent (D17).
export function useShortcut(commandId, options) {
  const override = options?.override;
  const mac = isMacPlatform();
  const bindings = useMemo(() => override ?? shortcutBindings(commandId, { mac }), [commandId, mac, override]);
  const matchShortcut = useCallback((event) => {
    for (const binding of bindings) if (shortcutMatches(event, binding)) return event.repeat ? (event.preventDefault(), null) : binding;
    return null;
  }, [bindings]);
  const description = SHORTCUT_DESCRIPTIONS[commandId] ? t(SHORTCUT_DESCRIPTIONS[commandId]) : undefined;
  return useMemo(() => ({ description, shortcutString: shortcutString(bindings[0]), matchShortcut, bindings }),
    [description, bindings, matchShortcut]);
}

// The transport SourceChatSideChat registers: { rpc(method, params), subscribe(handler) → unsubscribe }. Split view
// mounts one SourceChatSideChat per Chat pane in one document, so each registers for its conversation; a question goes
// to its own conversation's registration (else the latest), and releasing one pane's leaves the others in place.
const transports = [];
export function setChatSideChatTransport(value, conversationUuid = null) {
  const entry = { value, conversationUuid };
  transports.push(entry);
  return () => { const at = transports.indexOf(entry); if (at >= 0) transports.splice(at, 1); };
}
function transportFor(conversationUuid) {
  for (let i = transports.length - 1; i >= 0; i -= 1) if (transports[i].conversationUuid === conversationUuid) return transports[i].value;
  return transports.at(-1)?.value ?? null;
}

// c9451a5b2 o: POST …/chat_conversations/{id}/side_question with { question, btw_history, parent_message_uuid } and
// text deltas to onDelta until the stream ends (onComplete). Here the conversation's own core answers it:
// codeDesktop/sideQuestion { threadId, question, history, requestId } streams codeDesktop/sideQuestion/delta for that
// request and resolves with the whole answer; btw_history's { question, response } pairs are the bridge's
// { question, answer }. Abort cancels the request (codeDesktop/sideQuestion/cancel). A failure rejects, as the
// original's does, and _1 shows "Something went wrong".
export async function streamChatSideQuestion({ conversationUuid, question, btwHistory = [], signal, onDelta, onComplete }) {
  const host = transportFor(conversationUuid);
  if (!host?.rpc) throw new Error('Side chat is unavailable.');
  if (signal?.aborted) return;
  const requestId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
  const history = (Array.isArray(btwHistory) ? btwHistory : []).map((pair) => ({ question: pair.question, answer: pair.response }));
  let streamed = '';
  const unsubscribe = host.subscribe?.((event) => {
    const params = event?.params;
    if (event?.method !== 'codeDesktop/sideQuestion/delta' || params?.threadId !== conversationUuid || params.requestId !== requestId) return;
    if (typeof params.text !== 'string' || !params.text || signal?.aborted) return;
    streamed += params.text;
    onDelta(params.text);
  });
  const cancel = () => { void Promise.resolve(host.rpc('codeDesktop/sideQuestion/cancel', { requestId })).catch(() => {}); };
  signal?.addEventListener?.('abort', cancel, { once: true });
  try {
    const result = await host.rpc('codeDesktop/sideQuestion', { threadId: conversationUuid, question, history, requestId });
    if (signal?.aborted) return;
    // An unanswered status in the official result shape (3.6556.2 CF `r.status !== "cancelled" && setError`; the Codex
    // /side fork answers not_connected when the core goes away, native-side-chat.cjs): cancelled ends quietly, any other
    // is a failure the panel shows ("Something went wrong").
    if (typeof result?.status === 'string' && result.status !== 'answered') {
      if (result.status === 'cancelled') return;
      throw new Error(`Side question unanswered: ${result.status}`);
    }
    // A core that answers without deltas (or ends with more than it streamed) gives the rest here.
    const text = typeof result?.text === 'string' ? result.text : '';
    if (text.length > streamed.length && text.startsWith(streamed)) onDelta(text.slice(streamed.length));
    onComplete?.();
  } finally {
    signal?.removeEventListener?.('abort', cancel);
    try { unsubscribe?.(); } catch {}
  }
}
