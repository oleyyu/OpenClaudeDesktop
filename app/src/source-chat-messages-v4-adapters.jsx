// Host adapters for the 4.16336.0 Chat message parts scripts/extract-chat-messages-v4.mjs emits
// (src/generated/chat-messages-v4; round 2 unit chat-messages). Each export answers one original declaration, which the
// extractor feature-checks and pins (HOST_ADAPTERS / ADAPTER_PINS). Staged only: the host still renders the 3.6556.2
// parts (src/source-chat-message-actions.jsx, main.jsx, chat-tools-model.mjs, source-user-actions.jsx read
// src/generated/chat-messages); see analysis/…/round2/chat-messages/report.json `cutover` for the switch points.
//
// Re-exported unchanged from the host adapter that documents each (the same claude.ai services the 3.6556.2 graph adapts,
// now in their 4.16336.0 chunks / locals; OpenClaude has no claude.ai account, the rating stays on this computer):
//   c49573414 qe / Ue (3.6556.2 cc1aae219 MF / OF), shared-4 X_ (Wv), ca2ef848d KB / vV / yV / xle (Gz / aB / oB / Nae),
//   shared-33 VI, shared-36 QD / lC, shared-123 zS / NS / Fm, shared-212 xC / dB / qz / dz, shared-5 uJ / gJ, shared-25 Ky,
//   shared-31 Jm, shared-153 Ny / YJ / bx / Ep / ST / yW, shared-33 nq, vendor-markdown ho
//                                                                -> source-chat-messages-adapters.jsx
//   vendor-intl q useIntl / Gt FormattedMessage                  -> source-routines-shared-adapters.jsx
// The host contexts those adapters read (ChatFeedbackContext, ChatIncognitoContext, ChatLinkContext) stay the ones of
// source-chat-messages-adapters.jsx, so a host provides them once for either graph.
import { useCallback, useState } from 'react';
import { m7 as MessageActions } from './generated/working-line-v4/shared-2.mjs';
import { assistantName } from './persona-store.mjs';
import { t } from '../electron/i18n/index.mjs';

export { useChatFeedbackRecorder, ChatFeedbackForm, useRetryPacing, useChatConversationStale, useStaleBannerMessages, ChatStaleSharedBanner, ChatQuestionKeyHint, useChatQuestionCard, useChatSettingsPanel, useIncognitoChat, useIsLocalAgentModeContext, useAgentRoute, useChatRoute, useIncognitoMemoryNotice, useCanGiveChatFeedback, useOpenChatFeedback, ChatDisclaimerLink, useChatClientFlag, useChatConversationQuery, useChatConversationMessage, useSubmitChatFeedback, useChatConversationSettings, useChatMemoryAvailability, useChatMemoryMode, useMessageArtifactKind, chatMessageArtifacts, chatMessageFiles, chatBackendVariant, ChatWarningMarkdown } from "./source-chat-messages-adapters.jsx";
export { useIntl, FormattedMessage } from "./source-routines-shared-adapters.jsx";

// shared-3 Bd (export vl; 3.6556.2 shared-2 i8): the UserMessage compound, `Object.assign(zd, { Attachments: jl,
// Actions: Ts, …, RetryAction: Ts.RetryAction, … })` with Ts = shared-2 m7, the MessageActions compound. shared-4 ev
// reads only `.RetryAction` (`d = Ad; y(d.RetryAction, …)`), which is m7.RetryAction: working-line-v4 holds and exports
// m7 (D1), so this answers it from there instead of cutting shared-3's UserMessage.
export const ChatMessageRetryParts = Object.freeze({ RetryAction: MessageActions.RetryAction });

// shared-7 HF (export T): `return N(BF)` with BF = createContext(!1) (vendor-frame C): whether the composer is laid out
// with the model controls in the chin. Nothing in the host provides BF, so the hook answers the context default.
// (3.6556.2 shared-7 bC read a context whose default was undefined; this one is false, so the disclaimer's inline
// placement takes `C = x && S === !1` as the official default does.)
export function useChatComposerLayout() { return false; }

// chat-conversation r3-02: shared-33 KH (export in) = `PH(() => void WH())`, s$'s mount effect (ca2ef848d c$ → a$ → DS):
// an idle-time dynamic import that warms the clay activity sprite sheets before the footer dots first draw. The sprite
// players themselves (SU) come from working-line-v4's activity-sprites.mjs (D1); the host bundles them with the app, so
// there is nothing to warm and the hint answers nothing.
export function preloadChatActivitySprites() {}

// chat-conversation r3-02: shared-100 _r (export Pt), W$'s mount effect (ca2ef848d K$ → Tb): at idle time it warms the
// CDS spark sprites (gr: shared-frame Bg reduced-motion probe, else sM's sprite import). cds-core's CdsAnimatedSpark (dM)
// loads those sprites itself when it first animates (lM's effect calls sM()), so this hint answers nothing.
export function preloadChatSparkSprites() {}

