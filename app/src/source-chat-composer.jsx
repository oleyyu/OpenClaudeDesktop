import React, { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
// w10-curchat-composer (CC-01): the Chat / Cowork card is the 3.6556.2 CDS ChatComposer that the Code card already uses —
// shared-5-Bg6ZMqvt vm (`ChatComposerShell`) with its parts Sm (`{ Header: Mp, Attachments: rs, Actions: hp, PrimaryAction:
// sf, Chin: Ap, Overlay: jp, Tray: Pp }`), and shared-26-CGuBxVt9 io / lo / Qa (layout context, editorClass,
// editorSizeStyle). The 2.31226.0 current-chat shared-5 Rf / Wd / ef / tf / yd / ai / Br slice and the host Attachments
// stand-in are gone: vm sorts its children by part identity (Rp), so attachments go through Sm.Attachments (rs,
// MessageAttachments). Both generated files take view-tabs from the concrete file, not the facade (E41).
// 4.16336.0 (composer host cutover): the shell is shared-5 _m / xm (generated/code-composer-v4, Cm = hh = Object.assign(mh,
// xm)); its layout context is cds-core's shared-26 Mp (the v4 shell provides that very instance).
import { ChatComposerShell as Composer, ChatComposerParts, markChatComposerChin, useResolvedPlaceholder, placeholderGhostLines } from './generated/code-composer-v4/chat-composer-shell.mjs';
import { editorClass, editorSizeStyle, placeholderGhostProps, placeholderProps, resolvePlaceholderFit, stackedEditorClass } from './generated/code-composer-v4/chat-composer-layout.mjs';
import { placeholderElementTiming } from './generated/code-composer-v4/chat-composer-placeholder-timing.mjs';
import { ChatComposerLayoutContext as Layout } from './cds-core.mjs';
import { ideaPreviewClass } from './generated/chat/shared-9-BgdM6Y1f.js';
// w13-chatui-composer-shell: the reply placeholder (shared-8 XI replyToClaude) and the model trigger's copy and classes
// (shared-8 $H / NH, kH sliced as splitModelName) come from generated/chat-composer. The trigger is the view-tabs
// CdsButton / CdsIcon / CdsSpinner that $H renders (W = Eu, we = od, Z = Vu); E41: concrete shared-frame file, not the
// facade, since this card is in the composer graph.
import { chatComposerMessages, chatPlaceholderRotation, chatPlaceholderMotion } from './generated/chat-composer/messages.mjs';
// relink C2 S1: shared-9 gO / fO's shell literals (holder class, className, heading cardClassName, dropScope / variant / form
// branches, editorMinLines, the Actions gap shared-3 Lp), picked by extract-chat-composer.mjs.
import { chatComposerCard } from './generated/chat-composer/card.mjs';
// chat-home r4-02 fix2: shared-9 av's editor attributes (the aria-placeholder name).
import { chatComposerEditorImpl, chatComposerRootChain } from './generated/chat-composer/card.mjs';
// marlin-chin (U-MARLIN): shared-8 GQ / KQ / FQ, shared-36 mC / PT and shared-9 fO's chin literals (extract-chat-composer.mjs).
import { chatComposerChin, chatComposerChinMessages, chatHubChin, chatHubChinMessages } from './generated/chat-composer/chin.mjs';
import { hubChin as hubChin6 } from './generated/composer-v6/hub-chin.mjs';
import { chatPlaceholder6 } from './generated/composer-v6/placeholder.mjs';
import { chatSend6 } from './generated/composer-v6/send.mjs';
// composer fix2 (U-ALL-FIX-1126 新增第 8 题): shared-8 LY (CoworkFolderPicker), cut by extract-composer-folder-picker-v4.mjs;
// its host answers (the popup, the native folder dialog) are src/source-composer-folder-picker-adapters.jsx.
import { CoworkFolderPicker } from './generated/composer-folder-picker-v4/index.mjs';
import { FolderPickerHostContext } from './source-composer-folder-picker-adapters.jsx';
import { COMPOSER_MARLIN_DESIGN, CHAT_CONVERSATION_EXTERNAL } from './composer-marlin.mjs';
// chat-home r4-06: shared-19 kw's open-chin attribute name (picked next to the card block class that reads it).
import { newPageCardSlot } from './generated/home-chat-cowork/new-page-card-slot.mjs';
import { newPageLayoutVariant } from './source-chat-home.jsx';
import { modelSelector, modelSelectorMessages, splitModelName } from './generated/chat-composer/model-selector.mjs';
// 4.16336.0 (composer host cutover): the trigger is the Chin's `trailing` value (ChatComposerParts.Chin = shared-5 jp,
// src/generated/code-composer-v4), rendered inside that Chin's cds-core CdsButtonIconSizeContext (shared-frame Ku) and the
// shell's cds-core CdsSurfaceContext, so it is the cds-core Button / Icon / Spinner (one graph inside the shell). The
// image-limit band's Banner is the cds-core graph's too (shared-frame-CJdE5Ria aj → Qa).
import { CdsBanner, CdsButton, CdsDropdown, CdsIcon, CdsPortalRoot, CdsSpinner, CdsTooltip, cdsClassNames, useIsMacPlatform, ariaKeyShortcuts, useCdsOwnerWindow, useCdsPrefersReducedMotion } from './cds-core.mjs';
// chat-home r1 (send action): shared-8 VR's idle / stop arms as picked literals (generated/chat-composer/send-action.mjs).
import { chatSendAction, chatSendMessages } from './generated/chat-composer/send-action.mjs';
import { SourceSettingsButton as Button } from './source-settings-button.jsx';
// regions-chat review (P2): DU's `H()` is vendor-frame Xn (`F(Yn)?.direction ?? "ltr"`, Base UI's DirectionContext), the
// same useDirection the sidebar handle reads; the host answers it once, subscribed to the root `dir`, in that adapter.
import { useDirection } from './source-sidebar-resize-adapters.jsx';
import { ChatAddMenu, ChatAddTrigger } from './source-chat-tools-menu.jsx';
import { permissionLabel } from './source-permission-menu.jsx';
// fix4 permission-capsule: the hub chin's permission slot / picker (shared-19 cw / ow, shared-8 kJ → wq → Tq).
import { HubPermissionPicker, HubPermissionSizers } from './source-composer-hub-permission.jsx';
import { ChatDisclaimerSurfaceContext } from './source-chat-messages-adapters.jsx';
import { t } from '../electron/i18n/index.mjs';

const { Actions, Attachments, Chin, Overlay } = ChatComposerParts;

// The reply editor's placeholder. Marlin (U-MARLIN): gO's inlineLayout card takes shared-36 PT's text — "Reply" for an
// external conversation (src/composer-marlin.mjs), "Write a message…" otherwise. The classic arm kept shared-8 XI's
// replyToClaude ("Reply to Claude…"). PT's first arms win over it while dictating: "Connecting..." / "Listening..."
// (dictationPlaceholder, from the host's dictation status in source-composer.jsx).
// cowork-r4-04: the Cowork session composer is the same gO card (c21f11e6d `Vp {surface: "cowork"}` passes no placeholder),
// so it reads PT too: "Or reply directly…" while a question card waits (isAnsweringQuestion, both surfaces), then PT's
// isAgentMode arm — shared-212 fO, the chat input bound to a conversation with a sessionId, which every Cowork session
// is — "Reply at any time, even when Claude is working". 4.16336.0 has no reader of XI's replyToClaude left.
// web-live-482626c0a9 shared-100-DoU6pOSf.js#Bu + #lA (modelUnderCard): idle Cowork/Chat reply boxes use "Reply";
// "Reply at any time, even when Claude is working" is shown when Cowork is actively running (busy), and "Or reply directly…"
// while a question card waits.
const replyPlaceholder = (mode, answeringQuestion, busy = false) => !COMPOSER_MARLIN_DESIGN ? t(chatComposerMessages.replyToClaude.defaultMessage)
  : t((answeringQuestion ? chatComposerChinMessages.replyDirectly : mode === 'cowork' && busy ? chatComposerChinMessages.agentMode
    : CHAT_CONVERSATION_EXTERNAL ? chatComposerChinMessages.reply : chatComposerChinMessages.writeMessage).defaultMessage);

// composer fix2 (verifier #2): av's empty-editor placeholder — the editor box sits in `div.relative.min-w-0` after
// `span[data-composer-placeholder][aria-hidden="true"]` {...shared-5 UQ (element timing), ...shared-26 Up's box (br)}
// whose child is vo = shared-5 Hm around Bm's resolved copy (the editor itself carries no placeholder; its
// aria-placeholder is the resolved text). For the "grow" fit (Rp: minLines > 1) one invisible ghost per phrase sizes the
// box (Tr), and the editor box takes the stacked grid class (Wp). Same span / ghosts as the Code card's shell editor.
// composer-06: 6.28899.6 shared-9-BGHwpAny.js gP passes Qa(minLines, maxHeight) the docked (placement "bottom") cap
// `min(24rem, 100svh - 9rem)`; its 7rem / 10rem / 7lh branches belong to gates this host does not run.
// web-live-482626c0a9 shared-562-D9UCPkKT.js#aS: docked composer editor max-height tracks visual viewport height.
const DOCKED_EDITOR_MAX_HEIGHT = 'min(24rem, max(3rem, var(--app-visual-viewport-height, 100dvh) * 0.6 - 7.25rem))';
function Editor({ node, measure, disabled, minLines, size, current, mode, busy = false, preview, empty, rotating = false, phrases = null, dictationPlaceholder = null, answeringQuestion = false }) {
  const layout = useContext(Layout);
  const inputRef = useCallback(input => { node.props.inputRef?.(input); measure(input); }, [node.props.inputRef, measure]);
  // composer U-ALL-FIX-1126 new#4: on the new page the marlin card's placeholder is gO's `{ phrases }` (the non-typewriter
  // arm); av's Bm (useResolvedPlaceholder, the very shared-5 binding) rotates it while the editor is empty.
  const placeholder = current ? dictationPlaceholder ?? replyPlaceholder(mode, answeringQuestion, busy) : rotating ? { phrases } : node.props.placeholder ?? '';
  // av `Se` (the document is visually empty): the host draft holds no text (the card's draft; the node's value otherwise).
  const visuallyEmpty = empty ?? !node.props.value;
  const resolved = useResolvedPlaceholder(placeholder, visuallyEmpty && !preview);
  const fit = resolvePlaceholderFit(minLines, undefined);
  const ghosts = (fit === 'grow' ? placeholderGhostLines(placeholder) : [])
    .map(text => <span key={text} {...placeholderGhostProps({ text, multiline: layout.multiline, reserveTrailing: !layout.columnReservesTrailing })} />);
  // 3.6556.2 lo({startInset, disabled, settled, className}) and Qa(minLines, maxHeight, size = "md") keep the 2.31226.0
  // za / Oa shapes. web-live-482626c0a9 shared-562-D9UCPkKT.js#td: the new page's box is `data-composer-size="lg"` with
  // `rows: "tall"`, whose editor is `--least: h-control + leading + 8u` (shared-styles `[data-composer-size=lg]
  // {--box-roomier:8}`): Qa's "lg" arm. was: "md", 8px shorter.
  // web-live-482626c0a9 c58c58a00-CGYNj8ur.js#Xe: editor wrapper uses "relative flow-root min-w-0".
  return <div className="relative flow-root min-w-0">
    {visuallyEmpty && !preview && resolved.text ? <span data-composer-placeholder="" aria-hidden="true" {...placeholderElementTiming}
      {...placeholderProps({ multiline: layout.multiline, minLines, placeholderFit: fit, startInset: layout.startInset, disabled, settled: true, reserveTrailing: !layout.columnReservesTrailing })}>
      <PlaceholderMotion resolved={resolved} />
    </span> : null}
    <div data-cds="ChatComposerEditor" className={editorClass({ startInset: layout.startInset, disabled, settled: true, className: cdsClassNames(`source-chat-editor${preview ? ' opacity-0' : ''}`, ghosts.length > 0 && stackedEditorClass) })} style={editorSizeStyle(minLines, current ? DOCKED_EDITOR_MAX_HEIGHT : undefined, size)}>
      {/* autoHeight off: this ChatComposerEditor box (min-h row-h, max-h-96, overflow-y-auto) sizes and scrolls the editor,
          as source-composer-shell.jsx does for Code; the editor's own 24px floor made a one-line reply card 47px, not 44. */}
      {React.cloneElement(node, { inputRef, 'data-cds': undefined, autoHeight: false, placeholder: undefined,
        // chat-home r4-02 fix2: shared-9 av (ChatComposerEditorImpl) `placeholder === "" ? {} : {"aria-placeholder": …}`.
        [chatComposerEditorImpl.ariaPlaceholderAttribute]: COMPOSER_MARLIN_DESIGN && resolved.text && visuallyEmpty ? resolved.text : undefined })}
      {ghosts}
    </div>
  </div>;
}

/**
 * composer fix2 (verifier #2): shared-5 Hm (export Om, av's vo) — a plain placeholder is its text; a rotating one is
 * AnimatePresence {mode "wait", initial: false} keyed by phraseSetKey > motion.span keyed by phraseKey {className: Gd once
 * hasRotated, exit {opacity: 0}, style Lm {opacity: 1}, transition {duration: reducedMotion ? 0 : 0.5, ease "linear"}}
 * (generated/chat-composer/messages.mjs chatPlaceholderMotion). Host: no framer-motion — "wait" is written out: the leaving
 * span runs its exit (opacity → exitOpacity over the transition) before the next phrase mounts, which then fades in through
 * Gd's CSS animation (cds-fade-in, the official sheet c6a992d55). A new phrase set swaps at once: the keyed inner presence
 * unmounts without propagating its exit. `initial: false`: the first phrase mounts without an entry.
 */
function PlaceholderMotion({ resolved }) {
  const motion = chatPlaceholderMotion;
  const reduced = useCdsPrefersReducedMotion();
  const [mounted, setMounted] = useState(resolved);
  const [leaving, setLeaving] = useState(false);
  const sameSet = mounted.phraseSetKey === resolved.phraseSetKey;
  const changed = !sameSet || mounted.phraseKey !== resolved.phraseKey || mounted.text !== resolved.text;
  const seconds = reduced ? motion.reducedSeconds : motion.durationSeconds;
  if (changed && (!sameSet || !resolved.rotating || seconds === 0)) { setMounted(resolved); setLeaving(false); }
  else if (changed && !leaving) setLeaving(true);
  useEffect(() => {
    if (!leaving) return undefined;
    const timer = setTimeout(() => { setMounted(resolved); setLeaving(false); }, seconds * 1000);
    return () => clearTimeout(timer);
  }, [leaving, resolved, seconds]);
  if (!mounted.rotating) return mounted.text;
  // Lm is the resting style; the exit's transition rides along only while the span leaves.
  const style = leaving ? { opacity: motion.exitOpacity, transition: `opacity ${seconds}s ${motion.ease}` } : { opacity: motion.styleOpacity };
  return <span key={`${mounted.phraseSetKey}\0${mounted.phraseKey}`} className={mounted.hasRotated ? motion.enterClass : undefined}
    style={style}>{mounted.text}</span>;
}

/**
 * regions-chat: every literal below now comes from 4.16336.0 (shared-8-BqfCbkJd qU, the former $H; NH is DU; the
 * caller is c6eb5f8cf-DNzkXANb _n). 4.16336.0 drops `compact:!h-6` from the compact class, renames "Select model" to
 * S8zsaQvAaA and adds NH's right-to-left label branch (rendered below). The structure notes keep the 3.6556.2 names.
 * shared-8 $H's trigger as the 3.6556.2 desktop caller c6eb5f8cf passes it (`compact: !0, triggerClassName:
 * "!rounded-lg"`): `J.Trigger render: W {variant: "ghost", "data-testid": "model-selector-dropdown", "aria-label": wt,
 * icon: CaretDown, iconPosition: "end", className: h("max-w-full", Et, Dt, g), disabled: Pe}` inside the tooltip's
 * `div.overflow-hidden min-w-0 p-2 -m-2`. aria-label wt: "Loading models…" while loading, "Model: {name}" (name = model
 * name + thinking label joined by " ") once settled, else the empty label "Default model". Children kt: the loading
 * row (spinner + truncate), else NH (root class by compact, name div, " {tail · thinking}" span).
 * Host adapters: with `menu` (chat-home r1-05) the trigger sits in $H's `Q.Root {open, onOpenChange}` as `Q.Trigger render:
 * Button` and `menu` is $H's `Q.Popup` (main.jsx SourceChatModelMenu, KH); open is the host menu state (menuOpen), and
 * onOpenChange asks the host to toggle it (onMenuOpenChange). Without `menu` it is the plain button (onClick). The effort label stands in for $H's thinking label (nt); the tooltip (re) only carries the
 * High-usage warning, which the local catalog never sets, so it is not rendered; `sc-model-trigger` is the host hook
 * main.jsx anchors the model menu on.
 * w13-close-chat-composer (composer-shell-03): `"aria-busy": d` is the caller's triggerBusy — pG passes Vt = CE(Rt && !Lt,
 * …), set while a reply streams with the control disabled; here `busy` (the card's running / sending) while disabled.
 * wt's name parts are [jH(We), nt, rt, H]: rt (the High-usage warning label) and H (triggerQualifier) have no local
 * source, so [name, thinking] is the whole list; "Select model" is the unsettled catalog's label, and a local catalog
 * is settled once listed.
 */
// integration-3 review-0 P1: the card's chin end is 4.16336.0 shared-19 → shared-8 FQ → AK → qU, not the c6eb5f8cf
// MiniCompose caller: FQ passes `showChevron: !1, textSize: "inherit"`, AK `compact: placement === "compact"` (the page's
// "onpage": false) and triggerClassName "!rounded !min-w-0 !shrink" (modelSelector.chin, picked by the generator). qU then
// reads them as `W = showChevron === void 0 || showChevron` (no CaretDown when false), `Ot = textSize !== "inherit" &&
// (compact || textSize === "footnote") && typeClass`, `kt = compact && "!px-1.5 !h-7"`, className m("max-w-full", Ot, kt,
// triggerClassName), and DU's root `textSize === "inherit" ? "" : textSize === "footnote" ? "text-footnote" : compact ?
// "text-xs" : "text-[14px] h-[14px]"`. The defaults keep the c6eb5f8cf dn call (compact, caret, !rounded-lg).
const MODEL_QUALIFIER_TAIL = /^(?:\(|extended\b|fast\b|thinking\b|reasoning\b|preview\b|beta\b|legacy\b|\d+[km]\b)/i;

/**
 * Split a model's display name into its primary (text-primary) base and optional muted qualifier tail.
 * Official Claude `splitModelName` splits right after the first numeric version token (e.g. "Opus 4.6 Extended" ->
 * base "Opus 4.6", tail "Extended"), which misclassifies multi-word model names like "Gemini 4 Neon" as muted tails.
 * Keep non-qualifier model tier words (Neon, Pro, Flash, Mini, etc.) in `base` and only mute true qualifier suffixes.
 */
export function splitDisplayModelName(name) {
  if (typeof name !== 'string' || !name) return { base: '', tail: '' };
  const parts = name.split(' ');
  const versionIndex = parts.findIndex((part) => /^\d+(\.\d+)?$/.test(part));
  if (versionIndex <= 0 || versionIndex === parts.length - 1) return { base: name, tail: '' };
  const qualifierIndex = parts.findIndex((part, index) => index > versionIndex && MODEL_QUALIFIER_TAIL.test(part));
  if (qualifierIndex === -1) return { base: name, tail: '' };
  return { base: parts.slice(0, qualifierIndex).join(' '), tail: parts.slice(qualifierIndex).join(' ') };
}

export function ChatModelTrigger({ model, effortLabel, loading = false, disabled = false, busy = false, compact = true, showChevron, textSize,
  triggerClassName = modelSelector.trigger.callerClass, expanded, onClick, direction, menu, menuOpen = false, onMenuOpenChange, triggerRef }) {
  const { trigger, caret, label } = modelSelector;
  const pill = !compact;
  const chevron = showChevron === undefined || showChevron;
  const typeOn = textSize !== trigger.typeClassRule.inherit && (compact || textSize === trigger.typeClassRule.footnote);
  const rootSize = textSize === trigger.typeClassRule.inherit ? '' : textSize === trigger.typeClassRule.footnote ? label.root.footnote : compact ? label.root.compact : label.root.regular.replace(/\bh-\[14px\]\b/, '').trim();
  const rootSuffix = label.root.suffix.replace(/\bleading-none\b/, 'leading-normal');
  const name = model?.displayName || model?.model || '';
  const thinking = effortLabel || undefined;
  const ariaLabel = loading ? t(modelSelectorMessages.loadingModels.defaultMessage)
    : name ? t(modelSelectorMessages.modelName.defaultMessage, { name: [name, thinking].filter(Boolean).join(trigger.ariaNameJoin) })
      : t(modelSelectorMessages.defaultModel.defaultMessage);
  const { base, tail } = splitDisplayModelName(name);
  const tailParts = [tail, thinking].filter(Boolean);
  const tailText = tailParts.join(label.join);
  // 4.16336.0 NH (DU) under a right-to-left direction (`H() === "rtl"`, H = vendor-frame Xn): the base in a `dir="auto"`
  // span and each tail part in its own bdi joined by " · " (OU). The direction is useDirection's subscription to the root
  // `dir` (re-renders when it changes); `direction` overrides it as SourceAppSwitch / SourceViewTabBar allow.
  const rootDirection = useDirection();
  const rtl = (direction ?? rootDirection) === 'rtl';
  const rtlMatchParent = rtl ? '[text-align:-webkit-match-parent] supports-[text-align:match-parent]:[text-align:match-parent]' : undefined;
  // web-live-482626c0a9 shared-38-DiI-8RJs.js#bi + shared-971-D55nihPN.js#aw: pill trigger separates model name and effort
  // with a space (" ") inside flex h-[1lh] flex-wrap items-baseline overflow-clip justify-end min-w-0, and hides notes below 280px.
  const pillNotes = [tail ? [' ', tail] : null, thinking ? [label.pillJoin, thinking] : null].filter(Boolean);
  const nameRow = rtl
    ? <div className={label.rtl.wrapperClass}>
      <span dir="auto" className={label.rtl.baseClass}>{base}</span>
      {tailText && <span className={label.rtl.tailClass}>{' '}{tailParts.map((part, index) => <React.Fragment key={`${index}${part}`}>
        {index > 0 && label.rtl.partSeparator}<bdi className={label.rtl.partClass}>{part}</bdi></React.Fragment>)}</span>}
    </div>
    : <div className={label.name}>{base}{tailText && <span className={label.tail}>{` ${tailText}`}</span>}</div>;
  const children = loading
    ? <span className={modelSelector.loading.className}><CdsSpinner size={modelSelector.loading.spinnerSize} /><span className={modelSelector.loading.textClass}>{ariaLabel}</span></span>
    : name ? (pill
      ? <span className="flex h-[1lh] flex-wrap items-baseline overflow-clip justify-end min-w-0">
          <span dir={rtl ? 'auto' : undefined} className={cdsClassNames('truncate', rtlMatchParent)}>{base}</span>
          {pillNotes.map(([sep, part], index) => <span key={index} className={label.tail}>{sep}{rtl ? <bdi className="[direction:inherit] [unicode-bidi:plaintext]">{part}</bdi> : part}</span>)}
        </span>
      : <div className={`${label.root.prefix} ${rootSize} ${rootSuffix}`}>{nameRow}</div>)
      : <span dir={rtl ? 'auto' : undefined} className={cdsClassNames(trigger.emptyClass, rtlMatchParent)}>{ariaLabel}</span>;
  // web-live-482626c0a9 shared-38-DiI-8RJs.js#bi: trigger button carries data-cds="ModelSelector" and pill adds whitespace-nowrap.
  const buttonProps = { variant: trigger.variant, 'data-cds': 'ModelSelector', 'data-testid': trigger.testId, 'aria-label': ariaLabel,
    icon: chevron ? <CdsIcon name={caret.name} customSize={caret.customSize} className={caret.className} /> : undefined, iconPosition: trigger.iconPosition,
    className: cdsClassNames('min-w-0', trigger.baseClass, pill && 'whitespace-nowrap', typeOn && trigger.typeClass, compact && trigger.compactClass, triggerClassName, 'sc-model-trigger'),
    disabled: disabled || loading, 'aria-busy': busy || undefined };
  if (menu) return <CdsDropdown.Root open={menuOpen && !(disabled || loading)} onOpenChange={onMenuOpenChange}>
    <div className={trigger.tooltipWrapperClass}>
      <CdsDropdown.Trigger ref={triggerRef} disabled={disabled || loading} render={<CdsButton {...buttonProps}>{children}</CdsButton>} />
    </div>
    {menu}
  </CdsDropdown.Root>;
  return <div className={trigger.tooltipWrapperClass}>
    <CdsButton {...buttonProps} aria-haspopup="menu" aria-expanded={expanded} onClick={onClick}>{children}</CdsButton>
  </div>;
}

// w13-close-chat-composer (chatfn-attachments-03): shared-7 Cv's warning as the composer band shows it. Cv keeps the
// dismissed conversations in localStorage "approaching-image-limit-dismissed-conversation-ids" (comma-joined; the
// reached state as `${conversation}:max`): the warning hides when its key (or the :max key) is there, can only be
// dismissed in a conversation, and the pages-gated reached state (`g = m && a`) is never dismissible. Its cardSlots
// carry only onDismiss, so shared-7 MT gives the band wa = shared-26 kM {variant: "neutral" (an info band), icon: null
// (no variantIcon), onDismiss} over the CDS Banner (kM's `ee`; host-wiring/chat: cds-core CdsBanner) with the composer calibration
// (OM → "glyph"), its text in "text-body". Host: the band sits in the card's beforeComposer slot.
export const IMAGE_LIMIT_DISMISSED_KEY = 'approaching-image-limit-dismissed-conversation-ids';
export function imageLimitDismissal({ stored = '', conversationId = null, reached = false, pagesGate = false } = {}) {
  const dismissed = stored ? stored.split(',') : [];
  const maxKey = conversationId ? `${conversationId}:max` : null;
  const key = reached ? maxKey : conversationId;
  const locked = reached && pagesGate;
  const hidden = !!key && !!maxKey && (dismissed.includes(key) || dismissed.includes(maxKey)) && !locked;
  const next = !locked && key ? (dismissed.includes(key) ? stored : [...dismissed, key].join(',')) : null;
  return { hidden, next };
}
const readDismissed = () => { try { return window.localStorage.getItem(IMAGE_LIMIT_DISMISSED_KEY) ?? ''; } catch { return ''; } };
export function ChatImageLimitNotice({ notice, conversationId = null, pagesGate = false }) {
  const [stored, setStored] = useState(() => (typeof window === 'undefined' ? '' : readDismissed()));
  if (!notice) return null;
  const { hidden, next } = imageLimitDismissal({ stored, conversationId, reached: notice.key === 'max', pagesGate });
  if (hidden) return null;
  const dismiss = next === null ? undefined : () => {
    try { window.localStorage.setItem(IMAGE_LIMIT_DISMISSED_KEY, next); } catch { /* storage off: dismissed for this view only */ }
    setStored(next);
  };
  return <CdsBanner variant="neutral" icon={null} role="none" composerCalibration="glyph" className="@container" onDismiss={dismiss} data-image-limit={notice.key}>
    <span className="text-body">{notice.text}</span>
  </CdsBanner>;
}

// shared-9 lD: the new chat's placeholders, [How can I help you today?, Type / for skills].
const newChatPlaceholders = () => [t(chatComposerMessages.howCanIHelpYouToday.defaultMessage), t(chatComposerMessages.typeForSkills.defaultMessage)];
// composer U-ALL-FIX-1126 new#4 → fix2: shared-5 Bm (export Am) is not transcribed any more — the Editor calls the very
// binding (generated/code-composer-v4 useResolvedPlaceholder): phrase[index] every `intervalMs ?? 5e3`, stopping once the
// list wraps back to the first; a new phrase set or the editor turning empty again restarts at the first.
/**
 * shared-9 dD, the fade branch uD takes by default (`animation === void 0 ? "fade"`; the caller passes no
 * rotatingPlaceholderAnimation): every oD.fade ms the next placeholder fades in over the leaving one (aria-hidden,
 * fading out); once the list wraps back to the first (`T = C === 0 && w !== null`) the interval stops. The frame is
 * the call 4.16336.0 gO makes on its inlineLayout arm (the one that renders this fO → gD card): `$D({placeholders, isVisible:
 * !0, animation, inline: Oe, inlineMultiline, bare: !0, markComposerTiming: !0})` inside ro.Overlay, so eO draws only its
 * grid (bare: no absolute frame, no font size — the shell's Overlay already carries the editor row's inset, padding and
 * type size) and each span takes the inline class (truncate). rl-composer verify: the 3.6556.2-era non-bare frame inside
 * the Overlay escaped the Overlay's start inset / row padding (placeholder 8px left of the caret). No typewriter (reduced
 * motion / the "typewriter" animation is not requested) and no element timing mark (no Datadog).
 */
// composer U-ALL-FIX-1126 new#4: not mounted on the marlin card any more — gO calls this overlay rotation only on its
// typewriter arm (`ul = cl && !ll`, rotatingPlaceholderAnimation "typewriter"), which no caller here requests; the default
// arm is av's Bm (the Editor above). Kept as the transcription of that arm.
export function RotatingPlaceholder({ placeholders }) {
  const { intervalMs, grid, inlineItemClass, fadeOutClass, fadeInClass } = chatPlaceholderRotation;
  // composer-04: 6.28899.6 shared-9 HN's item class is "col-start-1 row-start-1 block text-muted" (4.16336.0 eO read the
  // fizzy-lake placeholder colour first); generated/composer-v6/placeholder.mjs.
  const itemClass = `${chatPlaceholder6.itemClass} ${inlineItemClass}`;
  const [{ current, previous }, setState] = useState({ current: 0, previous: null });
  const joined = placeholders.join('\0');
  const [seen, setSeen] = useState(joined);
  if (seen !== joined) { setSeen(joined); setState({ current: 0, previous: null }); }
  const done = current === 0 && previous !== null;
  useEffect(() => {
    if (placeholders.length <= 1 || done) return undefined;
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && (document.visibilityState === 'hidden' || (typeof document.hasFocus === 'function' && !document.hasFocus()))) return;
      setState(({ current: at }) => ({ current: (at + 1) % placeholders.length, previous: at }));
    }, intervalMs);
    return () => clearInterval(timer);
  }, [placeholders.length, done, intervalMs]);
  const shown = placeholders[current] ?? placeholders[0];
  const leaving = previous === null ? null : placeholders[previous] ?? null;
  return <div className={grid}>
    {leaving !== null && <span key={previous} aria-hidden className={`${itemClass} ${fadeOutClass}`}>{leaving}</span>}
    <span key={current} className={leaving !== null ? `${itemClass} ${fadeInClass}` : itemClass}>{shown}</span>
  </div>;
}

