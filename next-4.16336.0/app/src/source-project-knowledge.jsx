// w13-chatfn-projects: a local project's knowledge, its Composer mode and a Chat row's project items, as the 3.6556.2
// claude.ai project page has them (research/w13-chatfn.md P1, P4, H4):
//   - SourceProjectKnowledge: cf2f34ee4 ni (the knowledge rail's Files section: Xt header "Files" with the sliced _r "Add
//     files" control — Sr's dropdown "Upload from device" / "Add text content", kr's dialog) over c52b32660 xe (the
//     sliced ge capacity bar, the list of sliced fe cards, its empty card "Add PDFs, documents, or other text to reference
//     in this project."); the "Project knowledge" region is the page rail around it (c71dee58b Wp / ns). The files live
//     in main (electron/project-knowledge.mjs, local-projects knowledge-* actions): a picked or dropped file reaches main
//     as { name, bytes } (knowledge-add-content), a text as { title, content } (knowledge-add-text).
//   - SourceProjectComposerMode: c71dee58b td's CDS SegmentedControl (Chat "ChatSimple" / Cowork "Chat",
//     aria-label "Composer mode", self-start): the surface the project's next session starts on.
//   - SourceChatProjectMenuItems: shared-16 yf for a chat row: the "Add to project" / "Change project" submenu
//     (move-to-project-trigger, icon Projects; Cf's radio rows, "No projects yet") and "Remove from project"
//     (remove-from-project-trigger, icon ProjectsX).
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
// E41: the sidebar's chat row menu (a menu-graph module) imports this file, so view-tabs comes by semantic name from the
// concrete shared-frame file, not the facade (which evaluates every view-tabs module).
import { CdsBadge, CdsSegmentedControl, CdsButton } from './cds-core.mjs'; // 4.16336.0 host wiring (frame): cds-core Badge vh / SegmentedControl
// G5 (chatfn-projects-05 / 06): a knowledge file's card is c52b32660 fe over the sliced shared-7 mD / OD / GE and shared-3
// FD; the Add files control is the sliced cf2f34ee4 _r; the capacity bar the sliced c52b32660 ge.
import { KnowledgeFileThumbnail, knowledgeFileTagName, formatKnowledgeFileSize, KnowledgeAddMenu, KnowledgeCapacityBar } from './generated/chat-knowledge-v4/index.mjs';
// library-pages r4-03 / r4-04: c52b32660 Te's multi-select (c618e4d0c y / x) and its focus hand-off (c52b32660 Ae).
import { useKnowledgeSelection, KnowledgeSelectionToolbar, useKnowledgeRemovalFocus } from './generated/chat-knowledge-v4/index.mjs';
// library-fix2 Q8: c52b32660 ge's card click (shared-36 S_) and its preview Y (Dialog 3xl, the file name header, c90ba2a6f's
// Preview / Code toggle, c9260427e P's body: the host file viewer over local-projects knowledge-read).
import { useKnowledgeCardPreview, KnowledgeFilePreviewDialog } from './generated/chat-knowledge-v4/index.mjs';
import { SourceFileViewer } from './source-file-viewer.jsx';
import { SourceMarkdown } from './source-session.jsx';
import { ChatKnowledgeHostContext } from './source-chat-knowledge-adapters.jsx';
// library-pages r3-02: c52b32660 xe's remove confirmation is the sliced c9260427e ue (chat-projects-v4 holds that chunk).
// c52b32660 Te's `te` / `te.Div` (shared-5 Ud, the lazy motion presence): a linked root of the projects graph (its one
// copy is the composer graph's, D1; U-ALL-FIX-1126, the composer cut-over test's line 45).
import { KnowledgeRemoveDialog, Presence } from './generated/chat-projects-v4/index.mjs';
import { useIntl, useErrors } from './source-routines-shared-adapters.jsx';
import { SourceMenu } from './source-menu';
// Sf's SearchablePopup is the host's (shared-frame yC over SourceMenu.Popup), as the + menu's Es popup uses it; it reads the
// view-tabs facade — tests/source-chat-composer-dictation.test.mjs and tests/import-graph.test.mjs show no new cycle (E41).
import { EnvironmentSearchablePopup } from './source-environment-folder-adapters.jsx';
import { swallowHeldEnter } from './source-row-menu-6.jsx';
import { announcePolite } from './source-live-announcer.jsx';
import { t } from '../electron/i18n/index.mjs';

