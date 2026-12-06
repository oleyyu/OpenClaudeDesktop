// Chat lane (0.3 → 0.1 port): the Chat mode's Chats page (0.3 src/source-chats-page.jsx, c623cddd3 ChatsPageClient).
// 0.1 draws it with the 2.31226.0 parts it already ships, the same ones its Projects page uses: the generated Page /
// PageHeader (title, primary "New chat", search, icon actions), the project session row (title, muted summary line,
// date rail) and the "chats" EmptyState. The header's icon actions are the Active / Archived filter (a radio menu, as
// Projects' Sort menu) and Export chats (source-chat-export.jsx). Each row's ⋯ opens the sidebar's own Chat row menu
// (Mark as unread, Pin, Rename, Delete), so nothing new is learned. No bulk selection (0.3's Select / bulk Delete).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { _ as Page } from './generated/current-chat/c193cfc9b-2wgBbI8O.js';
import { s as EmptyState } from './generated/current-chat/cbef3b9e7-CuJuDnSt.js';
import { i as SessionRow, a as SessionDate } from './generated/current-chat/c75e89812-Cz6W_Gc9.js';
import { SourceSettingsButton as Button } from './source-settings-button.jsx';
import { menuTriggerProps } from './source-menu.jsx';
import { Icon } from './icons';
import { CHATS_PAGE_DEFAULT_FILTER, chatsPageCounts, chatsPageHref, chatsPageRows } from './chats-page-model.mjs';
import { useChatExport } from './source-chat-export.jsx';
import { formatRelative } from './relative-time-model.mjs';
import { t, tn, getLocale } from '../electron/i18n/index.mjs';
import './source-chat-lane.css';

const keyboardEntry = (event) => event?.detail === 0 ? 'first' : undefined;

export function SourceChatsPage({ sessions = [], state = {}, metadata = {}, loading = false, onOpen, onNew, onSessionMenu, menuSessionId, call, rpc, notify, notifyError }) {
  const exporter = useChatExport({ call, rpc, notify: notify ?? (() => {}), notifyError: notifyError ?? (() => {}) });
  const [filter, setFilter] = useState(CHATS_PAGE_DEFAULT_FILTER);
  const [input, setInput] = useState(''), [query, setQuery] = useState('');
  const inputRef = useRef(null), results = useRef(null);
  useEffect(() => { const id = setTimeout(() => setQuery(input.trim()), 200); return () => clearTimeout(id); }, [input]);
  const changeInput = (value) => { setInput(value); if (!value.trim()) setQuery(''); };
  const rows = useMemo(() => chatsPageRows(sessions, { filter, query, metadata, state }), [sessions, filter, query, metadata, state]);
  const counts = useMemo(() => chatsPageCounts(sessions, metadata), [sessions, metadata]);
  const now = Date.now(), locale = getLocale();
  const filterAction = { key: 'filter', icon: 'Filter', label: t('Filter chats'), pressed: filter !== CHATS_PAGE_DEFAULT_FILTER ? true : undefined,
    items: [['active', 'Active'], ['archived', 'Archived']].map(([value, label]) => ({ label: t(label), checkedRole: 'radio', checked: filter === value, onSelect: () => setFilter(value) })) };
  const subtitle = filter === 'archived'
    ? tn(counts.archived, '{count} archived chat', '{count} archived chats')
    : counts.active ? tn(counts.active, 'You have {count} previous chat', 'You have {count} previous chats') : undefined;
  return <div className="surface-chats-page cds-root" data-density="comfortable" data-chats-page="" data-chats-filter={filter}>
    <Page title={t('Chats')} subtitle={subtitle} band="tall-frame" contentGap="lg" primaryActionCompactIcon="Add"
      primaryAction={<Button variant="primary" icon="Add" onClick={() => onNew?.()}>{t('New chat')}</Button>}
      search={{ inputRef, value: input, onChange: changeInput, onClear: () => changeInput(''), placeholder: t('Search your chats...'), label: t('Search your chats'), resultsId: 'chats-page-results',
        onInputKeyDown: (event) => { if (event.key === 'ArrowDown') { event.preventDefault(); results.current?.querySelector('[data-primary]')?.focus(); } } }}
      iconActions={[filterAction, ...(exporter.iconAction ? [exporter.iconAction] : [])]}>
      {loading && !rows.length ? <p role="status" className="text-muted text-body">{t('Loading…')}</p> : !rows.length ? query
        ? <div className="mt-10 text-center text-body text-muted">{t('No chats matching “{search}”', { search: query })}</div>
        : <EmptyState variant="chats" headline={filter === 'archived' ? t('No archived chats') : t('No chats yet')}
          description={filter === 'archived' ? undefined : t('Start a conversation and it will show up here.')}
          ctaLabel={filter === 'archived' ? undefined : t('New chat')} onCtaClick={filter === 'archived' ? undefined : () => onNew?.()} />
        : <ul id="chats-page-results" ref={results} aria-label={t('Chats')} className="chats-page-list flex flex-col"
          onKeyDown={(event) => {
            if (event.key === 'Escape') { event.preventDefault(); inputRef.current?.focus(); return; }
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
            const links = [...event.currentTarget.querySelectorAll('[data-primary]')], at = links.indexOf(document.activeElement);
            if (at < 0) return;
            event.preventDefault();
            links[Math.max(0, Math.min(links.length - 1, at + (event.key === 'ArrowDown' ? 1 : -1)))]?.focus();
          }}>
          {rows.map((row) => {
            const label = row.title || t('Untitled');
            return <li key={row.id} className="chats-page-row" data-chat-id={row.id} data-menu-open={menuSessionId === row.id ? '' : undefined}>
              <a href={chatsPageHref(row.id)} data-primary className="chats-page-link" aria-label={label}
                onClick={(event) => { event.preventDefault(); onOpen?.(row.id); }}>
                <SessionRow title={label}
                  titleAccessories={row.starred ? <Icon name="PinFilled" size={12} className="text-muted shrink-0" aria-label={t('Pinned')} /> : null}
                  subline={row.summary && row.summary !== row.title ? <span className="min-w-0 truncate text-footnote text-muted">{row.summary}</span> : null}
                  rail={<SessionDate className="chats-page-date">{row.running ? t('Running') : row.updatedAtMs ? formatRelative(row.updatedAtMs, now, locale) : ''}</SessionDate>} />
              </a>
              {onSessionMenu && <Button variant="ghost" size="sm" iconOnly icon="DotsHorizontal" className="chats-page-more"
                aria-label={t('More options for {chatName}', { chatName: label })}
                {...menuTriggerProps({ open: menuSessionId === row.id, onOpen: (entry, event) => onSessionMenu(row.hostSession, event.currentTarget, entry) })}
                onClick={(event) => onSessionMenu(row.hostSession, event.currentTarget, keyboardEntry(event))} />}
            </li>;
          })}
        </ul>}
    </Page>
    {exporter.dialog}
  </div>;
}
