// Native 0.1 bulk worktree disposal confirm dialog (zero 0.2 generated slice imports).
import React from 'react';
import { SourceConfirmationDialog } from './source-dialog.jsx';
import { worktreeConfirmReady } from './worktree-dispose-model.mjs';
import { t, tn } from '../electron/i18n/index.mjs';

const MAX_SHOWN_TITLES = 10;

export function SidebarBulkWorktreeConfirm({
  open,
  onExited,
  sessions,
  more = false,
  guardSince = 0,
  openedAt = 0,
  onConfirm,
  onClose,
}) {
  const titles = Array.isArray(sessions?.titles) ? sessions.titles : [];
  const count = Number.isInteger(sessions?.count) ? sessions.count : titles.length;
  const shown = titles.slice(0, MAX_SHOWN_TITLES);
  const overflow = Math.max(0, count - shown.length);

  const title = tn(count, 'Delete session?', 'Delete {count} sessions?', { count });
  const confirmLabel = tn(count, 'Delete session', 'Delete {count} sessions', { count });
  const body = t('Anything uncommitted may be permanently discarded. Couldn’t check for uncommitted changes in:');

  return (
    <SourceConfirmationDialog
      open={open}
      onExited={onExited}
      className="source-confirm-dialog"
      descriptionClassName="source-confirm-body"
      title={title}
      body={body}
      confirmLabel={confirmLabel}
      confirmVariant="danger"
      initialFocus="cancel"
      onCancel={onClose}
      onConfirm={() => { if (worktreeConfirmReady({ guardSince, openedAt })) onConfirm?.(); }}
    >
      {shown.length > 0 && (
        <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 12, color: 'var(--cds-text-secondary, var(--app-muted))' }}>
          {shown.map((label, index) => <li key={`${index}:${label}`}>{label}</li>)}
          {overflow > 0 && <li>{t('… and {more} more', { more: overflow })}</li>}
        </ul>
      )}
      {more && (
        <p style={{ marginTop: 10, fontSize: 12, color: 'var(--cds-text-muted, var(--app-muted))' }}>
          {t('More sessions with uncommitted changes will follow.')}
        </p>
      )}
    </SourceConfirmationDialog>
  );
}