/** c71dee58b ns (non-landmark): the knowledge region's name. */
export const PROJECT_KNOWLEDGE_LABEL = 'Project knowledge';
/** shared-3 / cf2f34ee4 / c52b32660 copy the section shows. */
export const KNOWLEDGE_COPY = Object.freeze({
  files: 'Files',
  addFiles: 'Add files',
  uploadFromDevice: 'Upload from device',
  atCapacity: 'Project knowledge at capacity. Remove an existing file in order to add to knowledge',
  empty: 'Add PDFs, documents, or other text to reference in this project.',
  capacity: 'Project knowledge capacity',
  used: '{pctUsed}% of project capacity used',
  searchMode: 'Search mode',
  removeToAdd: 'Remove an existing file in order to add to knowledge',
  exceeds: 'Project knowledge exceeds maximum. Remove files to continue.',
  uploadExceeds: 'Failed to upload file {filename}. Project knowledge exceeds maximum. Remove files to continue.',
  uploadFailed: 'Failed to upload file',
  unsupported: 'File type not supported here',
  deleteFailed: 'Something went wrong while deleting. Refresh the page and try again',
  // library-25: 6.28899.6 c52b32660-CdTHYhl8.js#Ge's failed-load branch (de "Couldn’t load files" / Ut "Try again").
  loadFailed: 'Couldn’t load files',
  tryAgain: 'Try again',
  // library-25 (fix2): 6.28899.6 c4a59cc7e-DgXUK3Bb.js#f's busy label while a pressed retry runs.
  retrying: 'Retrying…',
  removed: 'Removed from project',
});

// ── library-25 (fix2): the failed-load card's retry pieces, ported from 6.28899.6 (cds-core / this host stay on the
// 4.16336.0 graph, which has none of them; port with citation, not a generated slice) ──────────────────────────────────

// 6.28899.6 shared-73-DfCPGdCT.js#Gf (mode "first"): hold the first value seen while `when` is true (qf), else pass the
// live value through.
function useHeldFirst(value, when) {
  const [held, setHeld] = useState(() => (when ? { value } : null));
  const next = held !== null ? held : when ? { value } : null;
  if (next !== held) setHeld(next);
  return next === null ? value : next.value;
}

// 6.28899.6 c2f8a30d3-BVrZOruG.js#i (Ie) over c4a59cc7e-DgXUK3Bb.js#f: a pressed retry goes none → pressed → running
// (once the read is in flight) → none, counting each finished run as a failed retry (a successful one unmounts the card);
// busyLabel "Retrying…" only while the pressed run is busy. `retrying` is the read's own in-flight state.
function useKnowledgeRetry(knowledgeRetry) {
  const fetching = knowledgeRetry?.retrying === true;
  const [phase, setPhase] = useState('none'), [failedRetries, setFailedRetries] = useState(0);
  if (phase === 'pressed' && fetching) setPhase('running');
  else if (phase === 'running' && !fetching) { setPhase('none'); setFailedRetries(failedRetries + 1); }
  const onRetry = knowledgeRetry?.onRetry;
  const retry = useCallback(() => { setPhase('pressed'); void onRetry?.(); }, [onRetry]);
  return { retry, retrying: fetching, busyLabel: phase === 'running' ? t(KNOWLEDGE_COPY.retrying) : undefined, failedRetries };
}

// 6.28899.6 c2f8a30d3-BVrZOruG.js#a (Le): the failure text is an alert once it has been shown idle (Gf "first" over
// `!retrying && !quietAtFirst`, when `!retrying`) or after a further failed retry; its key is the failed-retry count so each
// new failure is announced again, else "quiet". c52b32660 Ge passes quietAtFirst = its quietLoadError prop (no 6.28899.6
// caller sets it).
function KnowledgeLoadAlert({ pressed, quietAtFirst = false, className, children }) {
  const { retrying, failedRetries } = pressed;
  const [initialFailures] = useState(failedRetries);
  const loud = useHeldFirst(!retrying && !quietAtFirst, !retrying) || failedRetries > initialFailures;
  return <span key={loud ? failedRetries : 'quiet'} role={loud ? 'alert' : undefined} className={className}>{children}</span>;
}

