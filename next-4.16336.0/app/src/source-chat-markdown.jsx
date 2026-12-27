// w13-chatui-markdown-code / w13-close-chat-renderer (research/w13-chatui.md chatui-C11/C12, plan-w13-closeout E63 G8): a
// Chat answer drawn by the 3.6556.2 Chat text renderer itself, sliced into src/generated/chat-renderer
// (scripts/extract-chat-renderer.mjs): cc1aae219 OR → c89efce1a rc (StandardMarkdown: the remark pipeline with KaTeX,
// smart / hanging quotes and citations, the streaming renderer shared-10 Fv, the component table Ys with the code block,
// the swatch inline code, the `prose-scroll` table frame, links through c82d645d5 J and the "Open external link"
// dialog, and the prose root shared-10 lx). The Code transcript keeps its own Markdown and fence (source-session.jsx
// SourceMarkdown / source-code-block.jsx).
// No view-tabs facade here: source-transcript.jsx (in the chat graph) imports this file, so it takes the concrete
// generated files (E41).
//
// How cc1aae219 feeds OR for a Chat `text` block (case "text"), followed here:
//   h(OR, { text: e, blockCitations: n, messageUuid: re, className: m, rootAttributes: g, isStreaming: s, …,
//           headingLevelOffset: 1, typography: dC, smartQuotes: te, …, letterDirection: V, directionTelemetry: !0 })
//   m = s ? "progressive-markdown" : "standard-markdown"; dC = c89efce1a us = "prose"; te / V are GrowthBook
//   __gb__2215170874 / __gb__817024762, off without GrowthBook (E49); n = the block's citations (the local cores return
//   none, so no citation pill is drawn until a core does).
//
// chat-cowork-1to1-20261126 transcript lane (U-ALL-FIX-1126 Q16, chat-conversation-r4-06): the renderer is now the
// 4.16336.0 one, src/generated/chat-renderer-v4 (scripts/extract-chat-renderer-v4.mjs): cc1aae219 EP (ChatTextMarkdown)
// over c89efce1a Mu (StandardMarkdown), whose code blocks are chat-markdown-v4's (its own useCodeBlockTheme) and whose
// links open through cds-core cdsOpenWindow (window.open, answered by electron/main.cjs setWindowOpenHandler ->
// openExternalLink). 4.16336.0 cc1aae219 case "text" feeds it:
//   m(EP, { text: e, blockCitations: n, messageUuid: ae, className: h, rootAttributes: g, isStreaming: s, mountedTextShown: Ae,
//           holdBack: v, onOpenArtifact: ce, onLinkClick: ye, unlinkHref: be, headingLevelOffset: 1, typography: zv,
//           smartQuotes: V, mathPlaceholders: H, rubyAnnotations: !0, onSettledCommit: De, onFirstChunk: y, onFirstPaint: Ne,
//           letterDirection: te, directionTelemetry: !0 })
//   zv = c89efce1a Pl = "prose"; g = u ? shared-183 Nd : void 0 with u = a `text` block not sent to the user, Nd =
//   { [shared-0 t_ = "data-perf-reply-text"]: "" }; V / te / H are GrowthBook gates, off without GrowthBook (E49); the
//   telemetry callbacks (De / y / Ne) report nothing here (E59). The 3.6556.2 graph (src/generated/chat-renderer) stays for
//   its other consumers (generated/code-transcript, generated/sidebar-hover-card, the artifact library's preview in
//   source-artifact-chat-preview.jsx), none of them a Chat answer.
//   transcript fix2: this file no longer links the 3.6556.2 graph either; its link opener registry
//   (source-chat-renderer-adapters.jsx registerChatLinkOpener) served only 3.6556.2 openChatLinkWindow, which the v4
//   renderer never calls (its links go through cds-core cdsOpenWindow).
import React, { createContext, useCallback, useContext } from 'react';
import { ChatTextMarkdown } from './generated/chat-renderer-v4/index.mjs';
import { chipPathOpenable } from './user-inline-model.mjs';

// shared-183 Nd (official `rootAttributes` of a reply's text block): the prose root carries data-perf-reply-text="".
const REPLY_TEXT_ROOT_ATTRIBUTES = Object.freeze({ 'data-perf-reply-text': '' });

