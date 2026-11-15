// Chat lane (0.3 → 0.2 port): the Chat mode's Chats page (0.3 src/source-chats-page.jsx, c623cddd3 ChatsPageClient). 0.2
// draws it with the 2.42304.0 sessions page it already ships (source-sessions-page.jsx: generated/code-current
// sessions-page-view / -tabs / -search / -row / -empty), switched from its Code scope to the "chats" kind those
// bindings carry: title "Chats", "Search chats...", the Active / Archived tabs and Chat rows. Each row's ⋯ opens the
// sidebar's own session menu (Pin, Mark as unread, Rename, Export, Archive, Delete), so nothing new is learned.
// The header's icon action exports the chats of a date range (source-chat-export.jsx).
import React, { createContext, useContext, useEffect, useId, useMemo, useState } from 'react';
import { SessionsPageView } from './generated/code-current/sessions-page-view.mjs';
import { SessionsPageTabs } from './generated/code-current/sessions-page-tabs.mjs';
import { SessionsPageEmpty } from './generated/code-current/sessions-page-empty.mjs';
import { sessionsPageSearchProps } from './generated/code-current/sessions-page-search.mjs';
import { SessionsPageRow } from './generated/code-current/sessions-page-row.mjs';
import { useStartIntl } from './source-code-start-adapters.jsx';
import { useSessionsSelection, SessionsMoreButton, SessionsActionsRail } from './source-sessions-primitives.jsx';
import { menuTriggerProps } from './source-menu.jsx';
import { CHATS_PAGE_DEFAULT_FILTER, CHATS_PAGE_FILTERS, chatIdFromPageHref, chatsPageHref, chatsPageRows } from './chats-page-model.mjs';
import { useChatExport } from './source-chat-export.jsx';
import './source-sessions-page.css';

const keyboardEntry = (event) => event?.detail === 0 ? 'first' : undefined;
const PageNavigation = createContext(null), none = [];
// The kind the generated parts switch on: `t`/`x`/`v` false and `g` "chats" (gd's "{kind, select, … chats {Chats} …}").
const CHATS_SCOPE = { t: false, x: false, v: false, g: 'chats' };

function ChatsPageLink({ href, onClick, ...props }) {
  const onOpen = useContext(PageNavigation);
  return <a {...props} href={href} data-primary onClick={(event) => {
    onClick?.(event); if (event.defaultPrevented) return;
    const id = chatIdFromPageHref(href); if (id !== null) { event.preventDefault(); onOpen?.(id, event); }
  }} />;
}

export function SourceChatsPage({ sessions = [], state = {}, metadata = {}, loading = false, onOpen, onNew, onSessionMenu, menuSessionId, call, rpc, notify, notifyError }) {
  const exporter = useChatExport({ call, rpc, notify: notify ?? (() => {}), notifyError: notifyError ?? (() => {}) });
  const intl = useStartIntl(), tabsId = useId(), panelId = `${tabsId}-panel`;
  const [filter, setFilter] = useState(CHATS_PAGE_DEFAULT_FILTER);
  const [input, setInput] = useState(''), [query, setQuery] = useState('');
  useEffect(() => { const id = setTimeout(() => setQuery(input.trim()), 300); return () => clearTimeout(id); }, [input]);
  const changeInput = (value) => { setInput(value); if (!value.trim()) setQuery(''); };
  const rows = useMemo(() => chatsPageRows(sessions, { filter, query, metadata, state }), [sessions, filter, query, metadata, state]);
  // No bulk selection here (0.3's Select / bulk Delete is left out): the hook stays inactive with no selectable rows.
  const selection = useSessionsSelection(none, (row) => row.ref.id, filter);
  const tabs = SessionsPageTabs({ surface: filter, onSurface: setFilter, intl, tabsId, panelId, I: CHATS_PAGE_FILTERS, O: CHATS_PAGE_DEFAULT_FILTER,
    filterLabel: intl.formatMessage({ defaultMessage: 'Filter by', id: '/lwQDxsM2S' }), selection, bulkMenu: false });
  const search = sessionsPageSearchProps({ value: input, onChange: changeInput, intl, sortItems: [], hasQuery: !!query, ...CHATS_SCOPE });
  const renderActions = (row) => onSessionMenu ? <SessionsActionsRail><SessionsMoreButton
    aria-label={intl.formatMessage({ defaultMessage: 'More options for {chatName}', id: 'ukZKEVU02W' }, { chatName: row.title || intl.formatMessage({ defaultMessage: 'Untitled', id: '3kbIhS7KZS' }) })}
    {...menuTriggerProps({ open: menuSessionId === row.ref.id, onOpen: (entry, event) => onSessionMenu(row.hostSession, event.currentTarget, entry) })}
    onClick={(event) => onSessionMenu(row.hostSession, event.currentTarget, keyboardEntry(event))} /></SessionsActionsRail> : null;
  return <PageNavigation.Provider value={onOpen}><div className="source-sessions-page source-chats-page" data-chats-page="" onClick={(event) => {
    if (event.defaultPrevented) return;
    if (event.target.closest?.('a[href="#new"]')) { event.preventDefault(); onNew?.(); }
  }}>
    <SessionsPageView tabs={tabs} search={search} loading={loading} surface={filter} newHref="#new" panelId={panelId} tabsId={tabsId}
      hasQuery={!!query} rows={rows} getRowKey={(row) => row.ref.id} getRowHref={(row) => chatsPageHref(row.ref.id)}
      getRowLabel={(row) => row.title || intl.formatMessage({ defaultMessage: 'Untitled', id: '3kbIhS7KZS' })} selection={selection}
      bulkMenu={false} selectableRows={none} countText={null} selectedCount={0}
      renderContent={(row) => <SessionsPageRow session={row} lowerQuery={query.toLowerCase()} showArchivedBadge={false} />}
      renderActions={renderActions} linkComponent={ChatsPageLink} emptyState={<SessionsPageEmpty query={query} surface={filter} t={false} />} intl={intl} {...CHATS_SCOPE}
      // gd hands CdsPage its one icon action (`ir`) when its list (`rr`, the Code page's sort choices) has two or more
      // entries; the Chats page sorts by date only, so the export action stands in for both.
      {...(exporter.iconAction ? { rr: [exporter.iconAction, exporter.iconAction], ir: exporter.iconAction } : {})} />
    {exporter.dialog}
  </div></PageNavigation.Provider>;
}