// 6.28899.6 c52b32660-CdTHYhl8.js#Ut: "Try again" (ghost, sm, busy / busyLabel from the pressed retry). Its focusAfter
// (Ge passes addFilesButtonRef) goes through shared-1-uKWXuHc9.js#LO. library-25b: LO's document-wide origin tracking
// (FO records a click into kO only when wO, i.e. gate __gb__1111907105 xO, is on; IO then answers null; SO needs xO off
// and bO, whose gate __gb__1951358650 is absent here) is the gate-off branch: only the button's own focus-visible focus
// or non-modifier key press (`r`) moves focus, a pointer press clears it, and a mouse-clicked retry that recovers leaves
// focus alone. After a move LO calls N(n) (shared-frame Co, swallowHeldEnter) and stops it on the next microtask if the
// target is already gone.
const RETRY_MODIFIER_KEYS = ['Alt', 'AltGraph', 'CapsLock', 'Control', 'Meta', 'Shift'];
function KnowledgeRetryButton({ pressed, focusAfter }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    let keyboard = false, pointing = false;
    const onFocusIn = event => { try { keyboard = !pointing && event.target?.matches?.(':focus-visible') === true; } catch { keyboard = false; } };
    const onPointerDown = () => { keyboard = false; pointing = true; setTimeout(() => { pointing = false; }, 0); };
    const onKeyDown = event => { if (!RETRY_MODIFIER_KEYS.includes(event.key)) keyboard = true; };
    node.addEventListener('focusin', onFocusIn);
    node.addEventListener('pointerdown', onPointerDown);
    node.addEventListener('keydown', onKeyDown);
    return () => {
      node.removeEventListener('focusin', onFocusIn);
      node.removeEventListener('pointerdown', onPointerDown);
      node.removeEventListener('keydown', onKeyDown);
      const doc = node.ownerDocument;
      if (!keyboard || !node.contains(doc.activeElement)) return;
      const target = focusAfter?.current ?? null;
      if (!target) return;
      // Ut's resolver: `N() || e?.scrollIntoView({block:"nearest"})`; N() (inside OO, the pointer case) is false here.
      target.scrollIntoView?.({ block: 'nearest' });
      target.focus({ preventScroll: true });
      if (doc.activeElement === target) { const stop = swallowHeldEnter(doc); queueMicrotask(() => { if (!target.isConnected) stop(); }); }
    };
  }, [focusAfter]);
  return <CdsButton ref={ref} variant="ghost" size="sm" busy={pressed.retrying} busyLabel={pressed.busyLabel} onClick={pressed.retry}>{t(KNOWLEDGE_COPY.tryAgain)}</CdsButton>;
}

/** The message for one file knowledge-add could not take (local-projects knowledge-add `failed`). */
export function knowledgeFailureMessage({ name, reason }) {
  if (reason === 'capacity') return t(KNOWLEDGE_COPY.uploadExceeds, { filename: name });
  if (reason === 'unsupported') return t(KNOWLEDGE_COPY.unsupported);
  return t(KNOWLEDGE_COPY.uploadFailed);
}
// A picked file the renderer can't read (File.arrayBuffer rejects, e.g. no read permission): named, so the rest of the
// batch still goes up and the user sees which one stayed behind.
export function knowledgeUnreadableMessage(name) {
  return t('“{name}” couldn’t be read.', { name });
}

// library-42 (6.28899.6 port, cited): c52b32660-CdTHYhl8.js:613/625 tags the card with `r(v, { tagName: C })`, C =
// D.toUpperCase(), v = shared-31-BVA5hc9B.js#Ig (exported $i): `<span class="flex min-w-0 rounded-full bg-surface-1">` around
// the Badge (shared-frame vy: variant "neutral", size "xs", truncate), Tooltip only with tooltipText (none here). It
// replaces 4.16336.0 shared-36 rv (the bordered 18px chip around `<p class="uppercase … text-[11px]">`). The badge is
// cds-core's 4.16336.0 Badge (vh): for neutral / xs / truncate it draws what 6.28899.6 vy draws (same classes, data-size
// "xs", the truncate span with the step-2 leading classes); vy's forced-colors outline classes are passed in className.
const BADGE_FORCED_COLORS = 'forced-colors:[&:not(:focus-visible)]:[outline:1px_solid_CanvasText] forced-colors:[&:not(:focus-visible)]:[outline-offset:-1px]';
function KnowledgeFileTagBadge({ tagName }) {
  return <span className="flex min-w-0 rounded-full bg-surface-1"><CdsBadge variant="neutral" size="xs" truncate className={BADGE_FORCED_COLORS}>{tagName}</CdsBadge></span>;
}

/**
 * c52b32660 fe for a local knowledge file: the mD thumbnail (title, the FD size of its text as the subtitle — fe's
 * `Z(s, r)` over content_length —, the OD tag GE names, the accessible name "title, tag, size") in the rail list's
 * `{ size: "stretch", isEditable, isInSelectionMode }` (Te's X) with Te's `isSelected` / `handleSelect` (library-pages
 * r4-03: the hover checkbox "Select: {name}"). No preview: fe's click opens c52b32660 de over the claude.ai document,
 * which a local file has no viewer for, so the card is not a button.
 */