// 3.6556.2 shared-5 vm. Reply controls move to the chin. vm reads the same editor contract as 2.31226.0 Rf
// (draftStoreKey, onMeasureTarget, minLines, contentKey, trailingNotch, disabled, extraEditorAttributes, render, focus,
// storeCaret, handoffCard, hasDraftText), so the fields below keep their names.
// w13-chatui-composer-shell (research/w13-chatui.md §0.4): claude.ai's composer parts ARE in the 3.6556.2 desktop
// bundle — shared-8-Db1QN4mf XI `replyToClaude` ("Reply to Claude…"), $H (=> Tn) the `model-selector-dropdown` trigger
// with KH's menu (Select model / Search models / More models), kF (+ menu), uB (Research mode), and c9b54eb90 pe (tools
// menu); $H's desktop callers are c6eb5f8cf dn (MiniComposeWindow, compact) and cf6c0e3a1 (ComparisonRoute). This card
// takes the reply placeholder and the $H trigger (ChatModelTrigger above); the + / tools menus are
// w13-chatui-composer-tools.
// Host differences: the model menu's open state is the host's (onMenu('model'); the popup is $H's CDS Dropdown with
// SourceChatModelMenu's KH, chat-home r1-05); the Cowork chin's folder
// picker opens the host folder menu under shared-8 UY → LY's placeholder "Work in a project or folder" (eTP2WIUJLu,
// cowork-r4-06; the earlier "Project or folder" was host copy).
// chat-home r1 (send action): shared-36 NT (Gh), the entering class a presence child keeps until its animation ends. Inside
// VR's wR (AnimatePresence `initial: !1`) the first child mounts without it; a later child (stop → idle) animates in.
function useEnteringClass(className, skip, presenceInitial) {
  const [on, setOn] = useState(!skip && !presenceInitial);
  const ref = useRef(null);
  useEffect(() => {
    if (!on) return undefined;
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => {
      if (typeof ref.current?.getAnimations === 'function' && ref.current.getAnimations().length === 0) setOn(false);
    }); });
    return () => cancelAnimationFrame(frame);
  }, [on]);
  return on ? { ref, className, onAnimationEnd: event => { if (event.target === event.currentTarget) setOn(false); } } : { ref, className: undefined };
}

