import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { _ as Page } from './generated/current-chat/c193cfc9b-2wgBbI8O.js';
import { s as EmptyState } from './generated/current-chat/cbef3b9e7-CuJuDnSt.js';
import { SourceSettingsButton as Button } from './source-settings-button.jsx';
import { SourceSelect } from './source-select.jsx';
import { Icon } from './icons';
import {
  ALL_SOURCES, defaultCore, folderName, groupSessions, importAnswer, importedNotice, installedCores, messageCountLabel, pageLoadId,
  previewRows, relativeTimeLabel, resumePendingImport, runImport, scannedLocations, sessionTime, sessionTitle, sourceFilters, sourceLabel,
} from './import-history-model.mjs';
import { t } from '../electron/i18n/index.mjs';
import './source-import-history.css';

// Code mode's Import Chat History page (the sidebar row that replaced Artifacts): conversations other coding agents
// keep on this Mac (main's desktop:call "chat-import", analysis DESIGN.md), a read-only preview of the selected one,
// and Continue in <core>, which imports a copy into that core (switching to it first) and opens the new session.
// Built like SourceProjects: the generated Page header (title, subtitle, search) and EmptyState in a comfortable
// cds-root. The list is a roving listbox: arrows move, Enter (or a click) previews. Search and the source filter run
// in main (`list` {query, sources, offset}: every source scanned, counts per source for the search); the page shows
// one page of LIST_LIMIT rows at a time with Show more.
const LIST_LIMIT = 500;
const SEARCH_DELAY = 250;
const sessionStore = () => { try { return globalThis.sessionStorage ?? null; } catch { return null; } };

export function SourceImportHistory({ call, currentCore = null, coreLabel = (id) => id, onSwitchCore, onOpenThread, onImported, toast, storage = sessionStore(), now = Date.now }) {
  const [sources, setSources] = useState(null), [listing, setListing] = useState(null), [error, setError] = useState('');
  const [query, setQuery] = useState(''), [search, setSearch] = useState(''), [source, setSource] = useState(ALL_SOURCES);
  const [selected, setSelected] = useState(null), [preview, setPreview] = useState(null), [previewError, setPreviewError] = useState('');
  const [coreList, setCoreList] = useState(null), [target, setTarget] = useState(null), [importing, setImporting] = useState(false), [loadingMore, setLoadingMore] = useState(false);
  const scan = useRef(0), previewSeq = useRef(0);
  useEffect(() => { const timer = setTimeout(() => setSearch(query.trim()), query.trim() ? SEARCH_DELAY : 0); return () => clearTimeout(timer); }, [query]);
  const request = useCallback((offset = 0) => call('chat-import', { op: 'list', limit: LIST_LIMIT, ...(offset ? { offset } : {}), ...(search ? { query: search } : {}),
    ...(source !== ALL_SOURCES ? { sources: [source] } : {}) }), [call, search, source]);
  const load = useCallback(() => {
    const id = ++scan.current;
    setError(''); setListing(null);
    request().then(value => { if (id === scan.current) setListing(listingOf(value)); },
      failure => { if (id === scan.current) { setListing(listingOf(null)); setError(failure?.message || String(failure)); } });
  }, [request]);
  useEffect(() => { load(); return () => { scan.current += 1; }; }, [load]);
  useEffect(() => {
    let active = true;
    call('chat-import', { op: 'sources' }).then(rows => { if (active) setSources(Array.isArray(rows) ? rows : rows?.sources ?? []); }, () => { if (active) setSources(current => current ?? []); });
    call('cores', { op: 'list' }).then(value => { if (active) setCoreList(value ?? {}); }, () => { if (active) setCoreList({}); });
    return () => { active = false; };
  }, [call]);
  const showMore = useCallback(() => {
    if (!listing?.hasMore || loadingMore) return;
    const id = scan.current;
    setLoadingMore(true);
    request(listing.sessions.length).then(value => {
      if (id !== scan.current) return;
      const next = listingOf(value), seen = new Set(listing.sessions.map(session => session.key));
      setListing({ ...next, sessions: [...listing.sessions, ...next.sessions.filter(session => !seen.has(session.key))] });
    }, failure => { if (id === scan.current) setError(failure?.message || String(failure)); }).finally(() => setLoadingMore(false));
  }, [listing, loadingMore, request]);
  const cores = useMemo(() => installedCores(coreList, currentCore, coreLabel), [coreList, currentCore, coreLabel]);
  const chosenCore = target && cores.some(core => core.id === target) ? target : defaultCore(cores, currentCore, coreList?.selected);
  // The row picked stays selected (and its preview open) when a new search no longer lists it.
  const selectPreview = useCallback(session => {
    const key = session?.key ?? null;
    setSelected(session ?? null); setPreviewError('');
    if (!key) { setPreview(null); return; }
    const id = ++previewSeq.current;
    setPreview({ key, loading: true });
    call('chat-import', { op: 'preview', key }).then(value => { if (id === previewSeq.current) setPreview({ key, ...value }); },
      failure => { if (id === previewSeq.current) { setPreview(null); setPreviewError(failure?.message || String(failure)); } });
  }, [call]);
  const coreName = cores.find(core => core.id === chosenCore)?.name ?? coreLabel(chosenCore);
  const continueIn = async () => {
    if (!selected || importing) return;
    setImporting(true);
    try {
      const result = await runImport({ call, key: selected.key, target: chosenCore, targetName: coreName, title: sessionTitle(selected), currentCore, switchCore: onSwitchCore, storage });
      // A switch that reloads the window: the next page load's resumePendingImport (useResumePendingImport) finishes it.
      if (result.pending) return;
      onImported?.(result);
      onOpenThread?.(result.threadId);
      const notice = importedNotice(result, coreName);
      if (notice) toast?.(notice, 'neutral');
    } catch (failure) {
      toast?.(failure?.message || String(failure), 'danger');
    } finally { setImporting(false); }
  };
  return <ImportHistoryView sources={sources} sessions={listing?.sessions ?? null} counts={listing?.counts ?? null} hasMore={!!listing?.hasMore} loadingMore={loadingMore} onMore={showMore}
    error={error} query={query} onQuery={setQuery} source={source} onSource={setSource} selected={selected} onPreview={selectPreview} preview={preview} previewError={previewError}
    cores={cores} core={chosenCore} onCore={setTarget} currentCore={currentCore} importing={importing} onContinue={continueIn} onRetry={load} now={now()} />;
}