export function KnowledgeFileCard({ file, projectId, editable = true, onRemove, selecting = false, selected = false, onSelect }) {
  const intl = useIntl();
  const title = file.name;
  const tagName = knowledgeFileTagName(title);
  const subtitle = Number.isFinite(file.chars) ? formatKnowledgeFileSize(intl, file.chars) : undefined;
  const handleSelect = onSelect ? (checked, range) => onSelect(file, checked, range) : undefined;
  // ge: `{onClick:d,onOpen:f,isPreviewOpen:p,setIsPreviewOpen:m} = ae({handleClick,isInSelectionMode,handleSelect,isSelected})`,
  // the thumbnail with handleClick d / handleOpen f, then `t(Y,{doc:a,isOpen:p,onClose:()=>m(!1)})`. The doc is the local
  // file as the claude.ai project doc Y / P read (uuid, project_uuid, file_name; content is read on open).
  const { onClick, onOpen, isPreviewOpen, setIsPreviewOpen } = useKnowledgeCardPreview({ isInSelectionMode: selecting, handleSelect, isSelected: onSelect ? selected : undefined });
  const doc = useMemo(() => ({ uuid: file.id, project_uuid: projectId, file_name: title, content: '', content_length: file.chars }), [file.id, projectId, title, file.chars]);
  return <>
    <KnowledgeFileThumbnail size="stretch" isEditable={editable} isInSelectionMode={selecting} title={title} subtitle={subtitle}
      tag={<KnowledgeFileTagBadge tagName={tagName.toUpperCase()} />} accessibleName={[title, tagName, subtitle].filter(Boolean).join(', ')}
      isSelected={onSelect ? selected : undefined} handleSelect={handleSelect} handleClick={onClick} handleOpen={onOpen}
      handleRemove={onRemove ? () => onRemove(file) : undefined} />
    {projectId && <KnowledgeFilePreviewDialog doc={doc} isOpen={isPreviewOpen} onClose={() => setIsPreviewOpen(false)} />}
  </>;
}

/** A file larger than this is not read in the renderer (project-knowledge.mjs MAX_FILE_BYTES refuses it in main too). */
export const KNOWLEDGE_FILE_MAX_BYTES = 32 * 1024 * 1024;
const noop = () => {};
// library-fix2 Q9: the illustration SVGs are not in the bundle; keep the 105x56 box, without Chromium's broken-image frame.
const hideBrokenImage = event => { event.currentTarget.style.visibility = 'hidden'; };
/** c52b32660 Ce: the selection item type of a project doc (Te's `z({ uuid, type: Ce }, checked, range)`). */
const KNOWLEDGE_DOC_TYPE = 'project_docs';

/**
 * cf2f34ee4 ni over a local project: the Xt header ("Files", the sliced _r "Add files" control), then c52b32660 xe: the
 * loading block, the empty card, or the sliced ge capacity bar (in xe's `mb-3 grid grid-rows-[1fr] animate-knowledge-expand`
 * wrapper) over the fe cards; the host's refusal lines below. `initial` ({files, stats}) paints first (SSR tests); the
 * list call still refreshes it. _r's services (ChatKnowledgeHostContext): the token count and capacity, "Add text
 * content" (knowledge-add-text) and the files picked in its hidden input (knowledge-add-content).
 */