/** shared-8 tz / web-live-482626c0a9 shared-562-D9UCPkKT.js#up + shared-971-D55nihPN.js#Co:
 * always uses ArrowUp, uses ghost variant when disabled or replying on hub, and labels new Cowork tasks "Start task". */
function ChatSendButton({ sending, canSend, replyLook, mode, onSend, skipEntry = chatSendAction.sendSkipsEntry }) {
  const { button, tooltip, enteringClass } = chatSendAction;
  const entering = useEnteringClass(enteringClass, skipEntry, true);
  const isMac = useIsMacPlatform();
  const label = !replyLook && mode === 'cowork'
    ? t(chatSendMessages.startTask.defaultMessage)
    : t(chatSendMessages.sendMessage.defaultMessage);
  const disabled = !canSend && !sending;
  // web-live-482626c0a9 shared-562-D9UCPkKT.js#up (sendFills / __gb__3584254717): enabled Send fills solid brand in both new and reply cards.
  const filled = !disabled;
  // RR's sendShortcut: the host's Enter sends (composer-keys-model), so the shortcut stays "enter" (as before this round).
  const shortcut = 'enter';
  return <div {...entering}>
    <CdsTooltip multiline={false} content={label} shortcut={shortcut} side={tooltip.side}>
      <div className={button.frameClass}>
        <CdsButton variant={filled ? button.variant : button.replyVariant} iconOnly icon={button.icon}
          busy={sending} disabled={disabled} onClick={onSend} aria-label={label}
          aria-keyshortcuts={ariaKeyShortcuts(shortcut, isMac)} data-testid={button.testId} />
      </div>
    </CdsTooltip>
  </div>;
}