/** main's `list` answer, normalized. */
function listingOf(value) {
  return { sessions: Array.isArray(value?.sessions) ? value.sessions : [], counts: value?.counts && typeof value.counts === 'object' ? value.counts : null,
    total: Number.isInteger(value?.total) ? value.total : 0, hasMore: value?.hasMore === true };
}

/** The page as a pure view of its state (server-rendered in tests). */
export function ImportHistoryView({ sources, sessions, counts = null, hasMore = false, loadingMore = false, onMore, error = '', query = '', onQuery, source = ALL_SOURCES, onSource,
  selected = null, onPreview, preview = null, previewError = '', cores = [], core = null, onCore, currentCore = null, importing = false, onContinue, onRetry, now = Date.now() }) {
  const inputRef = useRef(null), listRef = useRef(null);
  const filters = useMemo(() => sourceFilters(sources ?? [], counts ?? sessions ?? []), [sources, counts, sessions]);
  const activeSource = filters.some(filter => filter.value === source) ? source : ALL_SOURCES;
  // Main already searched and filtered: the rows are its answer as is.
  const rows = useMemo(() => (Array.isArray(sessions) ? sessions : []), [sessions]);
  const selectedKey = selected?.key ?? null;
  const groups = useMemo(() => groupSessions(rows, now), [rows, now]);
  const ordered = useMemo(() => groups.flatMap(group => group.sessions), [groups]);
  const [focusKey, setFocusKey] = useState(null);
  const rovingKey = ordered.some(session => session.key === focusKey) ? focusKey : ordered.some(session => session.key === selectedKey) ? selectedKey : ordered[0]?.key ?? null;
  const focusRow = key => { setFocusKey(key); listRef.current?.querySelector(`[data-session-key="${CSS.escape(key)}"]`)?.focus(); };
  const onListKeyDown = event => {
    if (event.nativeEvent?.isComposing || event.altKey || event.metaKey || event.ctrlKey) return;
    const index = ordered.findIndex(session => session.key === rovingKey);
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) { event.preventDefault(); const next = ordered[Math.min(ordered.length - 1, Math.max(0, index + step))]; if (next) focusRow(next.key); }
    else if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); const next = event.key === 'Home' ? ordered[0] : ordered.at(-1); if (next) focusRow(next.key); }
    else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); const row = ordered.find(session => session.key === rovingKey); if (row) onPreview?.(row); }
    else if (event.key === 'Escape') { event.preventDefault(); inputRef.current?.focus(); }
  };
  const coreName = cores.find(entry => entry.id === core)?.name ?? core ?? '';
  const scanning = sessions === null;
  // Nothing on this Mac at all (no search, no source picked, nothing counted): the empty state with the places scanned.
  const empty = !scanning && !rows.length && !query.trim() && activeSource === ALL_SOURCES && !filters[0].count;
  return <div className="surface-import-history cds-root" data-density="comfortable">
    <Page title={t('Import Chat History')} subtitle={t('Bring in conversations from other coding agents and continue them here.')} band="tall-frame" contentGap="lg" width="wide"
      search={{ inputRef, value: query, onChange: onQuery, onClear: () => onQuery?.(''), placeholder: t('Search conversations…'), label: t('Search conversations'), resultsId: 'import-history-results',
        onInputKeyDown: event => { if (event.key === 'ArrowDown' && rovingKey) { event.preventDefault(); focusRow(rovingKey); } } }}>
      {error && <div role="alert" className="text-danger text-body mb-4">{error} <Button variant="ghost" onClick={onRetry}>{t('Try again')}</Button></div>}
      {filters.length > 1 && <div className="import-history-filters" role="radiogroup" aria-label={t('Source')}>
        {filters.map(filter => <button key={filter.value} type="button" role="radio" aria-checked={filter.value === activeSource} className="import-history-filter"
          data-source={filter.value} onClick={() => onSource?.(filter.value)}>
          <span>{filter.label}</span>
          {filter.experimental && <span className="import-history-badge" data-experimental="">{t('Experimental')}</span>}
          {!scanning && <span className="import-history-count">{filter.count}</span>}
        </button>)}
      </div>}
      {scanning ? <div role="status" className="import-history-scanning text-muted text-body"><span className="import-history-spinner" aria-hidden="true" />{t('Looking for conversations on this Mac…')}</div>
        : empty ? <div className="import-history-empty">
          <EmptyState headline={t('No conversations found')} description={t('Conversations from other coding agents on this Mac appear here.')} variant="chats" />
          <ScannedLocations sources={sources} />
        </div>
        : <div className="import-history-body">
          <div className="import-history-list-pane">
            {!rows.length ? <div className="mt-10 text-center text-body text-muted">{query.trim() ? t('No conversations match “{search}”', { search: query.trim() }) : t('No conversations from this source.')}</div>
              : <div id="import-history-results" ref={listRef} role="listbox" aria-label={t('Conversations')} className="import-history-list" onKeyDown={onListKeyDown}>
                {groups.map(group => <div key={group.key} role="group" aria-label={group.label} className="import-history-group">
                  <div className="import-history-group-label" aria-hidden="true">{group.label}</div>
                  {group.sessions.map(session => <SessionRow key={session.key} session={session} sources={sources} now={now} selected={session.key === selectedKey}
                    tabIndex={session.key === rovingKey ? 0 : -1} onFocus={() => setFocusKey(session.key)} onClick={() => { setFocusKey(session.key); onPreview?.(session); }} />)}
                </div>)}
              </div>}
            {hasMore && <div className="import-history-more"><Button variant="ghost" busy={loadingMore} onClick={onMore}>{t('Show more')}</Button></div>}
          </div>
          <ImportPreview session={selected} preview={preview} error={previewError} sources={sources} />
        </div>}
    </Page>
    {!scanning && !empty && <footer className="import-history-footer">
      <div className="import-history-actions">
        {cores.length > 0 && <SourceSelect label={t('Continue with')} value={core ?? ''} fullWidth={false} items={cores.map(entry => ({ value: entry.id, label: entry.name }))}
          disabled={importing} onChange={value => onCore?.(value)} />}
        <Button variant="primary" busy={importing} disabled={!selected || importing || !core} onClick={onContinue}>{t('Continue in {core}', { core: coreName })}</Button>
      </div>
      {core && currentCore && core !== currentCore && <p className="import-history-note">{t('{core} starts first; the core running now stops.', { core: coreName })}</p>}
      <p className="import-history-note">{t('Imported conversations are copied; the originals are not changed.')}</p>
      <p className="import-history-note">{t('Long conversations are trimmed to their most recent part for the model.')}</p>
      <p className="import-history-note">{t('Likely secrets such as API keys and tokens are hidden from the model.')}</p>
    </footer>}
  </div>;
}

