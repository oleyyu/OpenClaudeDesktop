// Native 0.1 Sidebar Section Header with view/sort/move controls (zero src/generated/ imports).
// Persists changes through `sidebar-state` IPC (section-view, section-move, delete-group).
import React, { useState } from 'react';
import { Icon } from './icons';
import { SourceMenu } from './source-menu.jsx';
import { t } from '../electron/i18n/index.mjs';

export function SourceSidebarSectionHeader({
  section,
  label,
  collapsed = false,
  count = 0,
  canMoveUp = false,
  canMoveDown = false,
  onToggleCollapse,
  onPatchView,
  onMove,
  onRename,
  onDelete,
}) {
  const [anchor, setAnchor] = useState(null);
  const isManual = section?.kind === 'manual';
  const isSessions = section?.kind === 'sessions';
  const showMenu = isManual || isSessions;

  return (
    <div
      className="df-section-head"
      data-sidebar-section={section?.id}
      style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 8px 3px', fontSize: 12, color: 'var(--cds-text-muted, var(--app-muted))' }}
    >
      <button
        type="button"
        aria-expanded={!collapsed}
        onClick={onToggleCollapse}
        style={{ display: 'flex', alignItems: 'center', gap: 4, flex: 1, minWidth: 0, textAlign: 'left', color: 'inherit' }}
      >
        <Icon name={collapsed ? 'CaretRight' : 'CaretDown'} size={11} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
        {count > 0 && <span style={{ fontSize: 11, opacity: 0.7 }}>{count}</span>}
      </button>
      {showMenu && (
        <>
          <button
            type="button"
            aria-label={t('Section options')}
            onClick={(event) => { event.stopPropagation(); setAnchor(anchor ? null : event.currentTarget); }}
            style={{ width: 20, height: 20, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: 4, color: 'inherit' }}
          >
            <Icon name="DotsHorizontal" size={13} />
          </button>
          {anchor && (
            <SourceMenu.Popup anchor={anchor} side="bottom" align="end" label={t('Section options')} onClose={() => setAnchor(null)}>
              {onPatchView && (
                <>
                  <SourceMenu.Item onClick={() => { setAnchor(null); onPatchView({ sortBy: 'updated' }); }}>
                    {t('Sort by recent')}
                  </SourceMenu.Item>
                  <SourceMenu.Item onClick={() => { setAnchor(null); onPatchView({ sortBy: 'created' }); }}>
                    {t('Sort by created')}
                  </SourceMenu.Item>
                  <SourceMenu.Item onClick={() => { setAnchor(null); onPatchView({ ascending: !section.ascending }); }}>
                    {section.ascending ? t('Newest first') : t('Oldest first')}
                  </SourceMenu.Item>
                </>
              )}
              {canMoveUp && onMove && (
                <SourceMenu.Item onClick={() => { setAnchor(null); onMove('up'); }}>
                  {t('Move section up')}
                </SourceMenu.Item>
              )}
              {canMoveDown && onMove && (
                <SourceMenu.Item onClick={() => { setAnchor(null); onMove('down'); }}>
                  {t('Move section down')}
                </SourceMenu.Item>
              )}
              {isManual && onRename && (
                <SourceMenu.Item onClick={() => { setAnchor(null); onRename(); }}>
                  {t('Rename group')}
                </SourceMenu.Item>
              )}
              {isManual && onDelete && (
                <SourceMenu.Item onClick={() => { setAnchor(null); onDelete(); }}>
                  {t('Delete group')}
                </SourceMenu.Item>
              )}
            </SourceMenu.Popup>
          )}
        </>
      )}
    </div>
  );
}
