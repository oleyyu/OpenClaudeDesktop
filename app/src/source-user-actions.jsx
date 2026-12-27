import { buttonPressHandlers } from './button-press.mjs';
// Ordinary user-message actions row. The row always occupies one control
// height (24px) so that revealing controls never moves the following turn;
// until the turn is interacted with, only an aria-hidden reservation and a
// keyboard-reachable "Show message actions" sentinel exist. Copy writes the
// canonical user text exactly. BY (scroll-messages-current.js:39683) puts the
// OY timestamp BEFORE Copy; locally it is the turn's Codex startedAt and is
// omitted when that is null. After Copy: Rewind to here (jY, :33919
// ArrowCounterClockwise; disabled with its reason while the agent works) and
// Fork from here (wi.Action ArrowSplitRight), only where the caller says the
// session can do them (message-actions-model.mjs userMessageActions).
import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './icons.jsx';
import { SourceTooltip, SourceTooltipGroup } from './source-tooltip.jsx';
import { createTurnClipboardFeedback, preventRepeatedSelection, turnFooterKeyIndex } from './turn-footer-behavior.mjs';
import { clipboardEnvironment, writeClipboardPayload } from './clipboard-payload.mjs';
import { markdownToClipboardHtml } from './rich-copy-html.mjs';
import { SourceTimestamp } from './source-timestamp.jsx';
// w13-close-chat-messages: cc1aae219 lI, generated (chat-messages version-selector), for a Chat prompt's versions.
import { ChatVersionSelector } from './generated/chat-messages-v4/index.mjs';
import { showVersionNav } from './chat-branches-model.mjs';
import './source-user-actions.css';
import { getLocale, t } from '../electron/i18n/index.mjs';
// chat-conversation r2-04: a Chat prompt's toolbar is cc1aae219's `Ff.Actions` (shared-3 Bd.Actions = shared-2 `t`, the
// MessageActions compound working-line-v4 generates as m7, the reply toolbar's too) with the official Retry (ChatRetryAction).
import { m7 as MessageActions } from './generated/working-line-v4/shared-2.mjs';
import { ChatRetryAction } from './generated/chat-messages-v4/index.mjs';
import { CdsDisabledReason } from './cds-core.mjs';

function useCoarseInput(root) {
  const [coarse, setCoarse] = useState(false);
  useLayoutEffect(() => {
    const media = root.current?.ownerDocument.defaultView?.matchMedia?.('(pointer: coarse), (hover: none)');
    if (!media) return;
    const changed = () => setCoarse(media.matches);
    changed(); media.addEventListener('change', changed);
    return () => media.removeEventListener('change', changed);
  }, [root]);
  return coarse;
}

function useUserCopyFeedback(identity, text, button) {
  const [state, setState] = useState('idle');
  const controller = useRef(null);
  useLayoutEffect(() => {
    const feedback = createTurnClipboardFeedback({
      trim: false,
      // Rich text/plain + text/html write with silent plain fallback; the HTML
      // is derived at click time from the same Markdown as the plain payload.
      write: payload => writeClipboardPayload(clipboardEnvironment(button.current), payload),
      getHtml: markdownToClipboardHtml,
      onState: setState,
    });
    controller.current = feedback;
    return () => { controller.current = null; feedback.dispose(); };
  }, [button]);
  useLayoutEffect(() => { controller.current?.setContent(identity, text); }, [identity, text]);
  return { state, copy: () => controller.current?.copy() };
}

// wi.Action: a ghost icon button with its label as the tooltip; a disabled one (jY under Wr) explains why instead.
// cd5a31703 NI / PI (:25793-25843): an enabled Rewind / Fork also explains itself — the tooltip's detail line and the
// button's aria-description (EI.rewind / EI.fork); a disabled Rewind shows only its reason.
function UserAction({ icon, label, detail = null, onClick = null, disabledReason = null, action, testId }) {
  const disabled = typeof onClick !== 'function';
  return <SourceTooltip content={label} detail={disabled ? undefined : detail || undefined} automatic={true} hoverable={false} disabledReason={disabled ? disabledReason || undefined : undefined}>
    <button type="button" className="sua-copy sua-action" data-cds="Button" data-variant="ghost" data-cds-icon-only="" data-cds-ghost=""
      data-message-action={action} data-testid={testId} aria-label={label} aria-description={disabled ? undefined : detail || undefined} disabled={disabled} tabIndex={-1}
      {...buttonPressHandlers}
      onClick={disabled ? undefined : () => onClick()}>
      <span className="sua-button-backdrop" aria-hidden="true"><span data-cds-part="paint" /></span>
      <Icon name={icon} size={16} />
    </button>
  </SourceTooltip>;
}