function SessionRow({ session, sources, now, selected, tabIndex, onFocus, onClick }) {
  const folder = folderName(session.cwd), when = relativeTimeLabel(sessionTime(session), now), count = messageCountLabel(session.messageCount);
  return <div role="option" aria-selected={selected} tabIndex={tabIndex} className="import-history-row" data-session-key={session.key} onFocus={onFocus} onClick={onClick}>
    <span className="import-history-title">{sessionTitle(session)}</span>
    <span className="import-history-meta">
      <span className="import-history-badge" data-source={session.source}>{sourceLabel(session.source, sources ?? [])}</span>
      {folder && <span className="import-history-folder" title={session.cwd}>{folder}</span>}
      {when && <span>{when}</span>}
      {count && <span>{count}</span>}
    </span>
  </div>;
}

function ImportPreview({ session, preview, error, sources }) {
  const rows = useMemo(() => previewRows(preview?.turns), [preview]);
  if (!session) return <aside className="import-history-preview" aria-label={t('Preview')}><p className="import-history-preview-hint">{error ? '' : t('Select a conversation to preview it.')}</p>{error && <p role="alert" className="text-danger text-body">{error}</p>}</aside>;
  const warnings = [...(Array.isArray(session.warnings) ? session.warnings : []), ...(Array.isArray(preview?.session?.warnings) ? preview.session.warnings : [])].filter((w, i, all) => typeof w === 'string' && w && all.indexOf(w) === i);
  return <aside className="import-history-preview" aria-label={t('Preview')} aria-busy={preview?.loading || undefined}>
    <header className="import-history-preview-head">
      <h2 className="import-history-preview-title">{sessionTitle(session)}</h2>
      <div className="import-history-meta">
        <span className="import-history-badge">{sourceLabel(session.source, sources ?? [])}</span>
        {session.cwd && <span className="import-history-folder" title={session.cwd}>{session.cwd}</span>}
        {session.gitBranch && <span><Icon name="GitBranch" size={12} /> {session.gitBranch}</span>}
        {session.model && <span>{session.model}</span>}
      </div>
    </header>
    {error && <p role="alert" className="text-danger text-body">{error}</p>}
    {warnings.map(warning => <p key={warning} className="import-history-warning">{warning}</p>)}
    {preview?.loading ? <p role="status" className="text-muted text-body">{t('Loading preview…')}</p>
      : <ol className="import-history-transcript" aria-label={t('Conversation preview')}>
        {rows.map(row => <li key={row.id} className="import-history-item" data-kind={row.kind}>
          {row.kind === 'tool' ? <><Icon name="Tool" size={12} /><span className="import-history-tool">{row.text}</span></> : row.kind === 'note' ? <span>{row.text}</span> : <div className="import-history-bubble">{row.text}</div>}
        </li>)}
        {!rows.length && <li className="text-muted text-body">{t('Nothing to preview in this conversation.')}</li>}
      </ol>}
    {preview?.truncated && <p className="import-history-note">{t('The preview shows the beginning of this conversation. Long conversations are trimmed to their most recent part for the model.')}</p>}
  </aside>;
}