/**
 * shared-8 $R as JR's mid-turn stop arm renders it: Tooltip {content: Stop response, shortcut: escapeHint ? "Esc" : void 0,
 * side bottom} > div.flex > Button {variant: ghost ? "ghost" : "secondary", iconOnly, StopFilled, busy: isLoading}. JR
 * passes `ghost: !0, isLoading: isStopping, escapeHint: isPrimaryComposer && escapeStops, onClick: ie` (composer fix2,
 * verifier #3: busy while a stop is pending, the Esc hint only where Escape stops this composer).
 */
function ChatStopButton({ onClick, isLoading = false, escapeHint = true }) {
  const { stopButton } = chatSendAction.midTurn;
  const label = t(chatSendMessages.stopResponse.defaultMessage);
  return <CdsTooltip content={label} shortcut={escapeHint ? stopButton.escapeHint : undefined} side={stopButton.tooltipSide}>
    <div className={stopButton.frameClass}>
      <CdsButton variant={stopButton.variant} iconOnly icon={stopButton.icon} busy={isLoading} onClick={onClick}
        aria-label={label} data-testid={stopButton.testId} />
    </div>
  </CdsTooltip>;
}

/**
 * shared-8 VR as shared-9 T_ calls it (`inCdsComposer: !0`). Idle: GR (MR, kR's style, Gh(OR) while entering) > WR (NR) >
 * tz. Sampling: JR → the v4 shell's PrimaryAction {state "busy", midTurnSend "hidden" — the host yields Stop to Send
 * itself once a queued draft can go out (source-composer.jsx showStop)} inside HR, keyed "stop". tz's onClick is VR's onSend:
 * here the card form's submit (Chat / Cowork's form onSubmit runs the host's submit request).
 * composer fix2 (verifier #3): JR's state is `stopWithheld ? "starting" : isStopping ? "stopping" : "busy"` and its stop
 * shortcut `isPrimaryComposer && escapeStops ? "Esc" : void 0` (both default true: O = y === void 0 || y). JR's stop
 * press (ie) swallows a click that lands within AR (midTurn.doubleClick.windowMs) of the last Send press while Send
 * replaces Stop (reason "send_double_click": the second click of a double-clicked Send hits the Stop that replaced it),
 * and stamps the stop time otherwise.
 */