export function SourceProjectKnowledge({ project, call, initial = null }) {
  const [files, setFiles] = useState(initial?.files ?? null), [stats, setStats] = useState(initial?.stats ?? null);
  const [busy, setBusy] = useState(false);
  // U-ALL-FIX-1126: the section's failures are toasts, as the official project doc mutations report them (shared-212's
  // delete / upload hooks call the ErrorsProvider's addError); the section draws no inline alert lines of its own.
  const { addError } = useErrors();
  // 6.28899.6 c52b32660-CdTHYhl8.js#ft: a removal that went through says "Removed from project" through oe = shared-206
  // _x (exported Dh; key "project-removal", inFrontWindow), the polite live region (library-13b: an announcement, not a
  // visible toast), for one card and for the selection's delete alike.
  const removedToast = useCallback(() => announcePolite(t(KNOWLEDGE_COPY.removed)), []);
  const setErrors = useCallback(messages => { for (const message of messages) if (message) addError(message); }, [addError]);
  // c52b32660 xe `[G, ue] = r(null)`: the card's Remove asks first (q keeps { fileName, remove } for this project); ue
  // (Jl "Remove {name}?" / "Remove file", closeOnConfirm) removes on confirm. A removal kept for another project is dropped.
  const [pendingRemoval, setPendingRemoval] = useState(null);
  const apply = useCallback(result => { if (Array.isArray(result?.files)) setFiles(result.files); if (result?.stats) setStats(result.stats); }, []);
  const refresh = useCallback(() => call('local-projects', { action: 'knowledge-list', id: project.id }).then(apply, () => {}), [call, project.id, apply]);
  // library-25: 6.28899.6 c52b32660-CdTHYhl8.js#Ge: a list that failed to load (knowledgeRetry) shows "Couldn’t load
  // files" with a "Try again" button (Ut: ghost sm, busy while retrying) in the empty card, not a toast. Ge's "You’re
  // offline" branch reads the network query's paused state; the local list never pauses, so that branch stays off.
  const [loadFailed, setLoadFailed] = useState(false), [retrying, setRetrying] = useState(false);
  const loadAgain = useCallback(() => {
    setRetrying(true);
    return call('local-projects', { action: 'knowledge-list', id: project.id }).then(result => { setLoadFailed(false); apply(result); }, () => setLoadFailed(true)).finally(() => setRetrying(false));
  }, [call, project.id, apply]);
  // Wt's knowledgeRetry (`{ onRetry, retrying }` while nothing is listed and a read failed or is being retried) through
  // c2f8a30d3 Ie (library-25 fix2).
  const pressed = useKnowledgeRetry(loadFailed && !files?.length ? { retrying, onRetry: loadAgain } : undefined);
  useEffect(() => {
    let active = true;
    setLoadFailed(false);
    call('local-projects', { action: 'knowledge-list', id: project.id }).then(result => { if (active) apply(result); }, () => { if (active) setLoadFailed(true); });
    return () => { active = false; };
  }, [call, project.id, apply]);
  // A failed removal shows the official delete failure toast and re-reads the list (the mutation's settle invalidates the
  // project docs query), so a file that is already gone leaves the grid.
  async function remove(file) {
    try { apply(await call('local-projects', { action: 'knowledge-remove', id: project.id, fileId: file.id })); removedToast(); }
    catch { setErrors([t(KNOWLEDGE_COPY.deleteFailed)]); void refresh(); }
  }
  // library-pages r4-03: c52b32660 Ve over the local files (c618e4d0c y: the selected { uuid, type } items, shift-range,
  // select all, the selection mode) and Te's W (the selected ids). r4-04: c52b32660 Ae (U): called when a removal is
  // asked for, its result when it is confirmed: once the alertdialog is gone the focus goes to the next card's checkbox,
  // else to the "Add files" trigger.
  const selectable = useMemo(() => (files ?? []).map(file => ({ uuid: file.id, type: KNOWLEDGE_DOC_TYPE })), [files]);
  const { selectedItems, handleSelect, selectAllItems, isInSelectionMode, toggleSelectMode } = useKnowledgeSelection(selectable, false);
  const selectedIds = useMemo(() => new Set(selectedItems.map(item => item.uuid)), [selectedItems]);
  const gridRef = useRef(null), toolbarRef = useRef(null), addFilesButtonRef = useRef(null);
  const [deleting, setDeleting] = useState(false);
  const focusAfterRemoval = useKnowledgeRemovalFocus({ isInSelectionMode, gridRef, toolbarRef, addFilesButtonRef });
  // Te's q: `let t = U(), n = () => { t?.(); e.remove(); }`.
  const ask = removal => { const handOff = focusAfterRemoval(); setPendingRemoval({ projectId: project.id, removal: { ...removal, remove: () => { handOff?.(); removal.remove(); } } }); };
  const askToRemove = file => ask({ fileName: file.name, remove: () => { void remove(file); } });
  // Ve's handleDeleteSelected: leave the selection mode, then remove every selected file (knowledge-remove per file).
  async function removeSelected() {
    const ids = selectedItems.map(item => item.uuid);
    toggleSelectMode(false); setDeleting(true);
    try { for (const fileId of ids) apply(await call('local-projects', { action: 'knowledge-remove', id: project.id, fileId })); if (ids.length) removedToast(); }
    catch { setErrors([t(KNOWLEDGE_COPY.deleteFailed)]); void refresh(); }
    finally { setDeleting(false); }
  }
  const removal = pendingRemoval?.projectId === project.id ? pendingRemoval.removal : null;
  const removeDialog = <KnowledgeRemoveDialog key="remove-dialog" removal={removal} onClose={() => setPendingRemoval(null)} />;
  const host = useMemo(() => ({
    // library-fix2 Q8: c9260427e P's body (KnowledgeDocPreview): the file's text (knowledge-read changes nothing), drawn by
    // the host file viewer in Y's bordered 70vh box, rendered ("normal") or as source ("raw").
    readFile: fileId => call('local-projects', { action: 'knowledge-read', id: project.id, fileId }),
    // The host viewer is a flex column that fills a sized box (as SourceArtifactViewer's body column does).
    renderDoc: ({ fileName, content, viewing }) => <div className="relative h-full"><div className="absolute inset-0 flex flex-col overflow-hidden">
      <SourceFileViewer showHeader={false} presentation="pane" file={{ path: fileName, text: content }} displayPath={fileName} fullPath={fileName}
        scopeKey={`project-knowledge:${project.id}:${fileName}`} viewMode={viewing === 'raw' ? 'source' : 'preview'} onViewModeChange={noop}
        renderMarkdown={text => <SourceMarkdown text={text} sessionKey={`project-knowledge:${project.id}`} />} />
    </div></div>,
    tokens: stats?.tokens ?? 0,
    capacity: stats?.capacity ?? 200000,
    // _r's onSave: a refusal throws, so _r shows its own "Error saving text content".
    addText: async ({ name, text }) => {
      setErrors([]);
      const result = await call('local-projects', { action: 'knowledge-add-text', id: project.id, title: name, content: text });
      apply(result);
      if (!result?.added?.length) {
        const failure = result?.failed?.[0];
        if (failure?.reason === 'capacity') setErrors([knowledgeFailureMessage(failure)]);
        throw new Error('Error saving text content');
      }
      return result;
    },
    uploadFiles: async picked => {
      setErrors([]);
      const messages = [], payload = [];
      for (const file of Array.from(picked ?? [])) {
        if (file.size > KNOWLEDGE_FILE_MAX_BYTES) messages.push(knowledgeFailureMessage({ name: file.name, reason: 'too_large' }));
        else {
          // Each file is read on its own: one unreadable file is reported and the others still upload (cf2f34ee4's onChange
          // awaits this without a catch, so a rejection here would drop the whole selection silently).
          try { payload.push({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }); }
          catch { messages.push(knowledgeUnreadableMessage(file.name)); }
        }
      }
      try {
        if (payload.length) {
          const result = await call('local-projects', { action: 'knowledge-add-content', id: project.id, files: payload });
          apply(result);
          messages.push(...(result?.failed ?? []).map(knowledgeFailureMessage));
        }
      } catch (error) { messages.push(error.message); }
      setErrors(messages);
    },
  }), [call, project.id, apply, setErrors, stats?.tokens, stats?.capacity]);
  const list = files ?? [];
  // cf2f34ee4 ni: a plain Jt container (`w-full px-[1.375rem] py-4` + "flex flex-col gap-2 mb-1"); the "Project knowledge"
  // region is the page rail around it (c71dee58b Wp / ns, source-projects.jsx), so this section names no landmark.
  return <ChatKnowledgeHostContext.Provider value={host}>
    <div className="w-full px-[1.375rem] py-4 flex flex-col gap-2 mb-1" data-project-knowledge="">
      <div className="h-6 w-full flex flex-row items-center justify-between gap-4">
        <h3 className="text-secondary text-body-medium">{t(KNOWLEDGE_COPY.files)}</h3>
        <div className="flex flex-row items-center gap-2">
          <KnowledgeAddMenu projectUuid={project.id} isStarterProject={false} isUploading={busy} setIsUploadingDoc={setBusy} triggerRef={addFilesButtonRef}
            setIsUploadingGithubSync={noop} setIsUploadingMcpSync={noop} />
        </div>
      </div>
      {files === null && !loadFailed ? <div className="h-[10rem] w-full bg-surface-0 rounded-2xl" />
        /* web-live-482626c0a9 c52b32660-DHfyHCHU.js#Yt: failed & empty cards use text-secondary; empty card offers sm Add files button */
        : !list.length && loadFailed ? <div className="text-center h-[10rem] bg-surface-0 rounded-2xl flex flex-col gap-3 items-center justify-center text-secondary text-caption-regular">
          <KnowledgeLoadAlert pressed={pressed}>{t(KNOWLEDGE_COPY.loadFailed)}</KnowledgeLoadAlert>
          <KnowledgeRetryButton pressed={pressed} focusAfter={addFilesButtonRef} />
          {removeDialog}
        </div>
        : !list.length ? <div className="text-center h-[10rem] bg-surface-0 rounded-2xl flex flex-col gap-3 items-center justify-center text-secondary text-caption-regular">
          {/* library-fix2 Q9: c52b32660's two illustrations, as official renders them (105x56, dark:hidden / hidden
              dark:block). Neither the 4.16336.0 nor the 4.23118.1 bundle ships these SVGs, so they load nothing here
              (alt "", the boxes keep official's layout; a failed load hides the box's broken-image frame); the missing art is
              the recorded difference. */}
          <img loading="lazy" src="/images/illustrations/project-knowledge-light-mode.svg" alt="" width={105} height={56} className="dark:hidden" onError={hideBrokenImage} />
          <img loading="lazy" src="/images/illustrations/project-knowledge-dark-mode.svg" alt="" width={105} height={56} className="hidden dark:block" onError={hideBrokenImage} />
          <div className="max-w-[14.5rem]">{t(KNOWLEDGE_COPY.empty)}</div>
          <CdsButton size="sm" aria-haspopup="menu" onClick={() => addFilesButtonRef.current?.click()}>{t(KNOWLEDGE_COPY.addFiles)}</CdsButton>
          {removeDialog}
        </div>
        : <div className="flex flex-col mb-1">
          <div className="mb-3 grid grid-rows-[1fr] animate-knowledge-expand">
            <div className="min-h-0 min-w-0 self-start"><KnowledgeCapacityBar projectUuid={project.id} /></div>
          </div>
          {/* Te's ke: the selection toolbar (c618e4d0c x) in its presence wrapper, shown in selection mode. */}
          <div className="ms-1 -me-2.5"><Presence>
            {isInSelectionMode && <Presence.Div key="item-management-menu" className="grid grid-rows-[1fr]" enterClassName="animate-knowledge-expand" exit={{ opacity: 0, height: 0 }}>
              <div ref={toolbarRef} className="min-h-0 min-w-0 self-start">
                <KnowledgeSelectionToolbar isLoading={deleting} numSelected={selectedItems.length} totalNumItems={list.length} handleSelectAll={selectAllItems}
                  handleCancel={() => toggleSelectMode(false)} handleDeleteSelected={() => ask({ count: selectedItems.length, remove: () => { void removeSelected(); } })} />
              </div>
            </Presence.Div>}
          </Presence></div>
          <ul ref={gridRef} className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-3 mt-3">
            {list.map(file => <KnowledgeFileCard key={file.id} file={file} projectId={project.id} onRemove={askToRemove} selecting={isInSelectionMode} selected={selectedIds.has(file.id)}
              onSelect={(target, checked, range) => handleSelect({ uuid: target.id, type: KNOWLEDGE_DOC_TYPE }, checked, range)} />)}
          </ul>
          {removeDialog}
        </div>}
      {stats?.over && <p role="alert" className="text-danger text-body mt-2">{t(KNOWLEDGE_COPY.exceeds)}</p>}
    </div>
  </ChatKnowledgeHostContext.Provider>;
}

