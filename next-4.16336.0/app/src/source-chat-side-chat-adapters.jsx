// Local services for the 3.6556.2 Chat side chat scripts/extract-chat-side-chat.mjs emits (src/generated/chat-side-chat,
// ca2ef848d T1; w13-close-chat-sidechat, E63 chatfn-branches-09). Each export replaces one original declaration, which
// the extractor feature-checks. SourceChatSideChat (source-chat-side-chat.jsx) provides ChatSideChatHost and the
// transport around the generated panel.
//
// Host facts behind these answers: no claude.ai account or organization and no GrowthBook client (E59); the side
// question is asked of the conversation's own core through codeDesktop/sideQuestion, the read-only side question the
// Code side chat already uses (session-command-model.mjs sideQuestionsSupported says where a core serves it).
// Retired from the running app (chat-cowork-1to1-20261126, U-ALL-FIX-1126 Q13): only the 3.6556.2 graph's own tests load
// this module now. The shared host services live in source-chat-side-chat-host.jsx and are re-exported here.
import { useCallback, useContext, useEffect, useMemo } from 'react';
import { chatSideChatStore, useChatSideChatOpen } from './generated/chat-side-chat/side-chat-store.mjs';
import { ChatSideChatHost, useShortcut } from './source-chat-side-chat-host.jsx';
export { ChatSideChatHost, useShortcut, setChatSideChatTransport, streamChatSideQuestion } from './source-chat-side-chat-host.jsx';


// ca2ef848d p1: `{ enabled, isOpen, open, close, toggle }` over the side chat store, plus the document-level keydown
// listener (capture) that toggles on btw_side_chat while enabled. The original's enabled is GrowthBook
// claudified_btw_side_chat; it also stays off on the Code routes (/epitaxy, /code: Code has its own side chat) and in a
// Cowork local agent context. Here the host mounts the panel only for a Chat conversation and answers enabled itself
// (E63 G9: on wherever the core serves side questions). The listener lives on this window's document (the original's
// owner window of `te()`). Split view puts several Chat panes in that document; the host answers enabled only for the
// focused pane (main.jsx splitActive), so one ⌘; toggles one panel, the same pane View › Side Chat acts on.
export function useChatSideChatToggle(conversationUuid) {
  const { enabled } = useContext(ChatSideChatHost);
  const { matchShortcut } = useShortcut('btw_side_chat');
  const isOpen = useChatSideChatOpen(conversationUuid);
  const open = useCallback(() => { if (conversationUuid) chatSideChatStore.getState().open(conversationUuid); }, [conversationUuid]);
  const close = useCallback(() => { if (conversationUuid) chatSideChatStore.getState().close(conversationUuid); }, [conversationUuid]);
  const toggle = useCallback(() => { if (conversationUuid) chatSideChatStore.getState().toggle(conversationUuid); }, [conversationUuid]);
  useEffect(() => {
    if (!enabled || !conversationUuid) return;
    const doc = globalThis.document;
    if (!doc) return;
    const onKeyDown = (event) => {
      if (event.repeat) return;
      if (matchShortcut(event)) { event.preventDefault(); event.stopPropagation(); toggle(); }
    };
    doc.addEventListener('keydown', onKeyDown, true);
    return () => doc.removeEventListener('keydown', onKeyDown, true);
  }, [enabled, conversationUuid, matchShortcut, toggle]);
  return useMemo(() => ({ enabled, isOpen, open, close, toggle }), [enabled, isOpen, open, close, toggle]);
}