function ChatSendAction({ replyLook, mode, sending, canSend, showStop, onStop, sampling = false, stopping = false, replacesStop = false,
  hasContent = false, queueEnabled = false, isPrimaryComposer = true, escapeStops = true }) {
  const firstRender = useRef(true);
  const presenceInitial = firstRender.current;
  useEffect(() => { firstRender.current = false; }, []);
  const lastSendPressAt = useRef(-Infinity);
  const lastStopClickAt = useRef(-Infinity);
  const onSend = event => {
    if (replacesStop) lastSendPressAt.current = Date.now();
    event.currentTarget.form?.requestSubmit();
  };
  const { stop, midTurn } = chatSendAction;
  const escapeHint = isPrimaryComposer && escapeStops;
  const pressStop = () => {
    const now = Date.now();
    const doubleClick = replacesStop && now - lastSendPressAt.current < midTurn.doubleClick.windowMs;
    if (doubleClick) return;
    if (replacesStop) lastStopClickAt.current = now;
    onStop?.({ trigger: 'button' });
  };
  // composer U-ALL-FIX-1126 (sampling): JR's sendReplacesStopMidTurn arms. gO's Os = relocateControlsToChin (tO: the hub
  // chin's controls, shared-36 lC = hub && !isLocalAgentRoute) — on for Chat with hub on, off for Cowork (a local agent
  // route). Chat mid-turn: draft content that can go out → ZR keyed "send" > tz (skipping its entry); else ZR keyed
  // "stop" > $R (ghost). Cowork falls through to the PrimaryAction cluster below, whose midTurnSend is JR's
  // `canQueueMessages ? "collapsible" : "hidden"` (isLocalAgentRoute queues) — Stop and Send side by side.
  // web-live-482626c0a9 shared-562-D9UCPkKT.js#uS: non-rest sampling wrapper carries data-stop-arm="".
  if (sampling && replacesStop) {
    if (hasContent && canSend) return <div key={midTurn.sendKey} className={midTurn.wrapperClass} data-stop-arm="">
      <ChatSendButton sending={sending} canSend={canSend} replyLook={replyLook} mode={mode} onSend={onSend} skipEntry={midTurn.sendSkipsEntry} />
    </div>;
    return <div key={midTurn.stopKey} className={midTurn.wrapperClass} data-stop-arm=""><ChatStopButton onClick={pressStop} isLoading={stopping} escapeHint={escapeHint} /></div>;
  }
  if (sampling) {
    const label = t(chatSendMessages.sendMessage.defaultMessage);
    return <div key={stop.key} className={stop.wrapperClass} data-stop-arm="">
      {/* composer-03: 6.28899.6 shared-8 c_ adds `"data-mid-turn-send": canQueueMessages ? "" : void 0` (generated/composer-v6/send.mjs). */}
      <ChatComposerParts.PrimaryAction state={stopping ? stop.states.stopping : stop.states.busy} midTurnSend={queueEnabled ? stop.states.collapsible : stop.states.hidden}
        {...{ [chatSend6.midTurnSendAttribute]: queueEnabled ? '' : undefined }} onStop={pressStop}
        onSend={onSend} sendLabel={label} stopLabel={t(chatSendMessages.stopResponse.defaultMessage)} stopShortcut={escapeHint ? stop.escapeHint : undefined}
        sendShortcut="enter" sendDisabled={!canSend} sendBusy={sending} disabledSendVariant={chatSendAction.button.replyVariant}
        sendIcon={chatSendAction.button.icon}
        sendVariant={replyLook ? chatSendAction.button.replyVariant : chatSendAction.button.variant} />
    </div>;
  }
  return <ChatSendSlot key={chatSendAction.idleKey} presenceInitial={presenceInitial}>
    <div className={chatSendAction.shownClass}>
      <ChatSendButton sending={sending} canSend={canSend} replyLook={replyLook} mode={mode} onSend={onSend} />
    </div>
  </ChatSendSlot>;
}

/** shared-8 GR: the motion div (MR, kR's style) with Gh(OR, skipEnter). */
function ChatSendSlot({ presenceInitial, children }) {
  const entering = useEnteringClass(chatSendAction.enteringClass, false, presenceInitial);
  return <div {...entering} className={cdsClassNames(chatSendAction.slotClass, entering.className)} style={chatSendAction.motionStyle}>{children}</div>;
}

// shared-33 Rk's phone check: Hn(vk) with vk = shared-frame Zt, the media query "(width < 40rem)".
const NARROW_QUERY = '(width < 40rem)';
function useNarrowViewport() {
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(NARROW_QUERY).matches);
  useEffect(() => {
    const list = window.matchMedia?.(NARROW_QUERY);
    if (!list) return undefined;
    const update = () => setNarrow(list.matches);
    update();
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, []);
  return narrow;
}

/**
 * marlin-chin (U-MARLIN) + web-live-482626c0a9 shared-100-DoU6pOSf.js#lA (modelUnderCard / __gb__3584254717):
 * "+" and dictation stay inside the card; the chin places the short left-aligned disclaimer on the left (data-carded)
 * and the ModelSelector + permission control ("Opus …  Auto") on the right (end).
 */
function ChatMarlinChin({ mode = 'chat', modelControl, extraTrailing = null, disclaimer }) {
  const { trailingClass, end, trail } = chatComposerChin;
  const surfaceDisclaimer = disclaimer
    ? <ChatDisclaimerSurfaceContext.Provider value={mode}>{disclaimer}</ChatDisclaimerSurfaceContext.Provider>
    : null;
  return <Chin masked data-carded="" style={{ '--cmp-chin-start': '8px', '--cmp-chin-end': '8px' }}
    leading={null}
    trailing={<div className={trailingClass}>
      <div className={cdsClassNames(end.className, end.gap)} data-chin-no-leading="">{modelControl}{extraTrailing}<div className={end.ring.rest} /></div>
    </div>}>
    <div className={cdsClassNames(trail.className, trail.flexClass)} data-short-line="" data-wraps="">{surfaceDisclaimer}</div>
  </Chin>;
}
// shared-8 `Df(GQ)` (Df = shared-5 Bp): the wrapper is the shell's Chin part, so the shell puts it in the chin slot.
markChatComposerChin(ChatMarlinChin);

/**
 * C-10 (web-live-482626c0a9 shared-41#_ + shared-100#je7 + shared-38#k5 + shared-25#PT):
 * Window-level file drag tracker & fullscreen drop cover (`data-drop-cover`, fixed inset-0, z-index 9000)
 * for Chat and Cowork composers (never mounted on Code).
 */
function hasFilesTransfer(event) {
  const types = event?.dataTransfer?.types;
  if (!types) return false;
  return typeof types.includes === 'function' ? types.includes('Files') : Array.from(types).includes('Files');
}