/** c71dee58b td: the segments (Chat first) and the value it falls back to (cowork). */
export const COMPOSER_MODES = Object.freeze([
  Object.freeze({ value: 'chat', icon: 'ChatSimple', label: 'Chat' }),
  Object.freeze({ value: 'cowork', icon: 'Chat', label: 'Cowork' }),
]);
export const composerModeOf = surface => COMPOSER_MODES.some(entry => entry.value === surface) ? surface : 'cowork';
/**
 * c71dee58b td's gates (G5, chatfn-projects-03): `g = Nt && !!n && m` offers Chat — Nt the desktop boot feature
 * chatIn3p (shared-52 tk; on here, surface-nav-model.mjs), n the route's space (a local project page always has one), m
 * shared-78 mT (desktopBootFeatures chatTab "supported"; the host has its Chat tab) — and `_ = !h` offers Cowork, h =
 * shared-78 FJ (Cowork "blocked_by_org_admin"; here: Cowork switched off, CODE_DESKTOP_COWORK=0, E60). The control is
 * drawn only with two segments (`x.length > 1`); the mode falls back to the first offered one, else "cowork".
 */
export function composerModeSegments({ chatIn3p = true, spaceId = true, chatTab = true, coworkBlocked = false } = {}) {
  return COMPOSER_MODES.filter(entry => entry.value === 'chat' ? !!(chatIn3p && spaceId && chatTab) : !coworkBlocked);
}
export function composerModeIn(value, segments) {
  return segments.some(entry => entry.value === value) ? value : segments[0]?.value ?? 'cowork';
}
export function SourceProjectComposerMode({ value, onChange, disabled = false, gates = {} }) {
  const segments = composerModeSegments(gates);
  if (segments.length < 2) return null;
  const current = composerModeIn(composerModeOf(value), segments);
  return <CdsSegmentedControl segments={segments.map(entry => ({ value: entry.value, icon: entry.icon, label: t(entry.label) }))}
    value={current} onChange={next => { if (next !== current) onChange?.(next); }} disabled={disabled}
    aria-label={t('Composer mode')} className="self-start" />;
}