// U-ALL-FIX-1126 Q14 (chat-cowork-1to1-20261126 transcript lane): ca2ef848d U$, the footer spark's tooltip (W$ counts the
// presses on the spark and asks U$ for the line):
//   e > 24 && e < 32 ? "Ugh, well you can’t do that forever" : e > 18 && e <= 24 ? "Alright, alright, you have my attention!"
//   : e > 12 && e <= 18 ? "Are you still doing that?" : e > 5 && e <= 12 ? "Yes, yes. What can I do for you?"
//   : "Hi, I’m Claude. How can I help you today?"
// The same thresholds and lines; the greeting names the conversation's assistant (E83: persona-store assistantName, the
// running core's assistant or the persona's custom name) and every line goes through the catalog (zh-CN transcript-rest).
export function chatSparkGreeting(count) {
  return count > 24 && count < 32 ? t('Ugh, well you can’t do that forever')
    : count > 18 && count <= 24 ? t('Alright, alright, you have my attention!')
      : count > 12 && count <= 18 ? t('Are you still doing that?')
        : count > 5 && count <= 12 ? t('Yes, yes. What can I do for you?')
          : t('Hi, I’m {name}. How can I help you today?', { name: assistantName() });
}

// claude-6.28899.6-1to1 chat-08 (r2-fix; scripts/extract-chat-messages-v4.mjs PORT_IMPORTS_6, ported with citation): the
// jump-to-latest button's onMouseDown in 6.28899.6 cf854d0e8-BSmBV0mY.js#u, `s(e.currentTarget.ownerDocument.activeElement)
// && e.preventDefault()`: pressing the button keeps the focus where it is while that is an editable element (the composer),
// so clicking it does not blur the text being typed. `s` is shared-25-DapkFWlH.js#VN (exported as ns), reproduced below with
// its helpers #HN / #BN / #RN and shared-0-D23kmOCB.js#KE (Ao).
// shared-0#KE: a rich text editor surface (its own editable root, or a node inside a non-read-only [data-text-editor]).
function insideRichTextEditor(element) {
  return element?.isContentEditable === true
    || element?.closest?.('[data-text-editor], [data-atom], [data-widget], button')?.matches('[data-text-editor]:not([data-read-only])') === true;
}
// shared-25#HN
function isEditableElement(element) {
  if (element?.nodeType !== 1) return false;
  const tag = element.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || insideRichTextEditor(element)) return true;
  if ('isContentEditable' in element && typeof element.isContentEditable === 'boolean') return element.isContentEditable;
  const editable = element.closest('[contenteditable=""], [contenteditable="true" i], [contenteditable="plaintext-only" i], [contenteditable="false" i]');
  return editable !== null && editable.getAttribute('contenteditable')?.toLowerCase() !== 'false';
}
// shared-25#RN: the chain of shadow roots' active elements below `element` (at most 32 hops).
function shadowActiveChain(element) {
  const hops = [];
  try {
    let at = element ?? null;
    for (let step = 0; step < 32; step += 1) {
      if (at === null || at.nodeType !== 1) return { hops, isTruncated: false };
      const inner = at.shadowRoot?.activeElement ?? null;
      if (inner === null || inner === at || inner.nodeType !== 1) return { hops, isTruncated: false };
      hops.push(inner); at = inner;
    }
    return { hops, isTruncated: true };
  } catch {
    return { hops, isTruncated: true };
  }
}
// shared-25#VN (with #BN inlined: a truncated chain counts as editable)
function focusIsEditable(element) {
  if (isEditableElement(element)) return true;
  const chain = shadowActiveChain(element);
  return chain.isTruncated || chain.hops.some(isEditableElement);
}
// cf854d0e8#u
export function keepEditableFocusOnMouseDown(event) {
  focusIsEditable(event.currentTarget.ownerDocument.activeElement) && event.preventDefault();
}

// claude-6.28899.6-1to1 chat-06 (r3-waveA; scripts/extract-chat-messages-v4.mjs PORT_IMPORTS_6, ported with citation):
// 6.28899.6 c15d0fe8c-C48jEpgO.js#Ag (imported by cc1aae219-DxWzxIKS.js#tS as kf("retry")): returns { waiting, press }.
// Official Ag wraps shared-4-Dbvi5M5d.js#Pb (press-latency gate with needsGesture: !0) which runs the callback
// immediately when no press-latency experiment is active (u === void 0 -> n(), { on: false }), or sets waiting while
// an async action/gate settles. If the action returns a Promise, waiting stays true until it settles so rapid repeat
// clicks are blocked by "opacity-disabled pointer-events-none".
export function useRetryActionPress(_family) {
  const [waiting, setWaiting] = useState(false);
  const press = useCallback((_event, action) => {
    const result = action?.();
    if (result && typeof result.then === 'function') {
      setWaiting(true);
      Promise.resolve(result).finally(() => setWaiting(false));
    }
  }, []);
  return { waiting, press };
}
