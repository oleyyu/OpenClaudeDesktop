// Native 0.1 Sessions management page (active & archived Code sessions; zero src/generated/ imports).
import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from './icons';
import { SourceSettingsButton } from './source-settings-button.jsx';
import { SourceSelect } from './source-select.jsx';
import { SourceMenu } from './source-menu.jsx';
import { buildSessionsPageRows } from './sessions-page-model.mjs';
import { readSessionsPageSearch, rememberSessionsPageSearch } from './sessions-page-search-state.mjs';
import { folderName } from './host-path-model.mjs';
import { t, tn } from '../electron/i18n/index.mjs';
import './source-sessions-page.css';

function formatRelative(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const diff = Math.max(0, Date.now() - ms);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return t('Just now');
  if (mins < 60) return t('{count}m ago', { count: mins });
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return t('{count}h ago', { count: hrs });
  const days = Math.floor(hrs / 24);
  if (days < 30) return t('{count}d ago', { count: days });
  return new Date(ms).toLocaleDateString();
}

export function SourceSessionsPage({
  surface = 'code',
  historyKey = '',
  accountScope = null,
  sessions = [],
  metadata = {},
  activeIds = null,
  onSurfaceChange,
  onOpenSession,
  onNewSession,
  onArchiveSession,
  onUnarchiveSession,
  onDeleteSession,
  onTogglePin,
}) {
  const restored = readSessionsPageSearch(historyKey, accountScope);
  const [query, setQuery] = useState(restored?.input ?? '');
  const [sortBy, setSortBy] = useState(restored?.sortBy ?? 'recent');
  const [menuRow, setMenuRow] = useState(null);

  useEffect(() => {
    const saved = readSessionsPageSearch(historyKey, accountScope);
    setQuery(saved?.input ?? '');
    setSortBy(saved?.sortBy ?? 'recent');
  }, [historyKey, accountScope]);

  useEffect(() => {
    rememberSessionsPageSearch(historyKey, query, sortBy, accountScope);
  }, [historyKey, query, sortBy, accountScope]);

  const rows = useMemo(
    () => buildSessionsPageRows({ sessions, metadata, surface, query, sortBy, activeIds }),
    [sessions, metadata, surface, query, sortBy, activeIds],
  );

  return (
    <section className="ssp-page" aria-label={t('Sessions')} data-sessions-page={surface}>
      <header className="ssp-header">
        <div className="ssp-title-row">
          <h1 className="ssp-title">{t('Sessions')}</h1>
          {onNewSession && (
            <SourceSettingsButton variant="primary" size="sm" onClick={onNewSession}>
              {t('New session')}
            </SourceSettingsButton>
          )}
        </div>
        <div className="ssp-toolbar">
          <div className="ssp-tabs" role="tablist" aria-label={t('Session filter')}>
            <button
              type="button"
              role="tab"
              aria-selected={surface === 'code'}
              className={`ssp-tab${surface === 'code' ? ' ssp-tab-active' : ''}`}
              onClick={() => onSurfaceChange?.('code')}
            >
              {t('Active')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={surface === 'archived'}
              className={`ssp-tab${surface === 'archived' ? ' ssp-tab-active' : ''}`}
              onClick={() => onSurfaceChange?.('archived')}
            >
              {t('Archived')}
            </button>
          </div>
          <div className="ssp-controls">
            <div className="ssp-search">
              <Icon name="Search" size={14} className="ssp-search-icon" />
              <input
                type="search"
                className="ssp-search-input"
                value={query}
                placeholder={t('Search sessions…')}
                aria-label={t('Search sessions')}
                onChange={event => setQuery(event.target.value)}
              />
            </div>
            <SourceSelect
              label={t('Sort sessions')}
              value={sortBy}
              items={[
                { value: 'recent', label: t('Most recent') },
                { value: 'created', label: t('Created') },
                { value: 'title', label: t('Title') },
              ]}
              onChange={setSortBy}
            />
          </div>
        </div>
      </header>

      <div className="ssp-list" role="list">
        {rows.length === 0 ? (
          <div className="ssp-empty">
            {query.trim()
              ? t('No matching sessions.')
              : surface === 'archived'
                ? t('No archived sessions.')
                : t('No sessions yet.')}
          </div>
        ) : (
          rows.map(row => (
            <div key={row.id} role="listitem" className="ssp-row" data-session-row={row.id}>
              <button type="button" className="ssp-row-main" onClick={() => onOpenSession?.(row.id)}>
                <span className="ssp-row-title-line">
                  {row.running && <span className="ssp-dot ssp-dot-running" aria-label={t('Working')} />}
                  {!row.running && row.unread && <span className="ssp-dot ssp-dot-unread" aria-label={t('Unread')} />}
                  <span className="ssp-row-title">{row.title}</span>
                  {row.pinned && <Icon name="PinFilled" size={12} className="ssp-pin-icon" />}
                </span>
                <span className="ssp-row-meta">
                  {row.cwd && <span className="ssp-row-folder" title={row.cwd}>{folderName(row.cwd)}</span>}
                  {row.updatedAtMs > 0 && <span className="ssp-row-time">{formatRelative(row.updatedAtMs)}</span>}
                </span>
              </button>
              <button
                type="button"
                className="ssp-row-menu-btn"
                aria-label={t('Session options')}
                onClick={event => { event.stopPropagation(); setMenuRow(prev => (prev?.row.id === row.id ? null : { row, anchor: event.currentTarget })); }}
              >
                <Icon name="DotsHorizontal" size={15} />
              </button>
            </div>
          ))
        )}
      </div>

      {rows.length > 0 && (
        <footer className="ssp-footer">
          {tn(rows.length, '{count} session', '{count} sessions', { count: rows.length })}
        </footer>
      )}

      {menuRow && (
        <SourceMenu.Popup anchor={menuRow.anchor} side="bottom" align="end" label={t('Session options')} onClose={() => setMenuRow(null)}>
          <SourceMenu.Item onClick={() => { const id = menuRow.row.id; setMenuRow(null); onOpenSession?.(id); }}>
            {t('Open')}
          </SourceMenu.Item>
          {onTogglePin && !menuRow.row.archived && (
            <SourceMenu.Item onClick={() => { const id = menuRow.row.id; setMenuRow(null); onTogglePin(id); }}>
              {menuRow.row.pinned ? t('Unpin') : t('Pin')}
            </SourceMenu.Item>
          )}
          {menuRow.row.archived ? (
            onUnarchiveSession && (
              <SourceMenu.Item onClick={() => { const id = menuRow.row.id; setMenuRow(null); onUnarchiveSession(id); }}>
                {t('Unarchive')}
              </SourceMenu.Item>
            )
          ) : (
            onArchiveSession && (
              <SourceMenu.Item onClick={() => { const id = menuRow.row.id; setMenuRow(null); onArchiveSession(id); }}>
                {t('Archive')}
              </SourceMenu.Item>
            )
          )}
          {onDeleteSession && (
            <SourceMenu.Item onClick={() => { const id = menuRow.row.id; setMenuRow(null); onDeleteSession(id); }}>
              {t('Delete')}
            </SourceMenu.Item>
          )}
        </SourceMenu.Popup>
      )}
    </section>
  );
}
