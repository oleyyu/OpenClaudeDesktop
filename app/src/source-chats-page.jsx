import React, { useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { CdsButton, CdsButtonGroup, CdsCheckbox, CdsConfirmationDialog, CdsDropdown, CdsRelativeTime, CdsSelectableTable, SessionsActionsRail,
  SessionsArchivedBadge, SessionsHighlight, SessionsMoreButton, SessionsRowLayout, useRowSelection } from './cds-core.mjs';
// cd75b47e6 l (official export t): the list page frame q renders into, one copy via chat-projects (D1);
// 4.16336.0 cd75b47e6-BcflIwff C through chat-projects-v4 (code-routines-v4 holds it), the same layout the Projects page renders.
import { GalleryPageLayout } from './generated/chat-projects-v4/index.mjs';
// The sidebar copy table: 4.16336.0 shared-123-1Hc1RTKl Ah (3.6556.2 shared-78 Sv) through sessions-page-v4, `id() ? kh : Oh`;
// with the hub look off (cds-core HubLookContext, no provider in this host) it is Oh, the chat copy.
import { sidebarMessages } from './generated/sessions-page-v4/index.mjs';
import { useStartIntl } from './source-code-start-adapters.jsx';
import { menuTriggerProps } from './source-menu.jsx';
import { PROJECT_PICKER_MAX_VISIBLE, projectPickerRows } from './source-project-knowledge.jsx';
import { useSourceToasts } from './source-toast.jsx';
import { CHATS_ANNOUNCE_CLEAR_MS, CHATS_ANNOUNCE_DELAY_MS, CHATS_PAGE_DEFAULT_FILTER, CHATS_PAGE_MESSAGES as copy, CHATS_SEARCH_DEBOUNCE_MS,
  chatDeleteDialogCopy, chatDeleteOutcomeToasts, chatIdFromPageHref, chatSearchSnippet, chatsBulkToasts, chatsMoveToast, chatsPageHref, chatsPageKind,
  chatsPageRowKey, chatsPageRows, chatsPageSurfaces, chatsRowNeedsAttention, chatsSelectionTargets, deleteChats, filterChatsPageRows, runChatsBulk,
  searchChatsPageRows, searchRanges, selectChatsRange, sortChatsPageRows } from './chats-page-model.mjs';
import './source-sessions-page.css';

// The Chat / Cowork list page: web-live-482626c0a9 c03be4f3b-DWNcbQcL.js#q (cf2a44518 ChatsPageClient), one "Chats and
// tasks" list. The parts are 4.16336.0 cds-core ones; where the live build restyled them (the row rail and the date take
// text-secondary) the live class string is written here. was: 3.6556.2 c623cddd3 H ("Tasks", Active / Archived / All).
// Host boundary: no Shared filter (claude.ai links), no Code sessions (their page is the Code one), no paging, no groups
// (Chat and Cowork sessions have none here).
const keyboardEntry = event => event?.detail === 0 ? 'first' : undefined;
const LinkContext = React.createContext(null);
// q `ni`: the filter, sort and query a history entry was left with, for going back to it.
const savedViews = new Map();

// q C (shared-37 link): the row's router link, primary and the row's context-menu trigger. A local chat link opens the chat.
function ChatsPageLink({ href, onClick, ...props }) {
  const host = useContext(LinkContext);
  const id = chatIdFromPageHref(href);
  return <a {...props} href={href} data-primary onClick={event => {
    onClick?.(event); if (event.defaultPrevented) return;
    if (id !== null) { event.preventDefault(); host?.open(id); }
  }} onContextMenu={host?.menu && id !== null ? event => { event.preventDefault(); host.menu(id, event.currentTarget); } : undefined} />;
}

// web-live-482626c0a9 c9c7785eb#R (the rail, L.a) and c28b95a2e#oe (the date).
const ROW_RAIL = 'flex shrink-0 items-center gap-sm text-footnote text-secondary transition duration-fast ease-out group-hover/cdsrow:opacity-0 group-has-[:focus-visible]/cdsrow:opacity-0 group-has-[[aria-expanded=true]]/cdsrow:opacity-0 group-data-[selection-mode]/table:!opacity-100';
const ROW_DATE = 'flex-shrink-0 text-body text-secondary first-letter:capitalize';

// c03be4f3b Ii: the row content: the kind (read out only), the title with the query in bold, the Archived badge while All
// is searched, the matched message, then the rail: the "Needs attention" dot and the date.
function ChatsPageRowContent({ row, query, showArchivedBadge, intl }) {
  const snippet = query ? chatSearchSnippet(row, query) : null;
  return <SessionsRowLayout
    leading={<span className="sr-only">{intl.formatMessage(row.ref.kind === 'chat' ? copy.chatRow : copy.coworkRow)}</span>}
    title={row.title ? <SessionsHighlight text={row.title} matches={query ? searchRanges(row.title, query) : undefined} variant="bold" />
      : <span className="text-secondary">{intl.formatMessage(copy.untitled)}</span>}
    titleAccessories={<SessionsArchivedBadge archived={showArchivedBadge && row.isArchived} />}
    subline={snippet ? <span className="truncate text-footnote text-secondary"><SessionsHighlight text={snippet.text} matches={snippet.matches} variant="bold" /></span> : null}
    rail={<div className={ROW_RAIL}>
      {!showArchivedBadge && chatsRowNeedsAttention(row) && <>
        <span aria-hidden className="size-2 shrink-0 rounded-full bg-fill-brand forced-colors:bg-[color:CanvasText]" />
        <span className="sr-only">{intl.formatMessage(copy.needsAttention)}</span>
      </>}
      <span className={ROW_DATE}><CdsRelativeTime date={row.updatedAtMs} locale={intl.locale} /></span>
    </div>} />;
}

// shared-11 OE: the chat delete confirmation. `conversation` is one chat (Delete chat? / Are you sure you want to delete
// this chat?), `conversationIds` a bulk delete (Delete {count} chats? …). On confirm it closes, deletes and reports:
// one chat → "Chat deleted"; a bulk delete → "Deleting {count} chats…" until the run settles, then EE's toasts.
export function ChatDeleteDialog({ open, onClose, onConfirmed, conversation, conversationIds, rowsById, onDelete }) {
  const intl = useStartIntl(), messages = sidebarMessages(), toasts = useSourceToasts();
  const bulk = !!(conversationIds && conversationIds.length > 0);
  const ids = conversationIds || (conversation?.id ? [conversation.id] : []);
  const words = chatDeleteDialogCopy(intl, messages, { count: ids.length, bulk });
  const byId = useMemo(() => rowsById ?? new Map(conversation ? [[conversation.id, { hostSession: conversation }]] : []), [rowsById, conversation]);
  const confirm = () => {
    if (!onDelete || ids.length === 0) { onClose?.(); return; }
    if (!bulk) {
      onClose?.();
      void deleteChats(ids, onDelete, byId).then(outcome => {
        if (outcome.deleted.length) toasts?.add(intl.formatMessage(messages.deleted), { variant: 'neutral', key: `deleted-chat:${ids[0]}` });
        else if (outcome.notDeleted.length > outcome.explained.length) toasts?.add(intl.formatMessage(messages.deleteFailedCount, { count: 1 }), { variant: 'danger' });
        onConfirmed?.(outcome.deleted);
      });
      return;
    }
    onClose?.();
    const pending = toasts?.add(intl.formatMessage(messages.deletingCount, { count: ids.length }), { variant: 'neutral', timeout: Infinity, key: `deleting-chats:${ids[0]}` });
    onConfirmed?.(ids);
    void deleteChats(ids, onDelete, byId).then(outcome => {
      if (pending != null) toasts?.close(pending);
      for (const toast of chatDeleteOutcomeToasts(outcome, { intl, messages })) toasts?.add(toast.message, { variant: toast.variant });
    });
  };
  return <CdsConfirmationDialog open={open} onOpenChange={next => { if (!next) onClose?.(); }} onConfirm={confirm}
    title={words.title} description={words.description} confirmLabel={words.confirmLabel} confirmVariant={words.confirmVariant} />;
}

// ca3da9891 Q (header "title", Z.title): on a narrow page the count and Select all collapse into this checkbox.
const NARROW_HIDDEN = '@max-[700px]:hidden';
const NARROW_LINE = 'contents @max-[700px]:flex @max-[700px]:w-[min(23rem,100cqi)] @max-[700px]:flex-wrap @max-[700px]:items-center @max-[700px]:justify-end @max-[700px]:gap-2 @max-[460px]:w-[100cqi]';
function SelectionLead({ selected, selectable, text, onSelectAll, onClear, intl }) {
  const every = selectable > 0 && selected >= selectable, toggle = every ? onClear : onSelectAll;
  return <div className="@container hidden min-h-control w-0 grow items-center overflow-hidden min-w-7 @max-[700px]:flex">
    <div className={`flex w-7 shrink-0 items-center justify-center self-stretch${selectable > 0 ? ' cursor-interactive' : ''}`}
      onClick={event => { if (selectable > 0 && event.target === event.currentTarget) toggle(); }}>
      <CdsCheckbox size="xs" disabled={selectable === 0} checked={every} indeterminate={selected > 0 && !every} aria-label={intl.formatMessage(copy.selectAll)} onCheckedChange={toggle} />
    </div>
    <span className="text-body text-secondary ms-3 truncate @max-[116px]:sr-only">{text}</span>
    <span aria-hidden className="text-body text-secondary ms-3 hidden @max-[116px]:inline">{selected}</span>
  </div>;
}

// c157492f9 Fe `move`: the Projects button and its picker (c64b53422 Q → shared-27 CD) over the local projects.
function MoveToProjectButton({ targets, projects, disabled, onPick, intl }) {
  const [open, setOpen] = useState(false);
  const current = projects.some(project => project.id === targets.sharedProjectId) ? targets.sharedProjectId : null;
  const label = intl.formatMessage(current ? copy.changeProject : copy.addToProject);
  return <CdsDropdown.Root open={open && !disabled} onOpenChange={setOpen}>
    <CdsDropdown.Trigger disabled={disabled} render={<CdsButton iconOnly icon="Projects" data-testid="recents-bulk-add-to-project" disabled={disabled} aria-label={label} />} />
    <CdsDropdown.SearchablePopup className="min-w-60" align="end" maxVisibleItems={PROJECT_PICKER_MAX_VISIBLE} searchLabel={intl.formatMessage(copy.searchProjects)}>
      {query => {
        const rows = projectPickerRows({ projects, currentProjectId: current, query });
        return <>
          {targets.moveSkips > 0 && <div className="px-2.5 py-sm text-footnote text-secondary">{intl.formatMessage(copy.moveSkips, { count: targets.moveSkips })}</div>}
          {rows.length ? <CdsDropdown.Group>{rows.map(project => <CdsDropdown.Item key={project.id} checked={project.id === current} checkedRole="radio" labelDir="auto"
            onClick={() => { if (project.id !== current) onPick(project); }}>{project.name}</CdsDropdown.Item>)}</CdsDropdown.Group>
            : <div className="px-md py-sm text-footnote text-secondary">{intl.formatMessage(query.trim() ? copy.noProjectMatch : copy.noProjects)}</div>}
        </>;
      }}
    </CdsDropdown.SearchablePopup>
  </CdsDropdown.Root>;
}

// c157492f9 je → Fe: Unarchive, then one joined group of icon buttons. With nothing selected the bar keeps its place,
// invisible, as wide as it would be for the whole list (`placeholder`).
function SelectionActions({ targets, projects, placeholder, disabled, pinning, unarchiving, archiveRef, onPin, onMark, onMove, onArchive, onUnarchive, onDelete, intl }) {
  const off = disabled || placeholder, hidden = placeholder ? 'invisible' : undefined;
  const pin = targets.unpin.length ? { rows: targets.unpin, pinned: false } : targets.pin.length ? { rows: targets.pin, pinned: true } : null;
  const mark = targets.markRead.length ? { rows: targets.markRead, unread: false } : targets.markUnread.length ? { rows: targets.markUnread, unread: true } : null;
  const buttons = [
    pin && onPin && <CdsButton key="pin" iconOnly icon={pin.pinned ? 'Pin' : 'PinSlash'} data-testid={pin.pinned ? 'recents-bulk-pin' : 'recents-bulk-unpin'} disabled={off} busy={pinning}
      onClick={() => onPin(pin.rows, pin.pinned)} aria-label={intl.formatMessage(pin.pinned ? copy.pin : copy.unpin)} />,
    mark && onMark && <CdsButton key="mark" iconOnly icon={mark.unread ? 'EyeSlash' : 'Eye'} data-testid={mark.unread ? 'recents-bulk-mark-unread' : 'recents-bulk-mark-read'} disabled={off}
      onClick={() => onMark(mark.rows, mark.unread)} aria-label={intl.formatMessage(mark.unread ? copy.markUnread : copy.markRead)} />,
    targets.move.length > 0 && onMove && <MoveToProjectButton key="move" targets={targets} projects={projects} disabled={off} onPick={onMove} intl={intl} />,
    targets.archive.length > 0 && onArchive && <CdsButton key="archive" ref={archiveRef} iconOnly icon="Archive" data-testid="recents-bulk-archive" disabled={off} onClick={onArchive} aria-label={intl.formatMessage(copy.archive)} />,
    targets.rows.length > 0 && onDelete && <CdsButton key="delete" iconOnly icon="Trash" data-testid="recents-bulk-delete" disabled={off} onClick={onDelete} aria-label={intl.formatMessage(copy.delete)} />,
  ].filter(Boolean);
  return <>
    {onUnarchive && (targets.unarchive.length > 0 || unarchiving) && <CdsButton variant="secondary" aria-hidden={placeholder || undefined} className={hidden} disabled={off && !unarchiving} busy={unarchiving}
      busyLabel={intl.formatMessage(copy.unarchiving)} onClick={onUnarchive}>{intl.formatMessage(copy.unarchive)}</CdsButton>}
    {buttons.length > 0 && <CdsButtonGroup variant="joined" aria-hidden={placeholder || undefined} className={hidden} aria-label={intl.formatMessage(copy.actions)}>{buttons}</CdsButtonGroup>}
  </>;
}

// Ur: a search announcement is said once it held still for 500 ms and cleared 4 s later.
function useSettledAnnouncement(text) {
  const [said, setSaid] = useState('');
  useEffect(() => {
    if (!text) { setSaid(''); return undefined; }
    let clear;
    const say = setTimeout(() => { setSaid(text); clear = setTimeout(() => setSaid(''), CHATS_ANNOUNCE_CLEAR_MS); }, CHATS_ANNOUNCE_DELAY_MS);
    return () => { clearTimeout(say); clearTimeout(clear); };
  }, [text]);
  return text && said === text ? said : '';
}

/**
 * sessions: the local sessions (main.jsx passes the sidebar's list), metadata: the session metadata (surface, pinned,
 * unread, project), state: the live turn state, loading: the first list load is still pending. merged: Cowork is
 * available, so the list holds chats and tasks; otherwise chats only. onOpen(id), onNew(), onDelete / onArchive /
 * onUnarchive(session), onPin(session, pinned), onMarkUnread(session, unread), onMoveToProject(id, projectId) →
 * Promise (sessionAction), projects (the local projects), onSessionMenu(session, anchor, entry) / menuSessionId: the host
 * row menu, historyKey: the history entry this view belongs to.
 */
export function SourceChatsPage({ sessions = [], metadata = {}, state, loading = false, merged = false, onOpen, onNew, onDelete, onArchive, onUnarchive, onPin, onMarkUnread,
  onMoveToProject, projects = null, onSessionMenu, menuSessionId, historyKey, initialFilter, initialQuery }) {
  const intl = useStartIntl(), toasts = useSourceToasts(), titleId = useId();
  const kind = chatsPageKind(merged), surfaces = chatsPageSurfaces(kind);
  const [saved] = useState(() => (historyKey == null ? null : savedViews.get(historyKey) ?? null));
  const [picked, setFilter] = useState(initialFilter ?? saved?.filter ?? CHATS_PAGE_DEFAULT_FILTER);
  const filter = surfaces.includes(picked) ? picked : CHATS_PAGE_DEFAULT_FILTER;
  const [sortBy, setSortBy] = useState(saved?.sortBy ?? 'type');
  const [input, setInput] = useState(initialQuery ?? saved?.input ?? ''), [query, setQuery] = useState(input.trim());
  useEffect(() => {
    const next = input.trim();
    if (next === '') { setQuery(''); return undefined; }
    const timer = setTimeout(() => setQuery(next), CHATS_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [input]);
  useEffect(() => { if (historyKey != null) savedViews.set(historyKey, { filter, sortBy, input }); }, [historyKey, filter, sortBy, input]);

  const searching = query.length > 0;
  const allRows = useMemo(() => chatsPageRows(sessions, { metadata, merged, state }), [sessions, metadata, merged, state]);
  const rows = useMemo(() => {
    const listed = filterChatsPageRows(allRows, filter, { searching });
    return searching ? sortChatsPageRows(searchChatsPageRows(listed, query), { byType: sortBy === 'type', query }) : listed;
  }, [allRows, filter, searching, query, sortBy]);
  const byId = useMemo(() => new Map(allRows.map(row => [row.ref.id, row])), [allRows]);
  const isLoading = loading && rows.length === 0;

  const selectRef = useRef(null), newRef = useRef(null), archiveRef = useRef(null);
  const selection = useRowSelection(rows, chatsPageRowKey, filter, { restoreFocusRef: selectRef, fallbackFocusRef: newRef });
  const count = selection.selectedKeys.length;
  const [running, setRunning] = useState(null), [pinning, setPinning] = useState(false), [confirming, setConfirming] = useState(null);
  const [confirmed, setConfirmed] = useState({ action: 'archive', count: 0 });
  const placeholder = selection.isActive && count === 0 && running === null;
  const targets = useMemo(() => chatsSelectionTargets(placeholder ? rows.map(chatsPageRowKey) : selection.selectedKeys, byId), [placeholder, rows, selection.selectedKeys, byId]);

  // Shift-click takes a range (q `ke` notes the shift key in the capture phase, `li` keeps the text unselected).
  const shift = useRef(false), anchor = useRef(null);
  const onToggleRow = useCallback(row => {
    const id = row.ref.id, from = anchor.current, range = shift.current;
    anchor.current = id; shift.current = false;
    if (range) selection.setSelectedIds(ids => selectChatsRange(ids, rows.map(chatsPageRowKey), id, from)); else selection.toggle(id);
  }, [selection, rows]);
  const wrapperProps = selection.isActive ? { onMouseDown: event => { if (event.shiftKey) event.preventDefault(); }, onClickCapture: event => { shift.current = event.shiftKey; } } : undefined;

  const openRowMenu = useCallback((id, at, entry) => { const row = byId.get(id); if (row) onSessionMenu?.(row.hostSession, at, entry); }, [byId, onSessionMenu]);
  const link = useMemo(() => ({ open: id => onOpen?.(id), menu: onSessionMenu && !selection.isActive ? (id, at) => openRowMenu(id, at) : null }), [onOpen, onSessionMenu, openRowMenu, selection.isActive]);
  const titleOf = useCallback(row => row.title || intl.formatMessage(copy.untitled), [intl]);
  const renderActions = useCallback(row => {
    if (!onSessionMenu) return null;
    return <SessionsActionsRail><SessionsMoreButton aria-label={intl.formatMessage(copy.moreOptions, { chatName: titleOf(row) })}
      {...menuTriggerProps({ open: menuSessionId === row.ref.id, onOpen: (entry, event) => openRowMenu(row.ref.id, event.currentTarget, entry) })}
      onClick={event => openRowMenu(row.ref.id, event.currentTarget, keyboardEntry(event))} /></SessionsActionsRail>;
  }, [intl, titleOf, menuSessionId, onSessionMenu, openRowMenu]);
  const showArchivedBadge = searching && filter === 'all';
  const renderContent = useCallback(row => <ChatsPageRowContent row={row} query={query} showArchivedBadge={showArchivedBadge} intl={intl} />, [query, showArchivedBadge, intl]);
  const getRowHref = useCallback(row => chatsPageHref(row.ref.id), []);

  const report = (outcome, action, options) => { for (const toast of chatsBulkToasts(outcome, action, intl, options)) toasts?.add(toast.message, { variant: toast.variant }); };
  const pinRows = async (list, pinned) => {
    setPinning(true);
    const outcome = await runChatsBulk(list, session => onPin(session, pinned));
    setPinning(false);
    if (outcome.failed.length) toasts?.add(intl.formatMessage(copy.pinFailed, { pinned: String(pinned), count: outcome.failed.length }), { variant: 'danger' });
  };
  const markRows = (list, unread) => { void runChatsBulk(list, session => onMarkUnread(session, unread)); };
  // The move closes the selection at once (`onMoveStarted: exit`) and reports when it settled.
  const moveRows = async project => {
    const list = targets.move, skipped = targets.moveSkips;
    selection.exit();
    const outcome = await runChatsBulk(list, session => onMoveToProject(session.id, project.id));
    const toast = chatsMoveToast({ moved: outcome.done.length, skipped: skipped + list.length - outcome.done.length, targetName: project.name }, intl);
    if (toast) toasts?.add(toast.message, { variant: toast.variant });
  };
  const ask = action => { setConfirmed({ action, count: action === 'archive' ? targets.archive.length : targets.rows.length }); setConfirming(action); };
  // q $a: Archive and Unarchive keep the bar busy, leave the selection when every row went, else keep what is left.
  const runBulk = async action => {
    if (running) return;
    setRunning(action);
    const outcome = await runChatsBulk(targets[action], action === 'archive' ? onArchive : onUnarchive);
    setConfirming(null); setRunning(null);
    report(outcome, action);
    if (outcome.exit) selection.exit(); else if (action === 'archive') selection.refocus(archiveRef);
  };
  // q Qa: Delete closes the dialog and the selection first; "Deleting …" stays until the run settles.
  const runDelete = async () => {
    const list = targets.rows;
    setConfirming(null); selection.exit();
    if (!list.length) return;
    const pending = toasts?.add(intl.formatMessage(copy.deleting, { count: list.length }), { variant: 'neutral', timeout: Infinity, key: `deleting-items:${list[0].ref.id}` });
    const outcome = await runChatsBulk(list, onDelete);
    if (pending != null) toasts?.close(pending);
    report(outcome, 'delete', { canRetry: outcome.failed.some(row => row.ref.kind === 'chat') });
  };

  const selectedText = intl.formatMessage(copy.selected, { count });
  const resultText = searching && !selection.isActive && !isLoading && input.trim() === query
    ? (rows.length ? intl.formatMessage(copy.matching, { count: rows.length, query }) : intl.formatMessage(copy.noMatch, { query })) : '';
  const announcement = useSettledAnnouncement(resultText);
  const status = selection.isActive ? (running === null && !selection.refocusing ? selectedText : undefined) : announcement || undefined;

  const radio = (label, checked, onSelect) => ({ label: intl.formatMessage(label), checked, checkedRole: 'radio', onSelect });
  const filterAction = { key: 'filter', icon: 'Filter', label: intl.formatMessage(copy.filter), pressed: filter !== CHATS_PAGE_DEFAULT_FILTER,
    items: surfaces.map(surface => radio(copy[surface], filter === surface, () => setFilter(surface))) };
  const search = selection.isActive ? undefined : {
    value: input, onChange: setInput, onClear: () => setInput(''),
    placeholder: intl.formatMessage(copy.searchPlaceholder, { kind }), label: intl.formatMessage(copy.searchLabel),
    expandedActions: <CdsDropdown iconOnly variant="ghost" icon="Sort" align="end" pressed={sortBy !== 'type'} aria-label={intl.formatMessage(copy.sort)}
      disabled={!searching} disabledReason={intl.formatMessage(copy.sortDisabled)}
      items={[radio(copy.sortType, sortBy === 'type', () => setSortBy('type')), radio(copy.sortDate, sortBy === 'date', () => setSortBy('date'))]} />,
  };
  const every = count >= rows.length;
  const actions = selection.isActive ? <div className={NARROW_LINE}>
    <SelectionLead selected={count} selectable={rows.length} text={selectedText} onSelectAll={selection.selectAll} onClear={selection.clear} intl={intl} />
    <span className={`text-body text-secondary me-2 ${NARROW_HIDDEN}`}>{selectedText}</span>
    {rows.length > 0 && <CdsButton variant="secondary" className={NARROW_HIDDEN} onClick={every ? selection.clear : selection.selectAll}>
      <span className="grid justify-items-center">
        <span className="[grid-area:1/1]">{intl.formatMessage(every ? copy.deselectAll : copy.selectAll)}</span>
        <span aria-hidden className="invisible [grid-area:1/1]">{intl.formatMessage(every ? copy.selectAll : copy.deselectAll)}</span>
      </span>
    </CdsButton>}
    <SelectionActions targets={targets} projects={Array.isArray(projects) ? projects : []} placeholder={placeholder} disabled={running !== null} pinning={pinning} unarchiving={running === 'unarchive'}
      archiveRef={archiveRef} onPin={onPin && pinRows} onMark={onMarkUnread && markRows} onMove={onMoveToProject && moveRows} onArchive={onArchive && (() => ask('archive'))}
      onUnarchive={onUnarchive && (() => { void runBulk('unarchive'); })} onDelete={onDelete && (() => ask('delete'))} intl={intl} />
    <CdsButton iconOnly icon="X" variant="ghost" className="ms-1" onClick={selection.exit} aria-label={intl.formatMessage(copy.exitSelection)} />
  </div> : rows.length > 0 ? <CdsButton ref={selectRef} variant="secondary" onClick={() => selection.enter()}>{intl.formatMessage(copy.select)}</CdsButton>
    : isLoading ? <CdsButton variant="secondary" disabled aria-hidden className="invisible">{intl.formatMessage(copy.select)}</CdsButton> : null;
  const primaryAction = selection.isActive ? undefined
    : <CdsButton ref={newRef} variant="primary" className="df-link-card" onClick={() => onNew?.()}>{intl.formatMessage(copy.create)}</CdsButton>;
  // Pi / Fi.
  const emptyState = <div className="flex flex-col items-center gap-xs"><div className="flex min-h-7 items-center"><p className="text-body text-secondary">
    {searching ? intl.formatMessage(copy.noMatch, { query }) : intl.formatMessage(filter === 'archived' ? copy.noArchived : copy.none)}
  </p></div></div>;
  const deletes = confirmed.action === 'delete';
  return <div className="source-sessions-page source-chats-page" data-surface={merged ? 'cowork' : 'chat'}>
    <LinkContext value={link}>
      <GalleryPageLayout contentGap="none" title={<span id={titleId}>{intl.formatMessage(copy.title, { kind })}</span>} status={status}
        iconActions={selection.isActive ? undefined : [filterAction]} search={search} actions={actions} primaryActionCompactIcon="Add" primaryAction={primaryAction}>
        <div role="group" aria-labelledby={titleId} className="flex scroll-mt-(--cds-page-header-scroll-offset) flex-col">
          <CdsSelectableTable data={rows} getRowKey={chatsPageRowKey} getRowHref={getRowHref} getRowLabel={titleOf} selection={selection}
            wrapperProps={wrapperProps} wrapperClassName="@container [&_tbody_tr]:scroll-mt-(--cds-page-header-scroll-offset)"
            onToggleRow={onToggleRow} renderContent={renderContent} renderActions={renderActions} linkComponent={ChatsPageLink}
            emptyState={emptyState} isLoading={isLoading} isFetchingMore={false} isDesktop />
        </div>
        <CdsConfirmationDialog open={confirming !== null} onOpenChange={next => { if (!next) setConfirming(null); }}
          title={intl.formatMessage(deletes ? copy.deleteTitle : copy.archiveTitle)}
          description={intl.formatMessage(deletes ? copy.deleteBody : copy.archiveBody, { count: confirmed.count })}
          confirmLabel={intl.formatMessage(deletes ? copy.delete : copy.archive)} confirmVariant={deletes ? 'danger' : 'primary'}
          onConfirm={() => (deletes ? void runDelete() : runBulk('archive'))} />
      </GalleryPageLayout>
    </LinkContext>
  </div>;
}
