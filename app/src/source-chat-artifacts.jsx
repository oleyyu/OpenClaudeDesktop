// Chat artifacts in 0.2 (ported from 0.3's source-chat-artifact-card.jsx / source-chat-artifact-panel.jsx; the logic is
// 0.3's chat-artifact-model.mjs, the look is this generation's own):
//   - SourceChatArtifactCard: a Chat's `artifacts` tool call as a transcript row, drawn as the deliverable card this
//     generation already uses (source-deliverables.css sdl-card): the artifact's kind icon, its title, "Created" /
//     "Updated" with the version the call wrote, and Open / Close for the panel beside the conversation.
//   - SourceChatArtifactPanel: the open artifact beside the conversation, with the artifact viewer's 2.42304.0 header
//     (c2bb74286 ui / mi, shared-9 bf / xf, as source-artifact-viewer.jsx): title, the version menu, Copy, the more menu
//     (Download as {ext}, Copy as image, Add to project, Print as PDF), Preview / View source and Close; the body is the
//     host's file viewer (markdown, sandboxed HTML, SVG, highlighted code; React / Mermaid stay code).
// Artifacts live in main (electron/chat-artifact-store.mjs); the panel reads them through the `chat-artifacts` IPC.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ui as ArtifactTitle, mi as ArtifactAction } from './generated/current-chat/c2bb74286-D8NXeKVk.js';
import { bf as headerClass, xf as bodyClass } from './generated/current-chat/shared-9-CAAkBVM3.js';
import { HostMenuButton } from './source-chat-adapters.jsx';
import { SourceSettingsButton } from './source-settings-button.jsx';
import { SourceFileViewer } from './source-file-viewer.jsx';
import { SourceMarkdown } from './source-session.jsx';
import { SourceLoadingPane } from './source-pane-states.jsx';
import { Icon } from './icons';
import { fileKindIcon } from './file-kind-icon.mjs';
import { artifactActions, artifactFileName, artifactReadFailure, artifactRenderer, artifactToolCall, artifactVersionRows } from './chat-artifact-model.mjs';
import { t, tn } from '../electron/i18n/index.mjs';
import './source-deliverables.css';
import './source-chat-artifacts.css';

const resultParts = (item) => (Array.isArray(item?.result?.content) ? item.result.content : Array.isArray(item?.contentItems) ? item.contentItems : []);
/** The local tool's result names the version it wrote ("Created artifact: id (version 3, …)", agent-tools/chat-artifacts.mjs). */
export function artifactResultVersion(item) {
  for (const part of resultParts(item)) {
    const match = part?.type === 'text' && typeof part.text === 'string' ? /\(version (\d+)[,)]/.exec(part.text) : null;
    if (match) return Number(match[1]);
  }
  return undefined;
}

const parsedArguments = (item) => {
  let args = item?.arguments;
  if (typeof args === 'string') { try { args = JSON.parse(args); } catch { args = null; } }
  return args && typeof args === 'object' && !Array.isArray(args) ? args : null;
};

/** id -> {id, title, type, language, latestVersion}: what this Chat's (not failed) artifact calls set, latest last. */
const recordsCache = new WeakMap();
export function chatArtifactRecords(rows) {
  if (!Array.isArray(rows)) return {};
  if (recordsCache.has(rows)) return recordsCache.get(rows);
  const records = {};
  for (const row of rows) for (const item of Array.isArray(row?.toolGroup) ? row.toolGroup : [row]) {
    const call = artifactToolCall(item);
    if (!call || call.failed) continue;
    const args = parsedArguments(item) ?? {};
    const record = records[call.id] ?? { id: call.id };
    for (const key of ['title', 'type', 'language']) if (typeof args[key] === 'string' && args[key]) record[key] = args[key];
    const version = artifactResultVersion(item);
    if (version && !(record.latestVersion >= version)) record.latestVersion = version;
    records[call.id] = record;
  }
  recordsCache.set(rows, records);
  return records;
}

/** The card's state: writing (the call has not settled), stopped, or done ("Created" / "Updated", the version). */
export function artifactCardState(item, records = {}) {
  const call = artifactToolCall(item);
  if (!call) return null;
  const record = records[call.id] ?? {};
  const version = artifactResultVersion(item);
  const pending = ['inProgress', 'running', 'pending'].includes(item.status);
  const stopped = ['interrupted', 'declined', 'cancelled'].includes(item.status);
  const title = call.title || record.title || call.id;
  const file = artifactFileName({ id: call.id, type: record.type, language: record.language });
  return { id: call.id, title, file, pending, stopped, failed: call.failed, updated: call.updated, version,
    // A card that wrote an older version opens that version; the latest one opens the latest (a later write shows up).
    openVersion: version && record.latestVersion && version < record.latestVersion ? version : null };
}

