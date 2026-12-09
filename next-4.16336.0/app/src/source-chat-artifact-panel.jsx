import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArtifactHeader, ARTIFACT_PANEL_FOCUS_RING } from './generated/chat-artifact-panel-v4/index.mjs';
import { ChatArtifactPanelHostContext, registerArtifactPdfPrinter } from './source-chat-artifact-panel-v4-adapters.jsx';
import { SourceFileViewer } from './source-file-viewer.jsx';
import { SourceMarkdown } from './source-session.jsx';
import { ARTIFACT_TYPES, artifactFileName, artifactReadFailure, artifactRenderer, artifactType } from './chat-artifact-model.mjs';
import { t } from '../electron/i18n/index.mjs';
import './source-chat-artifact-panel.css';

// w13-chatfn-artifacts (research/w13-chatfn.md A3–A5, chatfn-25..31). Chat artifacts are written by the local
// `artifacts` tool (electron/agent-tools/chat-artifacts.mjs) and read through main's `chat-artifacts` IPC.
//
// w13-close-chat-messages: cc1aae219's "Created artifact: {id}" / "Updated artifact: {id}" chip (the
// `Rz.safeParse(callInput)` row) is the Cowork one — its click is `{type:"SELECT_COWORK_ARTIFACT",id:u,opener:"chip"}` —
// so a Chat row is the artifact block (source-chat-artifact-card.jsx) and the host keeps no copy of the chip.
//
// U-ALL-FIX-1126 Q16 (lane artifact-panel): SourceChatArtifactPanel is 4.16336.0 cbaae0d6d ArtifactDetail (fr) as it shows
// a Chat artifact. Its header is the generated official Sr (src/generated/chat-artifact-panel-v4 ArtifactHeader): the
// artifact switcher, the Preview / Code segmented control, the version menu, Refresh, the Copy split button (or the
// "More options for artifact" menu under 480px of header) and Close, in the Mac app's pane-header row (hn()). The host
// renders fr's own region and body wrappers (role region, "Artifact panel{title}", `bg-surface-3 flex h-full flex-col
// relative outline-none` + the escape-landing focus ring; body `relative flex min-h-0 w-full flex-1 flex-col rounded-b`
// around `relative flex min-h-0 w-full flex-1 flex-col`) and feeds Sr the props fr computes, from the local store.
// Host boundaries: the body is the host's file viewer (markdown, sandboxed HTML with allow-scripts only and connect-src
// 'none', SVG, highlighted code; React / Mermaid stay code, chatfn-27b) where fr has the claude.ai sandbox; Publish /
// Share / storage / connectors / HTML review need claude.ai and are never offered (E59).

// fr's render capabilities (gi / _i / vi / yi, pinned in the generator's rawCallSites): Text is raw only, Markdown and
// Code are normal only, Html / React can refresh; normal rendering is what the host viewer can preview (React / Mermaid
// have no local renderer, so they show their code: raw only).
export function artifactViewCapabilities(type) {
  const kind = artifactType(type);
  const renderer = artifactRenderer({ type: kind });
  const canOnlyRenderRaw = kind === ARTIFACT_TYPES.Text || !!renderer.codeOnly;
  return {
    canRenderNormal: !canOnlyRenderRaw,
    canOnlyRenderRaw,
    canOnlyRenderNormal: kind === ARTIFACT_TYPES.Markdown || kind === ARTIFACT_TYPES.Code,
    canRefresh: kind === ARTIFACT_TYPES.Html || kind === ARTIFACT_TYPES.React,
  };
}