/** shared-182 es (zr in shared-16 Sf): the project picker shows 8.5 rows before it scrolls. */
export const PROJECT_PICKER_MAX_VISIBLE = 8.5;
/** shared-16 yf (a chat row) and fm's move-to-space block (a Cowork row): the trigger and the remove item's test ids. */
const PROJECT_MENU_TEST_IDS = Object.freeze({
  chat: Object.freeze({ trigger: 'move-to-project-trigger', remove: 'remove-from-project-trigger' }),
  cowork: Object.freeze({ trigger: 'move-to-space-trigger', remove: 'remove-from-space-trigger' }),
});
const stamp = value => (typeof value === 'number' ? value : Date.parse(value) || 0);

/** Cf / gm's rows for the local projects: the query (trimmed, lower-cased) matches the name; most recently updated first. */
export function projectPickerRows({ projects = [], currentProjectId = null, query = '' } = {}) {
  const typed = String(query ?? '').trim().toLowerCase();
  return (Array.isArray(projects) ? projects : [])
    .filter(project => typeof project?.id === 'string' && typeof project.name === 'string' && (!typed || project.name.toLowerCase().includes(typed)))
    .sort((a, b) => (a.id === currentProjectId ? -1 : b.id === currentProjectId ? 1 : 0) || stamp(b.updatedAt) - stamp(a.updatedAt) || a.name.localeCompare(b.name));
}