function useWindowFileDrop({ enabled, containerRef, onDrop }) {
  const [dragging, setDragging] = useState(false);
  const ownerWindow = useCdsOwnerWindow();
  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;
  useEffect(() => {
    if (!enabled) {
      setDragging(false);
      return undefined;
    }
    const win = containerRef.current?.ownerDocument?.defaultView ?? ownerWindow;
    const doc = win?.document;
    const body = doc?.body;
    if (!win || !doc || !body) return undefined;
    const isActive = () => {
      const node = containerRef.current;
      return !!node?.isConnected && !node.closest('[inert], [data-split-inactive]');
    };
    const onDragEnter = (event) => {
      if (!isActive() || !hasFilesTransfer(event)) return;
      event.preventDefault();
      setDragging(true);
    };
    const onDragOver = (event) => {
      if (!isActive() || !hasFilesTransfer(event)) return;
      event.preventDefault();
      setDragging(true);
    };
    const onDragLeave = (event) => {
      if (!hasFilesTransfer(event)) return;
      if (event.relatedTarget === null || event.target === body || event.target === doc.documentElement) {
        setDragging(false);
      }
    };
    const reset = () => setDragging(false);
    const onWindowDrop = (event) => {
      setDragging(false);
      if (!isActive() || !hasFilesTransfer(event) || event.defaultPrevented) return;
      event.preventDefault();
      onDropRef.current?.(event);
    };
    body.addEventListener('dragenter', onDragEnter, true);
    body.addEventListener('dragover', onDragOver, true);
    body.addEventListener('dragleave', onDragLeave, true);
    body.addEventListener('dragend', reset, true);
    body.addEventListener('pointerdown', reset, true);
    body.addEventListener('drop', onWindowDrop);
    win.addEventListener('blur', reset);
    return () => {
      body.removeEventListener('dragenter', onDragEnter, true);
      body.removeEventListener('dragover', onDragOver, true);
      body.removeEventListener('dragleave', onDragLeave, true);
      body.removeEventListener('dragend', reset, true);
      body.removeEventListener('pointerdown', reset, true);
      body.removeEventListener('drop', onWindowDrop);
      win.removeEventListener('blur', reset);
    };
  }, [enabled, containerRef, ownerWindow]);
  return { dragging: enabled && dragging, ownerWindow };
}

function ChatDropCover({ visible, ownerWindow }) {
  if (!visible || !ownerWindow?.document?.body) return null;
  const fadeIn = 'motion-safe:animate-[cds-fade-in_0.15s_cubic-bezier(0.215,0.61,0.355,1)]';
  const iconRise = 'motion-safe:animate-[cds-drop-icon-rise_0.22s_cubic-bezier(0.215,0.61,0.355,1)_var(--rise-delay,0ms)_backwards]';
  const label = t('Drop files here');
  return createPortal(
    <CdsPortalRoot>
      <div data-drop-cover="" className="cds-reset fixed inset-0 pointer-events-none" style={{ zIndex: 9000 }}>
        <div className="contents" data-cds-surface="surface-1">
          <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
            <div className={cdsClassNames('absolute inset-0 backdrop-blur-[12px]', fadeIn)} />
            <div className={cdsClassNames('absolute inset-0 bg-page opacity-60', fadeIn)} />
            <div className="absolute inset-3.5 flex flex-col items-center justify-center gap-sm rounded-card shadow-[inset_0_0_0_2px_var(--cds-fill-accent)] motion-safe:animate-[cds-drop-ring-in_0.15s_cubic-bezier(0.215,0.61,0.355,1)]">
              <div className="absolute inset-0 rounded-[inherit] shadow-[inset_0_0_24px_0_color-mix(in_srgb,var(--cds-fill-accent)_20%,transparent)] motion-safe:animate-[cds-fade-in_0.2s_cubic-bezier(0.215,0.61,0.355,1)_0.08s_backwards]" />
              <div className="flex items-end gap-md" style={{ color: 'var(--cds-fill-accent)' }}>
                <span className="-rotate-[14deg]">
                  <CdsIcon name="Image" size="xl" className={iconRise} style={{ '--rise-delay': '60ms' }} />
                </span>
                <span className="-translate-y-3">
                  <CdsIcon name="Files" size="xl" className={iconRise} style={{ '--rise-delay': '0ms' }} />
                </span>
                <span className="rotate-[14deg]">
                  <CdsIcon name="Folder" size="xl" className={iconRise} style={{ '--rise-delay': '120ms' }} />
                </span>
              </div>
              <span className="text-body font-medium text-accent">{label}</span>
            </div>
          </div>
        </div>
      </div>
    </CdsPortalRoot>,
    ownerWindow.document.body,
  );
}

const NO_FOLDERS = Object.freeze([]);
/**
 * composer fix2 (U-ALL-FIX-1126 新增第 2 / 8 题): shared-19 nw → shared-8 UY → LY (generated CoworkFolderPicker) as the hub
 * home chin calls it — kw's Cowork leading `nw {hideIcon, hideCaret, plainTrigger, selectionChip, placeholder}` and jw's
 * Chat project slot `nw {hideIcon, hideCaret, plainTrigger, selectionChip, projectsOnly: state === "projects"}`; UY adds
 * `showOutline: !1` (pinned raw call site). Host data: the surface folder (main.jsx surfaceFolders[mode] / the session's
 * workdir) is the one selected folder, browse is the host's native folder dialog (onFolder), and the projects are this
 * machine's local projects (main.jsx projectPicker: the draft's project, toggled by a pick). No recents service.
 */
function HubFolderPicker({ workdir, onFolder, projectPicker, placeholder, hideCaret, iconsOnly = false, disabled = false, focusInput }) {
  // focusInput: 6.28899.6 shared-49 zx's `bo().focusInput` (composer-19), the host editor's focus.
  const host = useMemo(() => ({ browse: onFolder, focusInput }), [onFolder, focusInput]);
  const projects = projectPicker?.projects ?? NO_FOLDERS;
  const chatProjects = useMemo(() => projects.map(project => ({ uuid: project.id, name: project.name })), [projects]);
  const selectedId = projectPicker?.selectedId ?? null;
  const selectedProjects = useMemo(() => new Set(selectedId ? [selectedId] : []), [selectedId]);
  const selectedFolders = useMemo(() => (workdir ? [workdir] : NO_FOLDERS), [workdir]);
  return <FolderPickerHostContext.Provider value={host}>
    <CoworkFolderPicker selectedFolders={selectedFolders} recentTargets={NO_FOLDERS} chatProjects={chatProjects}
      selectedChatProjectUuids={selectedProjects} onSelectChatProject={projectPicker?.onPick} onBrowse={onFolder}
      showProjects={chatProjects.length > 0} showOutline={false} isCollapsed={iconsOnly} hideIcon={chatHubChin.cowork.hideIcon}
      hideCaret={hideCaret} plainTrigger={chatHubChin.cowork.plainTrigger} selectionChip={chatHubChin.cowork.selectionChip}
      placeholder={placeholder} disabled={disabled} />
  </FolderPickerHostContext.Provider>;
}

/**
 * composer fix2 (Auto capsule, 11-18 ruling) → fix4 permission-capsule (DECISIONS 第 2 遍, official ow): the permission
 * control the hub chin carries — Chat: Mw's permission slot (lw → cw: `div[data-hub-permission-slot] "relative grid
 * shrink-0 place-items-center …"` with one invisible inert sizer per mode of ow = el("cowork", { auto: !0 }), i.e.
 * Manual / Auto, then aw = dl {variant "session", placement "chin", align "end", triggerSize "inherit", hideIcon,
 * hideCaret, excludeBypass}); Cowork: kw's leading `dl {variant "new-task", placement "chin", triggerSize "inherit",
 * hideIcon, hideCaret}`. dl's trigger and menu are kJ → wq → Tq's CDS Dropdown (source-composer-hub-permission.jsx, picked
 * literals in generated/chat-composer/chin.mjs); a pick goes to the host's permission (onPermissionChange). The binding is
 * the host's effective permission, which every Chat / Cowork turn carries (main.jsx turnOptions) — the host's
 * hubConversationPermissionBinding.
 */
// web-live-482626c0a9 shared-160-Dzkxqkyf.js#Ct: slot uses "grid shrink-0 place-items-center *:col-start-1 *:row-start-1"
// directly and drops the yields branch.
function HubPermissionSlot({ permission, disabled, onChange }) {
  const permissionSlot = hubChin6.permissionSlot;
  return <div {...{ [permissionSlot.attribute]: '' }} className={permissionSlot.className}>
    <HubPermissionSizers />
    <HubPermissionPicker variant={chatHubChin.sessionTrigger.variant} permission={permission} disabled={disabled} onChange={onChange} />
  </div>;
}

/** shared-8 FQ / web-live-482626c0a9 shared-100-DoU6pOSf.js#oA: div "group/chin-end ms-auto flex min-w-0 items-center" +
 * gap with optional data-chin-no-leading="" when the chin has no leading controls. */
// `unifiedComposerSpacing` (shared-160 #en: the "home" layouts) narrows the gap: "gap-0.5", else "gap-1".
function HubChinEnd({ modelControl, beforeRing = null, noLeadingControls = false }) {
  const { end } = chatComposerChin;
  return <div className={cdsClassNames(end.className, newPageLayoutVariant === 'home' ? 'gap-0.5' : end.gap)} data-chin-no-leading={noLeadingControls ? '' : undefined}>{modelControl}{beforeRing}<div className={end.ring.rest} /></div>;
}