export function SourceChatArtifactCard({ item, rows, selected = null, onOpen, onClose }) {
  const state = artifactCardState(item, chatArtifactRecords(rows));
  if (!state) return null;
  const open = !!selected && selected.id === state.id && (selected.toolUseId ?? null) === item.id;
  const toggle = () => (open ? onClose?.() : onOpen?.({ id: state.id, toolUseId: item.id, version: state.openVersion }));
  const status = state.pending ? t('Writing artifact…') : state.stopped ? t('Stopped')
    : [state.updated ? t('Updated artifact') : t('Created artifact'), state.version ? t('Version {n}', { n: state.version }) : null].filter(Boolean).join(' · ');
  return <div className="source-message sdl-root" data-transcript-item-id={item.id} data-chat-artifact={state.id} role="group" aria-label={t('Artifact')}>
    <div className={`sdl-card chat-artifact-card${open ? ' is-open' : ''}`} data-pending={state.pending || undefined}
      onClick={(event) => { if (!state.pending && !state.stopped && !event.target.closest('button')) toggle(); }}>
      <span className="sdl-icon" aria-hidden="true"><Icon name={state.pending ? 'Artifacts' : fileKindIcon(state.file)} size={20} /></span>
      <span className="sdl-copy">
        <span className="sdl-name" title={state.title}>{state.title}</span>
        <span className="sdl-description">{status}</span>
      </span>
      {!state.pending && !state.stopped && <span className="sdl-actions">
        <SourceSettingsButton size="sm" variant="secondary" aria-expanded={open} data-chat-artifact-open="" onClick={toggle}>{open ? t('Close') : t('Open')}</SourceSettingsButton>
      </span>}
    </div>
  </div>;
}

/** ce187ccc8 H (rasterizeSvgToPng): the SVG drawn at twice its size onto a canvas, as a PNG data URL. */
export function svgToPng(svg) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const width = image.naturalWidth || 1024, height = image.naturalHeight || 1024, scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = width * scale; canvas.height = height * scale;
      const context = canvas.getContext('2d');
      if (!context) { reject(new Error('canvas')); return; }
      context.scale(scale, scale);
      context.drawImage(image, 0, 0, width, height);
      resolve(canvas.toDataURL('image/png'));
    };
    image.onerror = () => reject(new Error('svg'));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

/**
 * The open artifact. `initialVersion`: the version a card opened (null: the latest); `refreshKey` changes when a later
 * call wrote it again; `onNotice(message, variant)` the host's toast; `onSession` / `onBack` (library only) open the chat /
 * go back to the list.
 */