// The Chat surface around a row: source-transcript.jsx provides its link opener (href => void) when messageActions.surface
// is "chat", and null otherwise (the Code transcript). A row's answer renderer reads it to pick SourceChatMarkdown.
export const ChatMarkdownSurface = createContext(null);
export function useChatMarkdownSurface() { return useContext(ChatMarkdownSurface); }

// The answer body of an assistant row: the Chat text renderer inside a Chat transcript, `fallback` (the Code Markdown)
// elsewhere. The row renderer (source-session.jsx SourceMessage, agentMessage branch) wraps its <SourceMarkdown …/> in
// this; the streaming state, workspace and file opener are the ones it hands that fallback.
export function ChatSurfaceAnswer({ text = '', fallback = null }) {
  const openLink = useContext(ChatMarkdownSurface);
  if (!openLink) return fallback;
  const { isStreaming = false, cwd = null, onOpenFileRef = null } = fallback?.props ?? {};
  return <SourceChatMarkdown text={text} isStreaming={isStreaming} onOpenLink={openLink} cwd={cwd} onOpenFileRef={onOpenFileRef}
    rootAttributes={REPLY_TEXT_ROOT_ATTRIBUTES} />;
}

const WEB_URL = /^(?:https?:|mailto:|tel:)/i;
const COMPUTER_URL = 'computer://';

// The path of a `computer://` link (c82d645d5 lets the protocol through; cc1aae219's link handler opens it as a file of
// the conversation, shared-52 yi → SELECT_FILE). Here the transcript's file opener, when the path is openable.
function computerLinkPath(href) {
  if (typeof href !== 'string' || !href.startsWith(COMPUTER_URL)) return null;
  try { return decodeURIComponent(href.slice(COMPUTER_URL.length)); } catch { return href.slice(COMPUTER_URL.length); }
}

// A click the renderer leaves to the browser (an anchor's own navigation: a link c82d645d5 J treats as internal or
// trusted, a citation pill's source, a middle click) would reach the window's denied navigation (electron/main.cjs
// will-navigate / setWindowOpenHandler), where the desktop's main process opens it in the browser; the host does that here.
export function openUnhandledAnchor(event, onOpenLink) {
  if (event.defaultPrevented || !onOpenLink || typeof event.target?.closest !== 'function') return;
  const href = event.target.closest('a[href]')?.getAttribute('href');
  if (!href || !WEB_URL.test(href)) return;
  event.preventDefault();
  onOpenLink(href);
}

export function SourceChatMarkdown({ text = '', isStreaming = false, onOpenLink = null, cwd = null, onOpenFileRef = null,
  blockCitations, messageUuid, rootAttributes }) {
  // J (shared-12) calls onLinkClick first (`u(e, P)`, P the rendered href) and stops when it is default-prevented: a
  // `computer://` link opens its file (cc1aae219's handler opens it in the conversation's file drawer).
  const onLinkClick = useCallback((event, href) => {
    const path = computerLinkPath(href);
    if (path !== null && onOpenFileRef && chipPathOpenable(path, cwd)) { event.preventDefault(); onOpenFileRef({ path }); }
  }, [cwd, onOpenFileRef]);
  const onClick = useCallback((event) => openUnhandledAnchor(event, onOpenLink), [onOpenLink]);
  const onAuxClick = useCallback((event) => { if (event.button === 1) openUnhandledAnchor(event, onOpenLink); }, [onOpenLink]);
  // `contents`: the click boundary takes no box, so the renderer's prose root lays out as cc1aae219 draws it.
  // chat-1to1-20261224 md-08/09/10/19: web-live-482626c0a9 shared-80#hI enables smartQuotes and boldBesideLetters
  // unconditionally on Chat/Cowork prose (`smartQuotes: h, boldBesideLetters: h`, `h` always true on prose), enables
  // extraCellsInLastCell via cc60b9db4#zi (`(r || p) && a.push(gi)`), and passes mathPlaceholders on non-detail replies.
  return <div className="contents" onClick={onClick} onAuxClick={onAuxClick}>
    <ChatTextMarkdown text={text} blockCitations={blockCitations} messageUuid={messageUuid}
      className={isStreaming ? 'progressive-markdown' : 'standard-markdown'} rootAttributes={rootAttributes}
      isStreaming={isStreaming} onLinkClick={onLinkClick} headingLevelOffset={1} typography="prose"
      smartQuotes={true} boldBesideLetters={true} extraCellsInLastCell={true} mathPlaceholders={true}
      rubyAnnotations letterDirection={false} directionTelemetry />
  </div>;
}