function ScannedLocations({ sources }) {
  const places = scannedLocations(sources ?? []);
  if (!places.length) return null;
  return <div className="import-history-scanned">
    <p>{t('OpenClaude looked in these places:')}</p>
    <ul>{places.map(place => <li key={place.source}><span className="import-history-scanned-label">{place.label}</span>
      {place.roots.map(root => <code key={root}>{root}</code>)}</li>)}</ul>
  </div>;
}

/**
 * main.jsx: after a core switch for an import reloaded the window, finishes that import once the new core is
 * connected (a "Continuing the import…" toast first), then opens the new session (or toasts the failure). It also
 * picks up imports this window started before a reload that main is still running or finished unseen (chat-import
 * `jobs`), so a reload mid-import never loses the result. Each import runs once: main keys it by its job id.
 */
export function useResumePendingImport({ call, connected, currentCore, coreLabel = (id) => id, onOpenThread, onImported, toast, storage = sessionStore() }) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !connected || !currentCore) return;
    done.current = true;
    const pageLoad = pageLoadId(), coreName = coreLabel(currentCore);
    const named = (title) => (typeof title === 'string' && title.trim() ? title.trim() : t('Untitled conversation'));
    const finish = (result) => {
      onImported?.(result);
      onOpenThread?.(result.threadId);
      const notice = importedNotice(result, coreName);
      if (notice) toast?.(notice, 'neutral');
    };
    const adopt = async () => {
      let jobs = [];
      try { jobs = await call('chat-import', { op: 'jobs', pageLoad }); } catch { return; }
      for (const job of Array.isArray(jobs) ? jobs : []) {
        if (!job?.jobId) continue;
        if (job.state === 'running') toast?.(t('Still importing “{title}”. It opens when it’s ready.', { title: named(job.title) }), 'neutral');
        call('chat-import', { op: 'wait', jobId: job.jobId }).then(result => finish(importAnswer(result)),
          failure => toast?.(t('Importing “{title}” failed: {error}', { title: named(job.title), error: failure?.message || String(failure) }), 'danger'));
      }
    };
    resumePendingImport({ call, storage, currentCore, pageLoad, onStart: entry => toast?.(t('Continuing the import of “{title}”…', { title: named(entry.title) }), 'neutral') })
      .then(result => { if (result && !result.pending) finish(result); }, failure => toast?.(failure?.message || String(failure), 'danger'))
      .finally(() => { void adopt(); });
  }, [connected, currentCore]); // eslint-disable-line react-hooks/exhaustive-deps
}