function UserActions({ identity, itemId, text, startedAtMs, interacted, rewind = null, onFork = null, chat = null }) {
  const root = useRef(null), copyButton = useRef(null), focusRequested = useRef(false);
  const [latched, setLatched] = useState(false);
  const coarse = useCoarseInput(root);
  const mounted = latched || interacted || coarse;
  const statusId = useId();
  const { state, copy } = useUserCopyFeedback(identity, text, copyButton);
  useLayoutEffect(() => { if (mounted) setLatched(true); }, [mounted]);
  useLayoutEffect(() => {
    if (!mounted || !focusRequested.current) return;
    focusRequested.current = false;
    copyButton.current?.focus();
  }, [mounted]);
  const showActions = () => { focusRequested.current = true; setLatched(true); };
  const copied = state === 'copied', failed = state === 'error';
  const announcement = copied ? t('Copied') : failed ? t('Couldn’t copy to the clipboard. Try again.') : '';
  // w13-close-chat-messages (chatui-message-actions-01 / chatfn-branches-03): a Chat prompt's row is s4's
  // `Ic.Actions {"data-testid":"user-message-actions"}`: [Timestamp, Sn] with Sn's `pn` (Ia "user-message-retry") and
  // `hn` (Ic.EditAction "user-message-edit") before `gn` (Ic.CopyAction) and `yn` (lI, sender "human") after them.
  const chatVersions = chat?.versions && typeof chat.onVersion === 'function' && showVersionNav({ optionCount: chat.versions.nOptions }) ? chat.versions : null;
  return <div ref={root} className="sua-row" data-user-actions-id={itemId} data-testid={chat ? 'user-message-actions' : undefined}>
    {!mounted ? <div className="sua-deferred" data-find-omitted="">
      <span className="sua-placeholder" aria-hidden="true" />
      <button type="button" className="sua-show-actions sr-only" onFocusCapture={showActions}
        onClick={showActions}>{t("Show message actions")}</button>
    </div> : <div className="sua-toolbar" data-cds="MessageActions" data-reveal="fade"
      role="toolbar" aria-label={t("Message actions")} tabIndex={-1}
      onKeyDown={event => {
        // Roving focus over Copy and, where offered, Rewind to here / Fork from here.
        const buttons = [...event.currentTarget.querySelectorAll('button:not(:disabled)')];
        const index = turnFooterKeyIndex(event, { count: buttons.length,
          current: buttons.indexOf(event.currentTarget.ownerDocument.activeElement),
          rtl: event.currentTarget.ownerDocument.defaultView.getComputedStyle(event.currentTarget).direction === 'rtl' });
        if (index !== null) { event.preventDefault(); buttons[index]?.focus(); }
      }}>
      <SourceTooltipGroup>
        {startedAtMs != null && <SourceTimestamp dateMs={startedAtMs} />}
        {typeof chat?.onRetry === 'function' && <UserAction action="retry" testId="user-message-retry" icon="ArrowClockwise" label={t("Retry")} onClick={chat.onRetry} />}
        {typeof chat?.onEdit === 'function' && <UserAction action="edit" testId="user-message-edit" icon="Edit" label={t("Edit")} onClick={chat.onEdit} />}
        <SourceTooltip content={t("Copy")} automatic={true} hoverable={false}>
          <button ref={copyButton} type="button" className="sua-copy" data-cds="Button" data-variant="ghost"
            data-cds-icon-only="" data-cds-ghost=""
            aria-label={t("Copy")} aria-describedby={failed ? statusId : undefined} tabIndex={0}
            onMouseDown={event => {
              const editable = Boolean(event.target.closest?.("input:not([type='hidden']):not([disabled]),[contenteditable]:not([contenteditable='false']),textarea:not([disabled])"));
              if (preventRepeatedSelection({ detail: event.detail, button: event.button, editable })) event.preventDefault();
            }}
            {...buttonPressHandlers}
            onClick={() => { void copy(); }}>
            <span className="sua-button-backdrop" aria-hidden="true"><span data-cds-part="paint" /></span>
            <Icon name={copied ? 'Check' : 'Copy'} size={16} />
          </button>
        </SourceTooltip>
        {/* R4i-cowork CW3: a Cowork session's 2.42304.0 cc1aae219 DN — ghost icon-only ArrowCounterClockwise,
            "data-testid":"user-message-rewind", aria-label formatMessage(r_().restartFromHere) (shared-78 lHlImYcnSM
            "Restart conversation from here"), onClick e(t) = mk's mo. DN carries no detail line. */}
        {rewind?.kind === 'restart' && <UserAction action="restart" testId="user-message-rewind" icon="ArrowCounterClockwise"
          label={t("Restart conversation from here")} onClick={rewind.onClick ?? null} />}
        {/* R4i-cowork CW4: cc1aae219 `xe.showEdit&&o&&y(Hs.EditAction,{"data-testid":"user-message-edit",…,onClick:()=>{…o()}})`
            — shared-2 pX: ghost icon-only "Edit", aria-label G("edit","Edit"); `o` is VY's startEdit (the editor opens). */}
        {rewind?.kind === 'restart' && typeof rewind.edit === 'function' && <UserAction action="edit" testId="user-message-edit" icon="Edit"
          label={t("Edit")} onClick={rewind.edit} />}
        {/* ce21b32e2 (18.57950.2): a Code prompt of a session that can rewind is edited in place; saving asks 'Rewind and
            send this edit?' (the caller's rewind.edit opens the editor). */}
        {rewind && rewind.kind !== 'restart' && typeof rewind.edit === 'function' && <UserAction action="edit" testId="user-message-edit" icon="Edit"
          label={t("Edit")} onClick={rewind.edit} />}
        {rewind && rewind.kind !== 'restart' && <UserAction action="rewind" icon="ArrowCounterClockwise" label={t("Rewind to here")} detail={t("Removes this message and everything after it.")}
          onClick={rewind.onClick ?? null} disabledReason={rewind.disabledReason} />}
        {typeof onFork === 'function' && <UserAction action="fork" icon="ArrowSplitRight" label={t("Fork from here")}
          detail={t("Starts a new session from this point. This one stays as it is.")} onClick={onFork} />}
        {chatVersions && <ChatVersionSelector message={{ ...chatVersions, sender: 'human' }} changeDisplayedConversationPath={chat.onVersion} />}
      </SourceTooltipGroup>
      <span id={statusId} className="sua-status sr-only" role="status">{announcement}</span>
    </div>}
  </div>;
}