/**
 * shared-16 nf: a create row — "New project" (icon Add) with no name, else "Create" and the typed name in a neutral
 * badge (aria-label "Create project {projectName}"); test id picker-create-project.
 */
export function ProjectCreateRow({ name = '', onClick, testId = 'picker-create-project' }) {
  if (!name) return <SourceMenu.Item data-testid={testId} icon="Add" onClick={onClick}>{t('New project')}</SourceMenu.Item>;
  return <SourceMenu.Item data-testid={testId} icon="Add" onClick={onClick} aria-label={t('Create project {projectName}', { projectName: name })}>
    <span className="flex min-w-0 items-center gap-xs">{t('Create')}<CdsBadge variant="neutral" truncate>{name}</CdsBadge></span>
  </SourceMenu.Item>;
}

/**
 * shared-16 yf for a chat row, and fm's move-to-space block for a Cowork row (kind "cowork"): the submenu (icon
 * Projects, "Add to project" / "Change project") over Sf's SearchablePopup (min-w-60, 8.5 rows; "Search projects", or
 * "Search or create a project" when a project can be created here — Sf's createOffered, local projects always can — with
 * Enter creating the typed name) listing Cf / gm's radio rows ("No matches" while searching, else "No projects yet"), rf's
 * create rows (nf "New project" and a separator before the list when not searching, "Create {name}" after it while
 * typing), then "Remove from project" (icon ProjectsX) when the session is in one. projects: config.localProjects.
 * onCreateProject(name): the host's New project dialog with that name (xf), which then moves the session there.
 */
export function SourceChatProjectMenuItems({ projects = [], currentProjectId = null, onMove, onRemove, onCreateProject = null, kind = 'chat' }) {
  const ids = PROJECT_MENU_TEST_IDS[kind] ?? PROJECT_MENU_TEST_IDS.chat;
  const current = currentProjectId && projects.some(project => project.id === currentProjectId) ? currentProjectId : null;
  const label = current ? t('Change project') : t('Add to project');
  const create = typeof onCreateProject === 'function';
  const searchLabel = create ? t('Search or create a project') : t('Search projects');
  return <>
    <SourceMenu.Submenu>
      <SourceMenu.SubmenuTrigger data-testid={ids.trigger} icon="Projects">{label}</SourceMenu.SubmenuTrigger>
      <EnvironmentSearchablePopup className="min-w-60" label={label} searchLabel={searchLabel} maxVisibleItems={PROJECT_PICKER_MAX_VISIBLE}
        onSubmitQuery={create ? typed => { const name = String(typed ?? '').trim(); if (name) onCreateProject(name); } : undefined}>
        {(query, typed) => {
          const rows = projectPickerRows({ projects, currentProjectId: current, query });
          const searching = !!query;
          const newRow = create && !searching ? <><ProjectCreateRow onClick={() => onCreateProject('')} /><SourceMenu.Separator /></> : null;
          const typedRow = create && typed ? <ProjectCreateRow key="create" name={typed} onClick={() => onCreateProject(typed)} /> : null;
          /* web-live-482626c0a9 shared-27-DL5ZeG7Y.js#CD: picker empty hint uses text-secondary */
          const list = rows.length ? <SourceMenu.Group>
            {rows.map(project => <SourceMenu.Item key={project.id} checked={project.id === current} checkedRole="radio" labelDir="auto"
              onClick={() => { if (project.id !== current) onMove?.(project.id); }}>{project.name}</SourceMenu.Item>)}
          </SourceMenu.Group> : typedRow ? null : <div className="px-md py-sm text-footnote text-secondary">{t(searching ? 'No matches' : 'No projects yet')}</div>;
          return <>{newRow}{list}{typedRow}</>;
        }}
      </EnvironmentSearchablePopup>
    </SourceMenu.Submenu>
    {current && <SourceMenu.Item data-testid={ids.remove} icon="ProjectsX" onClick={() => onRemove?.(current)}>{t('Remove from project')}</SourceMenu.Item>}
  </>;
}