/**
 * composer fix2 (U-ALL-FIX-1126 新增第 2 题): shared-19 kw "unified" on the new page. Chat (a target with an engine) → Mw →
 * Aw: `Chin {ref, open: true, data-chorus-chin-open: ""} > div row > [div pickers (pickersClass; iconsPad in icons mode)
 * > [jw's project slot div[data-home-project-slot] > nw, the measuring spacer span], div end > FQ {placement "onpage",
 * beforeRing: Mw's permission slot}]`. Dw's measured collapse (words → words without carets → icons) is not transcribed:
 * the host keeps "words-and-carets".
 * web-live-482626c0a9 shared-160-Dzkxqkyf.js#fn: "New" (`/new`) targets `kind: "chat"` on the local engine whether or not
 * Cowork is offered, so the merged home draws this one row: project ⌄ on the left, model then permission on the right.
 * was: the `kind: "cowork"` arm (folder without a caret and the permission leading), which only `/task/new` still uses.
 */
function HubHomeChin({ modelControl, permission, permissionDisabled, onPermission, workdir, onFolder, projectPicker, disabled, focusInput }) {
  const hub = chatHubChin;
  const chinOpen = { [hub.chin.attribute]: hub.chin.value };
  const projectLabel = t(chatHubChinMessages.projectOrFolder.defaultMessage);
  // composer-01 / web-live-482626c0a9 shared-160-Dzkxqkyf.js#mt: div row > [ub > ub > div pickers > [project slot]
  // (dead measuring spacer span removed in live #mt), div end > oA {onpage, beforeRing: permission slot}].
  const six = hubChin6;
  return <Chin open={hub.chin.open} {...chinOpen}>
    <div className={six.row}>
      <div className={six.pickerFrame}><div className={six.pickerFrame}>
      <div className={`${six.pickers.className} ${six.pickers.words}`}>
        <div {...{ [six.projectSlot.attribute]: true }} className={six.projectSlot.className}>
          <HubFolderPicker workdir={workdir} onFolder={onFolder} projectPicker={projectPicker} placeholder={projectLabel}
            hideCaret={false} disabled={disabled} focusInput={focusInput} />
        </div>
      </div>
      </div></div>
      <div className={six.end}>
        <HubChinEnd modelControl={modelControl}
          beforeRing={permission !== undefined ? <HubPermissionSlot permission={permission} disabled={permissionDisabled} onChange={onPermission} /> : null} />
      </div>
    </div>
  </Chin>;
}

// The hub home chin is the shell's Chin part too (as ChatMarlinChin), so the shell puts it in the chin slot.
markChatComposerChin(HubHomeChin);