// chat-conversation r2-04: cc1aae219's sent prompt (n !== "head"):
//   _(Ff.Actions, { "data-testid": "user-message-actions", ref: Rn, wrap: !0, defer: Fe, alwaysVisible: Pn, showActionsLabel: Nn,
//     children: [E.created_at && !Oe && m(Ff.Timestamp, { date: E.created_at, locale: vt.locale }), kn] })
//   kn = [bn, xn, Sn, wn, rn, Tn, En, Dn, On]: bn `Ie.showHumanRetry && m(om, {"data-testid": "user-message-retry", blocked, blockedReason,
//   onRetry})`, xn rewind (not offered on Chat), Sn `m(Ff.EditAction, {...$Y ({"data-message-edit": ""}), "data-testid": "user-message-edit",
//   …, onClick})`, wn `m(Ff.CopyAction, {"data-testid": "user-message-copy", onClick: Qe, getText: Yt, getRichText})`, Dn the version
//   selector xM. Fe = t.deferActions === !0 && … (ca2ef848d passes deferActions: !0; a loaded row never streamed: true);
//   Pn = qN(…) (the rowActionExtras gate, off here: false); Nn = fM(Mn) "Show message actions for {heading}", Mn "You said: {prompt}".
// chat-conversation r4-05 (fix2): cc1aae219 hands zn to Ff as a direct child (`children: [ir, ar, Qt && !Zt && zn]`), and
// shared-3 Bd sorts its children by element type (Wd: `Fd(e, Ts)`, Ts = cds-core's shared-2 m7), so inside the UserMessage
// shell the row is built from cds-core's `UserMessage.Actions` (`Actions`) by this hook-free element builder, not wrapped
// in a component. Same module code as working-line-v4's m7 (both are the official shared-2 export), another binding.
// fix4 (failed-toolbar): cc1aae219 `Fe = t.deferActions === !0 && !E.sendFailed && !Pe && (C || !Ne)` — a send that
// failed mounts its toolbar at once (no deferred trigger); a pending send and a delivered prompt stay deferred.
export function chatUserActionsElement({ itemId, text, startedAtMs, chat, heading, interacted = false, sendFailed = false, Actions = MessageActions, key = undefined }) {
  const chatVersions = chat?.versions && typeof chat.onVersion === 'function' && showVersionNav({ optionCount: chat.versions.nOptions }) ? chat.versions : null;
  return <Actions key={key} data-testid="user-message-actions" data-user-actions-id={itemId} wrap={true} defer={!interacted && !sendFailed} alwaysVisible={false}
    showActionsLabel={heading ? t('Show message actions for {heading}', { heading }) : undefined}>
    {startedAtMs != null && <Actions.Timestamp date={startedAtMs} locale={getLocale()} revealOnHover={true} />}
    {typeof chat?.onRetry === 'function' && <ChatRetryAction data-testid="user-message-retry" blocked={false} onRetry={() => chat.onRetry()} />}
    {typeof chat?.onEdit === 'function' && <Actions.EditAction data-message-edit="" data-testid="user-message-edit" onClick={() => chat.onEdit()} />}
    {/* U-ALL-FIX-1126 (transcript lane): cc1aae219 wn — a prompt with no text (an image-only one) keeps a disabled Copy
        behind its reason, `Xt ? m(J, { reason: "This message has no text to copy." (7JQpzXcbtt), children:
        m(Ff.CopyAction, { "data-testid": "user-message-copy", disabled: !0, getText: Yt }) }) : m(Ff.CopyAction, …)`
        (J = shared-frame od, cds-core CdsDisabledReason). */}
    {text ? <Actions.CopyAction data-testid="user-message-copy" getText={() => text ?? ''}
      getRichText={() => { try { return markdownToClipboardHtml(text ?? ''); } catch { return ''; } }} />
      : <CdsDisabledReason reason={t('This message has no text to copy.')}>
        <Actions.CopyAction data-testid="user-message-copy" disabled getText={() => ''} />
      </CdsDisabledReason>}
    {chatVersions && <ChatVersionSelector message={{ ...chatVersions, sender: 'human' }} changeDisplayedConversationPath={chat.onVersion} />}
  </Actions>;
}
// Whether a Chat prompt's row is the official toolbar (the branch SourceUserActions takes for it).
export const isChatUserActions = ({ chat = null, rewind = null, onFork = null } = {}) => !!chat && !rewind && !onFork;
// The element builder reads only these props (never `key`: React warns when a component reads props.key).
function ChatUserActions({ itemId, text, startedAtMs, chat, heading, interacted }) {
  return chatUserActionsElement({ itemId, text, startedAtMs, chat, heading, interacted });
}

/** Mounted by the user article only when the message has copyable text. The
 * article owns the pointer/focus latch and the hover reveal scope. */
// rewind: null (not offered) | {onClick} | {disabledReason} (offered, unavailable while the agent works)
//   | {kind: 'restart', onClick} (a Cowork session's Restart conversation from here, R4i-cowork CW3); onFork: null | fn.
// chat: null off Chat | { onRetry: fn|null, onEdit: fn|null, versions: lI's {selectedOption, nOptions, previous, next}|null, onVersion }
//   (source-chat-message-actions.jsx useChatBranches forUserTurn).
export function SourceUserActions({ sessionKey, itemId, text = '', startedAtMs = null, interacted = false, rewind = null, onFork = null, chat = null, heading = null }) {
  const identity = JSON.stringify(['user', sessionKey, itemId]);
  if (isChatUserActions({ chat, rewind, onFork })) return <ChatUserActions key={identity} itemId={itemId} text={text} startedAtMs={startedAtMs} chat={chat} heading={heading} interacted={interacted} />;
  return <UserActions key={identity} identity={identity} itemId={itemId} text={text} startedAtMs={startedAtMs} interacted={interacted} rewind={rewind} onFork={onFork} chat={chat} />;
}
