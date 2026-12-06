// Native 0.1 inline user message editor (zero src/generated/ imports).
// Uses 0.1's SourceSettingsButton, SourceTooltip, Icon, and --cds-* tokens.
import React, { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Icon } from './icons';
import { SourceSettingsButton } from './source-settings-button.jsx';
import { SourceTooltip } from './source-tooltip.jsx';
import { t } from '../electron/i18n/index.mjs';

let editing = Object.freeze({});
const listeners = new Set();
const publish = (next) => { editing = Object.freeze(next); for (const listener of listeners) listener(); };

export const coworkMessageEdits = Object.freeze({
  start(sessionId, uuid, { entryPoint = 'human_message_hover', modelOverride, draft } = {}) {
    if (!sessionId || !uuid) return;
    publish({ ...editing, [sessionId]: { uuid, entryPoint, modelOverride, draft } });
  },
  clear(sessionId) {
    if (!sessionId || !editing[sessionId]) return;
    const next = { ...editing }; delete next[sessionId]; publish(next);
  },
  get: (sessionId) => editing[sessionId] ?? null,
  subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
});

export function useCoworkMessageEdit(sessionId) {
  return useSyncExternalStore(coworkMessageEdits.subscribe, () => coworkMessageEdits.get(sessionId), () => coworkMessageEdits.get(sessionId));
}

export function editSaveDisabled({
  currentEdit,
  originalText,
  editSubmitted = false,
  requestedModelOverride,
  hasRemovals = false,
  isCoworkSession = true,
  isStreaming = false,
  wigglePending = false,
  hubMutationLocked = false,
  hubEditUnsupported = false,
  orgSendBlocked = false,
  quotaHeld = false,
}) {
  return editSubmitted === true || currentEdit.length === 0 || (currentEdit.trim().length === 0 && currentEdit !== originalText)
    || wigglePending || hubMutationLocked || hubEditUnsupported === true || orgSendBlocked === true || quotaHeld === true
    || (!requestedModelOverride && !hasRemovals && originalText === currentEdit) || (isCoworkSession && isStreaming);
}

export function editNoteKind({ isCoworkSession, queuedResend = false, hideBranchVersionNav = false }) {
  return queuedResend ? 'resend' : isCoworkSession || hideBranchVersionNav ? 'restart' : 'branch';
}

export function editNote(kind) {
  switch (kind) {
    case 'restart': return t('Saving sends this as your latest message and restarts from here.');
    case 'branch': return t('Making changes creates a new branch in the conversation.');
    default: return undefined;
  }
}

export function SourceUserMessageEdit({
  originalText = '',
  request = null,
  isStreaming = false,
  isCoworkSession = true,
  onSave,
  onClose,
  saveOnPlainEnter = true,
}) {
  const [currentEdit, setCurrentEdit] = useState(() => request?.draft ?? originalText);
  const [editSubmitted, setEditSubmitted] = useState(false);
  const requestedModelOverride = request?.modelOverride;
  const field = useRef(null);
  const bodyId = useId();
  const disabled = editSaveDisabled({ currentEdit, originalText, editSubmitted, requestedModelOverride, isCoworkSession, isStreaming });
  const note = editNote(editNoteKind({ isCoworkSession }));

  const finishEdit = () => {
    if (editSubmitted || currentEdit.length === 0 || (currentEdit.trim().length === 0 && currentEdit !== originalText) || typeof onSave !== 'function') return;
    setEditSubmitted(true);
    onSave(currentEdit, { modelOverride: requestedModelOverride, isModelRetry: requestedModelOverride !== undefined, entryPoint: request?.entryPoint });
    onClose?.();
  };
  const save = () => { if (!disabled) finishEdit(); };

  useLayoutEffect(() => {
    const node = field.current;
    if (!node || node.ownerDocument?.activeElement === node) return;
    const end = node.value.length;
    node.setSelectionRange?.(end, end);
    node.focus?.({ preventScroll: true });
    node.scrollTop = node.scrollHeight;
  }, []);

  useEffect(() => { if (request?.draft !== undefined) setCurrentEdit(request.draft); }, [request?.draft]);

  const onKeyDown = (event) => {
    if (event.isComposing || event.nativeEvent?.isComposing || event.keyCode === 229) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose?.();
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey && saveOnPlainEnter && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      save();
      return;
    }
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      save();
    }
  };

  return (
    <div
      className="source-message source-user-message"
      data-user-message-edit=""
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end',
        paddingBottom: 16,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 'var(--cds-message-bubble-measure, 640px)',
          borderRadius: 12,
          border: '1px solid var(--cds-border, var(--app-line))',
          background: 'var(--cds-surface-0, var(--app-bg))',
          padding: '10px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <textarea
          ref={field}
          id={bodyId}
          value={currentEdit}
          rows={Math.min(12, Math.max(2, currentEdit.split('\n').length))}
          aria-label={t('Edit message')}
          onChange={event => setCurrentEdit(event.target.value)}
          onKeyDown={onKeyDown}
          style={{
            width: '100%',
            resize: 'vertical',
            border: 0,
            background: 'transparent',
            color: 'var(--cds-text-primary, var(--app-ink))',
            fontSize: 14,
            lineHeight: 1.5,
            maxHeight: '40vh',
          }}
        />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--cds-text-muted, var(--app-muted))' }}>
            {note && (
              <SourceTooltip content={note}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }} aria-label={t('About saving')}>
                  <Icon name="Info" size={14} />
                  <span>{t('Restarts from here')}</span>
                </span>
              </SourceTooltip>
            )}
          </div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <SourceSettingsButton size="sm" variant="ghost" onClick={onClose}>{t('Cancel')}</SourceSettingsButton>
            <SourceSettingsButton size="sm" variant="primary" disabled={disabled} onClick={save}>{t('Save')}</SourceSettingsButton>
          </div>
        </div>
      </div>
    </div>
  );
}