// A store summary ({id, title, type, language, versions: [{n, createdAtMs}]}) as the conversation artifact fr / Sr read:
// versions oldest first, each with its stored number (toolResultMarkersTrusted: the label is `v{version_number}`).
export function officialArtifact(summary, shown = null) {
  if (!summary) return undefined;
  const rows = Array.isArray(summary.versions) && summary.versions.length ? summary.versions : [{ n: summary.shown ?? summary.version ?? 1 }];
  return {
    id: summary.id, title: summary.title ?? summary.id, type: artifactType(shown?.type ?? summary.type), language: shown?.language ?? summary.language,
    versions: rows.map((row) => ({
      uuid: `${summary.id}:v${row.n}`, version_number: row.n,
      created_at: new Date(Number.isFinite(row.createdAtMs) ? row.createdAtMs : summary.updatedAtMs ?? 0).toISOString(),
      ...(shown && row.n === shown.shown ? { resultState: shown.content } : {}),
    })),
  };
}

// w13-chatui-artifact-inline: `initialVersion`, the version an artifact block opened (cc1aae219 Y3 onOpenArtifact(id, message, versionUuid)).
// `listKey` changes whenever any artifacts call of the thread completes (a new artifact joins the switcher's rows).
export function SourceChatArtifactPanel({ call, threadId, artifactId, initialVersion = null, refreshKey = 0, listKey = 0, onClose, onNotice, onSelect, initialData = null, initialList = null, overlay = false }) {
  const opened = Number.isInteger(initialVersion) ? initialVersion : null;
  const [version, setVersion] = useState(opened);
  const [data, setData] = useState(initialData), [error, setError] = useState('');
  const [list, setList] = useState(initialList);
  const [viewing, setViewing] = useState('normal');
  const [hasMenuOpen, setHasMenuOpen] = useState(false);
  const [reloads, setReloads] = useState(0);
  const body = useRef(null);
  useEffect(() => { setVersion(opened); setViewing('normal'); }, [threadId, artifactId, opened]);
  useEffect(() => {
    if (!threadId || !artifactId) return undefined;
    let active = true;
    setError('');
    call('chat-artifacts', { action: 'read', threadId, id: artifactId, ...(Number.isInteger(version) ? { version } : {}) })
      .then((value) => { if (active) setData(value); }, (failure) => { if (active) setError(t(artifactReadFailure(failure))); });
    return () => { active = false; };
  }, [call, threadId, artifactId, version, refreshKey]);
  // The conversation's artifacts (fr's conversation store: the switcher's rows and the shown artifact's versions).
  useEffect(() => {
    if (!threadId) return undefined;
    let active = true;
    Promise.resolve(call('chat-artifacts', { action: 'list', threadId })).then((rows) => { if (active && Array.isArray(rows)) setList(rows); }, () => {});
    return () => { active = false; };
  }, [call, threadId, refreshKey, listKey]);
  const shown = data && data.id === artifactId ? data : null;
  // The root is hidden while nothing is shown (chat-24), so a read failure with no artifact on screen would be drawn in
  // a 0x0 box: the opener's notice says it instead and the panel closes (a later click reads again).
  const notifyRef = useRef(null); notifyRef.current = { onNotice, onClose };
  useEffect(() => {
    if (!error || shown) return;
    notifyRef.current.onNotice?.(error, 'danger');
    notifyRef.current.onClose?.();
  }, [error, !!shown]);
  const renderer = shown ? artifactRenderer(shown) : null;
  const caps = shown ? artifactViewCapabilities(shown.type) : null;
  const showRaw = !caps?.canRenderNormal || viewing === 'raw';
  const summary = (list ?? []).find((row) => row.id === artifactId) ?? shown;
  const artifact = useMemo(() => (shown ? officialArtifact(summary, shown) : undefined), [summary, shown]);
  const artifacts = useMemo(() => Object.fromEntries((list ?? []).map((row) => [row.id, officialArtifact(row)])), [list]);
  const selectedVersion = artifact ? Math.max(0, artifact.versions.findIndex((row) => row.version_number === shown.shown)) : 0;
  const file = useMemo(() => (shown ? { path: artifactFileName({ id: shown.id, type: shown.type, language: shown.language }), text: shown.content } : null), [shown]);
  const previewFrame = useMemo(() => (shown ? {
    register: () => call('chat-artifacts', { action: 'preview-frame', threadId, id: shown.id, version: shown.shown }),
    release: (url) => { void Promise.resolve(call('file:preview-frame-release', { url })).catch(() => {}); },
  } : null), [call, threadId, shown?.id, shown?.shown]);
  const params = shown ? { threadId, id: shown.id, version: shown.shown } : null;
  // c80476347 y ("Download as PDF"): the rendered markdown prints as shown (main chat-artifacts print-pdf, a save dialog).
  useEffect(() => (shown ? registerArtifactPdfPrinter(shown.id, async () => {
    const rendered = body.current?.querySelector('[data-file-preview="markdown"]')?.innerHTML ?? null;
    return call('chat-artifacts', { action: 'print-pdf', ...params, ...(rendered ? { html: rendered } : {}) });
  }) : undefined), [call, shown, params?.version]);
  // shared-212 GQ ("Copy to project"): the shown version joins the project's knowledge; a refusal rejects (gr's addError).
  const copyToProject = useCallback(async () => {
    const result = await call('chat-artifacts', { action: 'add-to-project', ...params });
    if (result?.added?.length) return result;
    const failed = result?.failed?.[0];
    throw new Error(failed?.reason === 'capacity' ? t('Failed to upload file {filename}. Project knowledge exceeds maximum. Remove files to continue.', { filename: failed.name }) : t('Error adding file to project'));
  }, [call, params?.threadId, params?.id, params?.version]);
  const host = useMemo(() => ({ artifacts, select: (id) => { if (id !== artifactId) onSelect?.(id); }, copyToProject: shown?.inProject ? copyToProject : null }),
    [artifacts, artifactId, onSelect, shown?.inProject, copyToProject]);
  const handleVersionSelect = useCallback((index) => {
    const row = artifact?.versions[index];
    if (row) setVersion(index === artifact.versions.length - 1 ? null : row.version_number);
  }, [artifact]);
  // U-05: a session body under 768px (session-panel-narrow.mjs) gets the panel as an overlay over the conversation, with
  // the activity panel's backdrop (c21f11e6d `as`, a click closes) — the same narrow rule as the Cowork activity panel.
  return <>{overlay && <div className="absolute inset-0 z-10 bg-neutral-50/20" onClick={() => onClose?.()} aria-hidden="true" data-artifact-overlay-backdrop="" />}
    <div role={shown ? 'region' : undefined} tabIndex={shown ? -1 : undefined} aria-label={shown ? t('Artifact panel{title}', { title: shown.title ? `: ${shown.title}` : '' }) : undefined}
    data-testid="chat-artifact-panel" data-artifact-type={shown?.type} data-overlay={overlay || undefined}
    // claude-6.28899.6-1to1 chat-21: 6.28899.6 cbaae0d6d-DDAoi368.js#Nr's region class ("own-scroll-layer-host bg-surface-3 …",
    // the ring restated through the chat-artifact-panel-v4 port of B_).
    // chat-24 (r2-fix): with no artifact to show (K undefined: still loading, or none) Nr's root is `go` = "absolute opacity-0
    // w-0 h-0 overflow-hidden pointer-events-none" with no role / tabIndex / aria-label (mo / po / ho undefined).
    className={shown ? `chat-artifact-panel own-scroll-layer-host bg-surface-3 flex h-full flex-col relative outline-none ${ARTIFACT_PANEL_FOCUS_RING}`
      : 'absolute opacity-0 w-0 h-0 overflow-hidden pointer-events-none'}
    onClick={() => { if (hasMenuOpen) setHasMenuOpen(false); }}
    onKeyDown={(event) => {
      // fr: Escape closes the panel unless something inside handled it or the switcher is open.
      if (event.key === 'Escape' && !event.defaultPrevented && !event.nativeEvent?.isComposing && !hasMenuOpen) { event.stopPropagation(); event.preventDefault(); onClose?.(); }
    }}>
    {shown && artifact && <ChatArtifactPanelHostContext.Provider value={host}>
      <ArtifactHeader conversationUuid={threadId} versionCount={artifact.versions.length} selectedVersion={selectedVersion} artifact={artifact}
        canRenderNormal={caps.canRenderNormal} canOnlyRenderRaw={caps.canOnlyRenderRaw} canOnlyRenderNormal={caps.canOnlyRenderNormal}
        viewing={viewing} setViewing={setViewing} showRaw={showRaw} canRefresh={caps.canRefresh} isSandboxLoading={false}
        handleRefresh={() => setReloads((n) => n + 1)} isOpen showHtmlReviewToggle={false} htmlReviewCommentMode={false} onHtmlReviewToggle={() => {}}
        canShare={false} shareHiddenByOrg={false} shareCheck="ok" sharingDisabledByOrg={false} handleOpenShareModal={() => {}} reportSharePending={false}
        isStreaming={false} isCurrentStreaming={false} onClose={() => onClose?.()} hasMenuOpen={hasMenuOpen} setHasMenuOpen={setHasMenuOpen}
        publishControl={null} wasUnpublished={false} publishCheck="ok" publishedArtifactUuid={undefined} openPublishModal={() => {}}
        projectParams={shown.inProject ? { show: true, projectUuid: threadId } : undefined} hasArtifactToolConfig={false} setShowArtifactMcpModal={() => {}}
        storageInfo={undefined} openResetStorageModal={() => {}} handleVersionSelect={handleVersionSelect} />
    </ChatArtifactPanelHostContext.Provider>}
    {/* w13-chatui-artifact-inline: the "artifact" focus region (cbaae0d6d `We({kind:"artifact",boxRef:Ue,…})` on fr's body), Jump to artifact lands here. */}
    {/* ca1d33d05 tn: the landing's group label is the title trimmed, else "Artifact" (07/fBlW5U3). */}
    <div ref={body} className="relative flex min-h-0 w-full flex-1 flex-col rounded-b" data-focus-region="artifact" data-focus-region-label={shown?.title?.trim() || t('Artifact')}>
      <div className="relative flex min-h-0 w-full flex-1 flex-col">
        <div className="chat-artifact-panel-body flex min-h-0 flex-1 flex-col overflow-auto">
          {error && <p role="alert" className="text-body text-danger-000 px-4 py-3">{error}</p>}
          {renderer?.codeOnly && <p className="text-footnote text-muted-as-secondary px-4 pt-3" data-testid="chat-artifact-code-only">
            {t(renderer.codeOnly === 'react' ? 'React artifacts are shown as code here.' : 'Mermaid diagrams are shown as code here.')}</p>}
          {shown ? <SourceFileViewer key={`${shown.id}:${shown.shown}:${reloads}`} showHeader={false} presentation="pane" file={file} displayPath={file.path} fullPath={file.path}
            scopeKey={`chat-artifact:${threadId}:${shown.id}`} viewMode={renderer?.preview && !showRaw ? 'preview' : 'source'} onViewModeChange={(mode) => setViewing(mode === 'source' ? 'raw' : 'normal')}
            previewFrame={renderer?.kind === 'html' ? previewFrame : null}
            renderMarkdown={(text) => <SourceMarkdown text={text} sessionKey={threadId} />} />
            // chat-24: Nr draws no loading pane while K is undefined (its "Loading artifact" label is only the rich sandbox's
            // cover, cbaae0d6d `sandboxCoverContent`, under a shown artifact); the hidden root shows nothing.
            : null}
          {renderer?.kind === 'html' && !showRaw && <p className="text-footnote text-muted-as-secondary px-4 py-2" data-testid="chat-artifact-safety">
            {t('Artifacts are user-generated and may contain unverified or potentially unsafe content.')}</p>}
        </div>
      </div>
    </div>
  </div></>;
}