// w13-close-chat-surface (E73): a Chat card's chin has no folder picker — shared-8 yP() is "disabled" here (its `s = e
// !== null && a` needs unifiedComposerDesign, shared-78 bp "voyage_composer_marlin", off by D29/R15), so _P() and the
// project chip are off; shared-8 jZ's chin leading (F, the `M = p && !!m && …` session picker) needs a local session,
// so a new chat's chin (MZ over wl.Chin) leads with nothing. A Chat session's folder is the
// surface default main.cjs "surface-workspace" hands out (userData/workspaces/chat unless one is saved), a project's
// chat gets the project's folder from local-projects applyProjectContext (thread/start), neither from the chin. The Chat /
// Cowork switch is not in the chin: 3.6556.2 switches surfaces in the app switch (titlebar / sidebar), and shared-23
// WC's chinProjectPicker (`atriumCreate && coworkRemoteMode.orgAvailable && coworkRemoteMode.isRemote`) is never true
// for this local host, so no project picker replaces it.
// w13-close-chat-composer: the folder menu's host "Effort: …" row is gone — the model menu carries shared-28 wE's Effort
// submenu (KH Te) now; `incognito` is shared-9 wD's `Ae = A ? "incognito" : void 0` (vm's variant: shared-5
// `E === "incognito" ? p(rm, im, am)`); a new chat's empty editor rotates lD's placeholders (dD, below).
export function SourceChatComposer({ editorNode, suggestionGhost, attachments, draft, scope, current, mode, incognito = false,
  previewPrompt, onClearPreview,
  disabled, busy, sending, canSend, showStop, onStop, sampling = showStop, stopping = false, queueEnabled = false, submit, onMenu, model, effort, effortLabel,
  modelsLoading, permission, workdir, folderLabel, onFolder, onDrop, canAttach, addMenuOpen = false, modelMenuOpen = false, modelMenu, addMenu,
  disclaimer = null, dictationControl = null, dictationBar = null, dictationPlaceholder = null, answeringQuestion = false, projectPicker = null, onPermissionChange }) {
  const input = useRef(null);
  const rootRef = useRef(null);
  const focusInput = useCallback(() => input.current?.focus(), []);
  const { dragging: draggingFiles, ownerWindow } = useWindowFileDrop({
    enabled: !!canAttach && !disabled && typeof onDrop === 'function',
    containerRef: rootRef,
    onDrop,
  });
  const minLines = current ? 1 : chatComposerCard.editorMinLines;
  const open = kind => event => onMenu(kind, event.currentTarget);
  const modelAnchor = useRef(null);
  const narrowViewport = useNarrowViewport();
  const cardSize = !current && COMPOSER_MARLIN_DESIGN && !narrowViewport ? chatComposerCard.size : undefined;
  const sendAction = <ChatSendAction replyLook={current} mode={mode} sending={sending} canSend={canSend} showStop={showStop} onStop={onStop}
    sampling={sampling} stopping={stopping} replacesStop={mode === 'chat'} hasContent={!!draft?.trim()} queueEnabled={queueEnabled} />;
  // marlin-chin fix2: shared-9 n_'s frame `p = d || disabled || $g(…)` → "opacity-40" + inert. The caller's disabled is fO's
  // `disabled` (the host's composer disabled) and $g's `isSending && !conversation.isSampling && !sawSamplingThisSend` is
  // the host's `sending` (main.jsx: the send request in flight; the running turn is `busy`). n_'s d ("invisible": tap
  // recording): while dictating the dictation bar (waveform + stop) stands in the send cell and the chin mic is hidden.
  const micDimmed = !!(disabled || sending);
  // R4g-composer CP7 (cov0-03): 2.42304.0 c227f4d5e CQ returns null for hideDictation and Code passes
  // hideDictation:!Lf (cc43287c9); shared-8's voice control returns only its portal host when neither dictation
  // nor voice mode is available. This host has neither, so no microphone / voice slot is rendered at all.
  // marlin-chin (U-MARLIN): the marlin Chat conversation's chin is the exception — shared-9 n_ (the relocated cluster's
  // "chin-mic" slot) renders when t_ holds (gO's marlin card passes hideAddMenu: !0, so: dictation or voice is available).
  // The host has dictation (use-composer-dictation.js, source-composer.jsx passes its button as dictationControl) and no
  // voice mode, so BL draws Dictate (settings on right-click) and no voice entry (BL S = voiceModeEnabled && !isAgentMode).
  // Host: with no model the host menu has nothing to pick, so the trigger stays disabled (official Pe is the caller's
  // disabled or loading only).
  // integration-3 review-0 P1: the chin end's call (modelSelector.chin: FQ → AK on the page).
  const { chin } = modelSelector;
  const modelControl = <ChatModelTrigger model={model} effortLabel={effort ? effortLabel : undefined} loading={modelsLoading}
    compact={chin.compact} showChevron={chin.showChevron} textSize={chin.textSize} triggerClassName={chin.triggerClassName}
    disabled={sending || !model} busy={(sending || !model) && busy} onClick={open('model')}
    menu={modelMenu} menuOpen={modelMenuOpen} triggerRef={modelAnchor} onMenuOpenChange={next => {
      // The host toggles its menu state on a repeat open of the same trigger (main.jsx openMenu).
      if (next !== modelMenuOpen) onMenu('model', modelAnchor.current);
    }} />;
  const permissionControl = mode === 'cowork' && <Button variant="ghost" size="xs" aria-label={t('Permission mode')}
    aria-haspopup="menu" disabled={sending || !permission} onClick={open('permission')}>{permissionLabel(permission)}</Button>;
  // Cowork C24 (web-live-482626c0a9 shared-100#lA / shared-36#z0): plain ghost permission control (no icon, no caret)
  // in the Cowork conversation chin leading cluster.
  const coworkPermissionControl = mode === 'cowork' && permission !== undefined
    ? (onPermissionChange
      ? <HubPermissionPicker variant="new-task" align="end" permission={permission} disabled={sending || !permission} onChange={onPermissionChange} />
      : <CdsButton variant="ghost" type="button" aria-label={t('Permission mode')} aria-haspopup="menu"
          disabled={sending || !permission} onClick={open('permission')}><span className="truncate">{permissionLabel(permission)}</span></CdsButton>)
    : null;
  // w13-chatui-composer-tools (K2): shared-8 kF, the "Add files, connectors, and more" trigger (source-chat-tools-menu.jsx).
  // The popup is the host Add menu (onMenu('add')); addMenuOpen (source-composer.jsx `menuKind === "add"`) is kF's
  // isMenuOpen, which drops the tooltip while the menu is open, and the host's aria-expanded.
  // r2 chat-home-r2-01: with `addMenu` (Chat) the trigger is shared-8 wP's `Q.Trigger render: TP` inside its own CDS Dropdown
  // Root / Popup (ChatAddMenu); the open state stays the host's menu "add" (onOpenChange toggles it, as the model menu).
  const addAnchor = useRef(null);
  const addControl = addMenu !== undefined
    ? <ChatAddMenu open={addMenuOpen && !sending} trigger={<ChatAddTrigger ref={addAnchor} isMenuOpen={addMenuOpen} disabled={sending} />}
      onOpenChange={next => { if (next !== addMenuOpen) onMenu('add', addAnchor.current); }}>{addMenu}</ChatAddMenu>
    : <ChatAddTrigger aria-haspopup="menu" aria-expanded={addMenuOpen} isMenuOpen={addMenuOpen} disabled={sending} onClick={open('add')} />;
  const replyLeading = addControl;
  // shared-23 / shared-9: lD's placeholders rotate (uD → dD) only on a new chat's empty editor whose placeholder is lD's
  // first (the caller's own copy, e.g. a running hint, is left alone); the preview overlay wins.
  const rotating = !current && !previewPrompt && !draft && editorNode?.props?.placeholder === t(chatComposerMessages.howCanIHelpYouToday.defaultMessage);
  // 4.16336.0 shared-9 gO → fO → gD → Cm (shared-5 hh = Object.assign(mh, xm), mh → _m). gO wraps the card in its holder
  // `div[data-composer-card-holder]` "relative in-data-cds-dock-masked:bg-page" (data-dictating / data-send-interceptor
  // are unset: the host has no dictation and no send interceptor). fO hands gD these literals, gD passes them on to Cm:
  //   className "px-2 md:px-0"; size `vf() ? "lg" : void 0` (vf = shared-33 Bk, useContext(zk), which shared-23 provides as
  //   shared-33 Rk(chorusUnifiedComposerDesign) — off here, D29/R15 — so no "lg"); cardClassName `clsx(containerClassName,
  //   !xe && "[--cmp-font-size:var(--cds-font-size-heading)]")` with xe = shared-36 Ek(followsTranscriptTextSize ||
  //   holdsMediumTextSize, …), undefined while neither is set (no transcript text-size setting here), so the heading size;
  //   multiline `forceMultiline ? !0 : void 0` (gO: `!Kt || sn || peekCard === !0`, Kt = min-width 768px: the desktop
  //   window is wider, no peek card, so undefined); editorMinLines `twoLineNew ? 2 : void 0` and the Actions gap
  //   `twoLineNew ? ds : void 0` (ds = shared-3 Lp "tight"; gO twoLineNew = cn = isNewConversation && !sn); dropScope
  //   `enableScreenDrop ? "page" : "card"`; variant `incognitoModeEnabled ? "incognito" : void 0`; form `isNewConversation ?
  //   "new" : "reply"`. Those literals come from generated/chat-composer/card.mjs (relink C2 S1). The host keeps its hook classes (source-chat-composer, cds-root) and density next to them; mh's editor
  //   contract (focus, trailingNotch "float", render) is written out below for the local textarea editor.
  // composer U-ALL-FIX-1126 (chat-home-r4-10): gO's root chain around its card holder — `div { role: "presentation",
  // ...shared-26's dock-group spread }` (key composer-root; its key handlers are the host form's; fix2: the root carries
  // data-cds-dock-group too, verifier #1) > dO's shared-3 Bp `fieldset.flex.w-full.min-w-0.flex-col`
  // {data-perf-region: "composer", data-cds-dock-group} > dO's `div.flex.w-full.min-w-0.flex-col` {data-cds-dock-group}
  // (generated/chat-composer/card.mjs chatComposerRootChain). The host's notices stay above, in its form.
  const { root: rootChain, fieldset: fieldsetChain, group: groupChain } = chatComposerRootChain;
  return <>
    <div ref={rootRef} role={rootChain.role} {...{ [rootChain.dockGroupAttribute]: '' }}>
    <fieldset className={fieldsetChain.className} {...{ [fieldsetChain.regionAttribute]: fieldsetChain.region, [fieldsetChain.dockGroupAttribute]: '' }}>
    <div className={groupChain.className} {...{ [groupChain.dockGroupAttribute]: '' }}>
    <div className={chatComposerCard.holderClass} data-composer-card-holder="">
    {/* fO `Ie = Se ? "lg" : void 0`, Se = vf() (shared-33 Bk, context zk): only the new page provides it (shared-23 `zk.Provider
        value: Rk(Ga())`: the marlin gate and not shared-frame Zt "(width < 40rem)"), so U-MARLIN's home card is "lg" and a
        conversation's is not. */}
    <Composer variant={incognito ? chatComposerCard.variant : undefined} form={current ? chatComposerCard.form.reply : chatComposerCard.form.new} busy={busy} disabled={disabled}
      size={cardSize} multiline={dictationBar ? true : undefined}
      onPointerDownCapture={onClearPreview} onKeyDownCapture={onClearPreview} onBeforeInputCapture={onClearPreview}
      className={cdsClassNames(chatComposerCard.className, 'source-chat-composer cds-root')} cardClassName={chatComposerCard.cardFontClass || undefined}
      data-density="comfortable" dropScope={chatComposerCard.dropScope.page} onFileDrop={undefined}
      editor={{ draftStoreKey: scope, minLines, hasDraftText: () => !!draft.trim(), contentKey: draft,
        focus: () => input.current?.focus(), trailingNotch: 'float',
        render: ({ onMeasureTarget, disabled }) => <Editor current={current} mode={mode} busy={busy} preview={!!previewPrompt} rotating={rotating} phrases={newChatPlaceholders()} empty={!draft} node={editorNode} dictationPlaceholder={suggestionGhost ? '' : dictationPlaceholder} answeringQuestion={answeringQuestion} measure={element => { input.current = element; onMeasureTarget(element); }} disabled={disabled} minLines={minLines} size={cardSize} /> }}>
      {/* web-live-482626c0a9 shared-562-D9UCPkKT.js#aS: preview prompt adds whitespace-normal and text-secondary (ideaPreviewClass still carries text-muted-as-secondary until chat lane updates it). */}
      {suggestionGhost && !previewPrompt && <Overlay>{suggestionGhost}</Overlay>}
      {previewPrompt && <Overlay><p className={cdsClassNames(ideaPreviewClass.replace('text-muted-as-secondary', 'text-secondary'), 'whitespace-normal')}>{previewPrompt}</p></Overlay>}
      {attachments && <Attachments>{attachments}</Attachments>}
      {/* web-live-482626c0a9 shared-562-D9UCPkKT.js#oa + #my (modelUnderCard / hubControlsInCard):
          both Home and conversations keep "+" in leading and dictation in trailing inside the card. */}
      <Actions gap={current ? undefined : chatComposerCard.actionsGap} leading={<div className="flex items-center [&_button]:!ms-0">{addControl}</div>}
        trailing={dictationControl && !dictationBar
          ? <div className={cdsClassNames('flex items-center', micDimmed && chatComposerChin.mic.dimmedClass)} data-testid="composer-dictate" inert={micDimmed ? true : undefined}>
            <div className={chatComposerChin.mic.splitClass}>{dictationControl}</div>
          </div> : null}
        send={dictationBar ?? sendAction}
        idle={null} />
      {current && COMPOSER_MARLIN_DESIGN && (mode === 'chat' || mode === 'cowork')
        ? <ChatMarlinChin mode={mode} modelControl={modelControl} extraTrailing={coworkPermissionControl} disclaimer={disclaimer} />
        // chat-home r4-06: the new page's chin is shared-19 kw "unified" — `Chin { open: n, "data-chorus-chin-open": n ? "" :
        // void 0 }`; this host's new-page chin always holds the model control (n true), so the mark is always set there. The
        // new page's card block reads it below 40rem (`dock:has-[[data-chorus-chin-open]]:pb-…`).
        // composer fix2 (新增第 2 / 8 题): the new page draws the hub home chin (HubHomeChin); non-marlin sessions fall back
        // to the host reply chin.
        : current ? <Chin leading={replyLeading} trailing={<>{modelControl}{permissionControl}</>} />
        : <HubHomeChin modelControl={modelControl} permission={permission} permissionDisabled={sending || !permission}
            onPermission={onPermissionChange} workdir={workdir} onFolder={onFolder} projectPicker={projectPicker} disabled={sending} focusInput={focusInput} />}
    </Composer>
    </div>
    </div>
    </fieldset>
    </div>
    <ChatDropCover visible={draggingFiles} ownerWindow={ownerWindow} />
  </>;
}