export function SourceChatArtifactPanel({ call, threadId, artifactId, initialVersion = null, refreshKey = 0, onClose, onNotice, onSession = null, navigation = null, onBack = null, initialData = null }) {
  const opened = Number.isInteger(initialVersion) ? initialVersion : null;
  const [version, setVersion] = useState(opened);
  const [data, setData] = useState(initialData), [error, setError] = useState('');
  const [viewMode, setViewMode] = useState('preview');
  const [busy, setBusy] = useState(false);
  const root = useRef(null), body = useRef(null);
  useEffect(() => { setVersion(opened); setViewMode('preview'); }, [threadId, artifactId, opened]);
  useEffect(() => {
    if (!threadId || !artifactId) return undefined;
    let active = true;
    setError('');
    call('chat-artifacts', { action: 'read', threadId, id: artifactId, ...(Number.isInteger(version) ? { version } : {}) })
      .then((value) => { if (active) setData(value); }, (failure) => { if (active) setError(t(artifactReadFailure(failure))); });
    return () => { active = false; };
  }, [call, threadId, artifactId, version, refreshKey]);
  useEffect(() => { root.current?.focus({ preventScroll: true }); }, [artifactId]);
  const shown = data && data.id === artifactId ? data : null;
  const renderer = shown ? artifactRenderer(shown) : null;
  const file = useMemo(() => (shown ? { path: artifactFileName({ id: shown.id, type: shown.type, language: shown.language }), text: shown.content } : null), [shown]);
  const previewFrame = useMemo(() => (shown ? {
    register: () => call('chat-artifacts', { action: 'preview-frame', threadId, id: shown.id, version: shown.shown }),
    release: (url) => { void Promise.resolve(call('file:preview-frame-release', { url })).catch(() => {}); },
  } : null), [call, threadId, shown?.id, shown?.shown]);
  const notice = (message, variant = 'neutral') => (onNotice ? onNotice(message, variant) : variant === 'danger' && setError(message));
  const params = shown ? { threadId, id: shown.id, version: shown.shown } : null;
  async function run(action) {
    if (!shown || busy) return;
    if (action === 'copy') {
      try { await navigator.clipboard.writeText(shown.content); notice(t('Copied')); } catch (failure) { notice(failure?.message || String(failure), 'danger'); }
      return;
    }
    setBusy(true);
    try {
      if (action === 'download') await call('chat-artifacts', { action: 'export', ...params });
      else if (action === 'copyAsImage') {
        try { await call('chat-artifacts', { action: 'copy-image', ...params, dataUrl: await svgToPng(shown.content) }); notice(t('Copied')); }
        catch { notice(t('Couldn’t copy image'), 'danger'); }
      } else if (action === 'addToProject') {
        const result = await call('chat-artifacts', { action: 'add-to-project', ...params }).catch(() => null);
        if (result?.added?.length) notice(t('File added to project'));
        else if (result?.failed?.[0]?.reason === 'capacity') notice(t('Failed to upload file {filename}. Project knowledge exceeds maximum. Remove files to continue.', { filename: result.failed[0].name }), 'danger');
        else notice(t('Error adding file to project'), 'danger');
      } else if (action === 'downloadAsPdf') {
        // The rendered markdown prints as shown; plain text prints as text.
        const rendered = renderer?.kind === 'markdown' && viewMode === 'preview' ? body.current?.querySelector('[data-file-preview="markdown"]')?.innerHTML : null;
        try { await call('chat-artifacts', { action: 'print-pdf', ...params, ...(rendered ? { html: rendered } : {}) }); }
        catch { notice(t('Error saving as PDF'), 'danger'); }
      }
    } catch (failure) { notice(failure?.message || String(failure), 'danger'); }
    finally { setBusy(false); }
  }
  const versions = shown ? artifactVersionRows(shown.versions, shown.shown) : [];
  const moreItems = shown ? artifactActions(shown, { inProject: !!shown.inProject }).map((action) => ({ key: action.id, label: t(action.message, action.values),
    icon: { download: 'Download', copyAsImage: 'Image', addToProject: 'Projects', downloadAsPdf: 'File' }[action.id], onSelect: () => void run(action.id) })) : [];
  if (shown && onSession) moreItems.push({ key: 'conversation', label: t('Open conversation'), icon: 'Chat', onSelect: () => onSession(threadId) });
  return <section ref={root} tabIndex={-1} aria-label={shown?.title || t('Artifact')} data-testid="chat-artifact-panel" data-artifact-type={shown?.type}
    className="chat-artifact-panel cds-root" data-density="comfortable"
    // A menu's Escape (its popup is portaled, so React bubbles it here) closes that menu only, not the panel.
    onKeyDown={(event) => { if (event.key === 'Escape' && !event.defaultPrevented && !event.nativeEvent?.isComposing && root.current?.contains(event.target)) { event.preventDefault(); event.stopPropagation(); onClose?.(); } }}>
    <div className={headerClass} data-testid="chat-artifact-panel-header">
      <div className="flex min-w-0 shrink-[999] items-center gap-2 self-stretch pl-2">
        {navigation}
        {/* In the Artifacts library: back to the list, as source-artifact-viewer.jsx's header (c2bb74286 mi ArrowLeft). */}
        {onBack && <ArtifactAction glyph="ArrowLeft" label={t('Back to artifacts')} onClick={onBack} />}
        <ArtifactTitle title={shown?.title ?? ''} heading />
      </div>
      <div className="flex items-center gap-1">
        {versions.length > 1 && <HostMenuButton variant="ghost" size="sm" data-testid="chat-artifact-versions" align="end"
          aria-label={tn(versions.length, 'Version history, {count} version', 'Version history, {count} versions', { count: versions.length })}
          items={versions.map((row) => ({ key: row.n, label: t(row.message, row.values), checked: row.current, checkedRole: 'radio', onSelect: () => setVersion(row.latest ? null : row.n) }))}>
          {t('Version {n}', { n: shown.shown })}
        </HostMenuButton>}
        {shown && renderer?.preview && <ArtifactAction glyph={viewMode === 'source' ? 'Eye' : 'Code'} label={t(viewMode === 'source' ? 'Preview' : 'View source')}
          onClick={() => setViewMode((value) => (value === 'source' ? 'preview' : 'source'))} />}
        {shown && <ArtifactAction glyph="Copy" label={t('Copy')} disabled={busy} onClick={() => void run('copy')} />}
        {shown && <HostMenuButton variant="ghost" size="sm" iconOnly icon="DotsHorizontal" align="end" aria-label={t('Artifact options')} disabled={busy} items={moreItems} />}
        <ArtifactAction glyph="X" label={t('Close')} onClick={() => onClose?.()} />
      </div>
    </div>
    <div ref={body} className={`${bodyClass} flex flex-col overflow-hidden`} data-focus-region="artifact">
      {error && <p role="alert" className="text-body text-danger px-4 py-3">{error}</p>}
      {renderer?.codeOnly && <p className="chat-artifact-note" data-testid="chat-artifact-code-only">
        {t(renderer.codeOnly === 'react' ? 'React artifacts are shown as code here.' : 'Mermaid diagrams are shown as code here.')}</p>}
      {shown ? <SourceFileViewer key={`${shown.id}:${shown.shown}`} showHeader={false} presentation="pane" file={file} displayPath={file.path} fullPath={file.path}
        scopeKey={`chat-artifact:${threadId}:${shown.id}`} viewMode={renderer?.preview ? viewMode : 'source'} onViewModeChange={setViewMode}
        previewFrame={renderer?.kind === 'html' ? previewFrame : null}
        renderMarkdown={(text) => <SourceMarkdown text={text} sessionKey={threadId} />} />
        : !error && <SourceLoadingPane label={t('Loading artifact…')} />}
      {renderer?.kind === 'html' && <p className="chat-artifact-note" data-testid="chat-artifact-safety">
        {t('Artifacts are user-generated and may contain unverified or potentially unsafe content.')}</p>}
    </div>
  </section>;
}
