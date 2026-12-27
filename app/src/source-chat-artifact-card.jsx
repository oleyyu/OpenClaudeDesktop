import React, { useEffect, useId } from 'react';
// Chat & Cowork ResourceCard (web-live-482626c0a9):
//   - Card shell: shared-frame-CnPzUlNh.js#hg (Card) + #s7 (CardLink)
//   - ResourceCard layout & tint maps: shared-974-Cd4SWtBq.js#w2 / #de / #tl / #aa / #ta / #la / #le / #ee
//   - Artifact MIME -> category -> icon/hue: shared-141-D9KSQRWv.js#_n + shared-frame-rest-BKtoQhtw.js#ae
//   - Artifact block state/copy (drafting/editing/stopped/version): c25d66042-B9m30SAp.js#ls / #cs
// Replaces the legacy 4.16336.0 artifact-block-cell (shared-38#qa) and its rotated 52x71 thumbnail.
// Keeps cds-core on 4.16336.0 (D1) and drawer focus restoration via cds-core shared-2 Y_.
import { artifactCellType, transcriptStaysPutAttribute } from './generated/chat-artifact-card-v4/index.mjs';
import { Y_ as drawerTriggerStore } from './generated/cds-core/shared-2.mjs';
import { CdsIcon, CdsShimmer, CdsSpinner, clsx } from './cds-core.mjs';
import { chatArtifactsInputSchema } from './source-chat-artifact-card-adapters.jsx';
import { ARTIFACT_TYPES, artifactToolCall, artifactType } from './chat-artifact-model.mjs';
import { t } from '../electron/i18n/index.mjs';

// web-live-482626c0a9 shared-974-Cd4SWtBq.js#aa (icon glyph color)
const RESOURCE_ICON_TEXT = Object.freeze({
  gray: 'text-secondary',
  orange: 'text-tint-orange',
  blue: 'text-tint-blue',
  green: 'text-tint-green',
  red: 'text-tint-red',
  violet: 'text-tint-violet',
  magenta: 'text-tint-magenta',
  aqua: 'text-tint-aqua',
  yellow: 'text-tint-yellow',
});

// web-live-482626c0a9 shared-974-Cd4SWtBq.js#ta (32x32 icon chip background)
const RESOURCE_ICON_BG = Object.freeze({
  gray: 'bg-neutral',
  orange: 'bg-tint-orange',
  blue: 'bg-tint-blue',
  green: 'bg-tint-green',
  red: 'bg-tint-red',
  violet: 'bg-tint-violet',
  magenta: 'bg-tint-magenta',
  aqua: 'bg-tint-aqua',
  yellow: 'bg-tint-yellow',
});

// web-live-482626c0a9 shared-974-Cd4SWtBq.js#la (selected / open card opaque tint, no blue border)
const RESOURCE_ACTIVE_BG = Object.freeze({
  gray: 'bg-neutral-hover',
  orange: 'bg-tint-orange-opaque',
  blue: 'bg-tint-blue-opaque',
  green: 'bg-tint-green-opaque',
  red: 'bg-tint-red-opaque',
  violet: 'bg-tint-violet-opaque',
  magenta: 'bg-tint-magenta-opaque',
  aqua: 'bg-tint-aqua-opaque',
  yellow: 'bg-tint-yellow-opaque',
});

// web-live-482626c0a9 shared-141-D9KSQRWv.js#_n + shared-frame-rest-BKtoQhtw.js#ae + c25d66042-B9m30SAp.js#cs
export const ARTIFACT_RESOURCE_LOOK = Object.freeze({
  [ARTIFACT_TYPES.Text]: Object.freeze({ icon: 'File', hue: 'blue', labelKey: 'Text' }),
  [ARTIFACT_TYPES.Markdown]: Object.freeze({ icon: 'File', hue: 'blue', labelKey: 'Document' }),
  [ARTIFACT_TYPES.Html]: Object.freeze({ icon: 'Globe', hue: 'yellow', labelKey: 'Interactive artifact' }),
  [ARTIFACT_TYPES.React]: Object.freeze({ icon: 'Globe', hue: 'yellow', labelKey: 'Interactive artifact' }),
  [ARTIFACT_TYPES.Code]: Object.freeze({ icon: 'Code', hue: 'gray', labelKey: 'Code' }),
  [ARTIFACT_TYPES.Svg]: Object.freeze({ icon: 'Image', hue: 'red', labelKey: 'Image' }),
  [ARTIFACT_TYPES.Mermaid]: Object.freeze({ icon: 'Diagram', hue: 'green', labelKey: 'Diagram' }),
});

export function artifactResourceLook(type) {
  if (!type) return { icon: 'Artifacts', hue: 'gray', label: null };
  const entry = ARTIFACT_RESOURCE_LOOK[artifactType(type)];
  if (!entry) return { icon: 'Artifacts', hue: 'gray', label: null };
  return { icon: entry.icon, hue: entry.hue, label: t(entry.labelKey) };
}

// web-live-482626c0a9 shared-974-Cd4SWtBq.js#le / #ee / #nu (delivered file icon + hue mapping)
const AUDIO_EXTS = new Set(['mp3', 'wav', 'ogg', 'oga', 'opus', 'flac', 'aac', 'm4a', 'wma', 'aiff']);
const VIDEO_EXTS = new Set(['mp4', 'mov', 'webm', 'mkv', 'avi', 'ogv', '3gp']);
const WEB_EXTS = new Set(['html', 'htm', 'xhtml']);
const ARCHIVE_EXTS = new Set(['zip', 'tar', 'gz', 'tgz', 'bz2', 'xz', '7z', 'rar']);

export function deliveredFileResourceLook(fileName, kind) {
  const ext = typeof fileName === 'string' && fileName.includes('.') ? fileName.split('.').pop().toLowerCase() : '';
  if (ext === 'pdf') return { icon: 'File', hue: 'red' };
  if (WEB_EXTS.has(ext)) return { icon: 'Globe', hue: 'yellow' };
  if (AUDIO_EXTS.has(ext)) return { icon: 'Speaker', hue: 'aqua' };
  if (VIDEO_EXTS.has(ext)) return { icon: 'Play', hue: 'magenta' };
  if (ARCHIVE_EXTS.has(ext)) return { icon: 'File', hue: 'gray' };
  switch (kind) {
    case 'doc': return { icon: 'File', hue: 'blue' };
    case 'code': return { icon: 'Code', hue: 'gray' };
    case 'table': return { icon: 'Database', hue: 'green' };
    case 'spreadsheet': return { icon: 'Spreadsheet', hue: 'green' };
    case 'preso': return { icon: 'Slides', hue: 'orange' };
    case 'image': return { icon: 'Image', hue: 'red' };
    case 'diagram': return { icon: 'Diagram', hue: 'green' };
    case 'skill': return { icon: 'Scroll', hue: 'violet' };
    case 'plugin': return { icon: 'Plugin', hue: 'violet' };
    default: return { icon: 'File', hue: 'gray' };
  }
}

/**
 * Reusable Chat / Cowork ResourceCard (web-live-482626c0a9 shared-974#w2 / #de / #tl + shared-frame#hg / #s7).
 * Used by both SourceChatArtifactCard (Chat artifacts) and source-deliverables.jsx SharedFiles (Cowork present_files).
 * Geometry: w-full max-w-130 (520px), 64px height (.cds-card-body 16px pad + 32px row), 12px radius (.cds-card),
 * zero border (--cds-flat-edge: 0px), --cds-fill-card 3% ink fill (5.5% hover), 32x32 rounded-chip (5.5px) icon chip.
 */
export function ChatResourceCard({
  icon = 'File',
  iconColor = 'gray',
  title,
  openTitle,
  meta = [],
  hiddenNote = null,
  active = false,
  muted = false,
  onOpen,
  openTestId,
  blockTestId,
  actions = null,
  actionsAlwaysVisible = true,
  className,
  ...rest
}) {
  const metaId = useId();
  const hue = iconColor && RESOURCE_ICON_BG[iconColor] ? iconColor : 'gray';
  const effectiveHue = muted ? 'gray' : hue;
  const visibleMeta = (Array.isArray(meta) ? meta : [meta]).filter((segment) => segment !== null && segment !== undefined && segment !== false && segment !== '');
  const activeBg = active ? (RESOURCE_ACTIVE_BG[effectiveHue] ?? RESOURCE_ACTIVE_BG.gray) : undefined;
  const look = activeBg ? 'flat' : 'filled';
  const labelText = typeof openTitle === 'string' && openTitle
    ? openTitle
    : typeof title === 'string' && title
      ? title
      : '';
  const ariaLabel = labelText ? t('View {title}', { title: labelText }) : t('Open artifact');

  return (
    <div
      data-cds="Card"
      data-cds-card-look={look}
      data-testid={blockTestId}
      data-file-row-card=""
      className={clsx('cds-card group/card ground-over w-full max-w-130', className)}
      {...rest}
    >
      <span
        aria-hidden="true"
        className={clsx('cds-card-fill', activeBg && 'cds-card-fill-see-through', activeBg)}
      />
      <div data-cds-card-body="" className="cds-card-body ground-next">
        <div
          data-cds="ResourceCard"
          className={clsx('flex items-center font-sans', actions && actionsAlwaysVisible && 'max-sm:flex-wrap max-sm:gap-y-sm')}
        >
          <div className={clsx('flex min-w-0 flex-1 items-center gap-sm', actions && actionsAlwaysVisible && 'max-sm:basis-40')}>
            {/* web-live-482626c0a9 shared-974#tl: 32x32 rounded-chip (5.5px) tinted icon block with 20px (md) glyph */}
            <span
              aria-hidden="true"
              className={clsx(
                'flex size-[calc(2rem*var(--cds-rem-scale,1))] shrink-0 items-center justify-center rounded-chip',
                RESOURCE_ICON_TEXT[effectiveHue] ?? RESOURCE_ICON_TEXT.gray,
                RESOURCE_ICON_BG[effectiveHue] ?? RESOURCE_ICON_BG.gray,
              )}
            >
              {typeof icon === 'string' ? <CdsIcon name={icon} size="md" /> : icon}
            </span>
            <div className="flex h-[calc(2rem*var(--cds-rem-scale,1))] min-w-0 flex-1 flex-col justify-center">
              <div className={clsx('shrink-0 truncate text-heading font-medium', muted ? 'text-secondary' : 'text-primary')}>
                {onOpen ? (
                  <button
                    type="button"
                    data-cds="CardLink"
                    data-testid={openTestId}
                    aria-current={active || undefined}
                    aria-describedby={visibleMeta.length > 0 ? metaId : undefined}
                    aria-label={ariaLabel}
                    className="cds-reset cds-card-link cursor-interactive block w-full truncate text-start"
                    onClick={onOpen}
                  >
                    {title}
                  </button>
                ) : title}
              </div>
              <div
                id={metaId}
                className={clsx(
                  'h-lh shrink-0 flex-wrap overflow-hidden text-footnote font-normal text-secondary',
                  visibleMeta.length > 0 ? 'flex' : 'hidden',
                )}
              >
                {visibleMeta.map((segment, idx) => (
                  <span
                    key={idx}
                    className={
                      idx === 0
                        ? 'min-w-0 truncate'
                        : idx === visibleMeta.length - 1
                          ? 'max-w-max grow basis-[calc(4rem*var(--cds-rem-scale,1))] truncate'
                          : 'whitespace-nowrap'
                    }
                  >
                    {idx > 0 && <span className="px-1">{'\u00B7'}</span>}
                    {segment}
                  </span>
                ))}
              </div>
              {hiddenNote ? <span className="sr-only">{hiddenNote}</span> : null}
            </div>
          </div>
          {actions ? (
            <div className={actionsAlwaysVisible ? 'relative z-[1] shrink-0 max-sm:ms-auto' : 'cds-card-hover-actions relative z-[1]'}>
              <div className="ms-sm flex items-center gap-xs">{actions}</div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

const resultParts = (item) => (Array.isArray(item?.result?.content) ? item.result.content : Array.isArray(item?.contentItems) ? item.contentItems : []);
// The local tool's result names the version it wrote ("Created artifact: id (version 3, …)", chat-artifacts.mjs resultText).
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

/**
 * A transcript row as cc1aae219 sees a content block: an `artifacts` call is `{type: "tool_use", name: "artifacts", id,
 * input}` (the input carries the version the call wrote as version_number); any other row is a block of its own type.
 */
export function artifactToolUse(item) {
  const call = artifactToolCall(item);
  if (!call) return item ? { type: item.type ?? 'text' } : undefined;
  const version = artifactResultVersion(item);
  return { type: 'tool_use', name: 'artifacts', id: item.id, input: { ...parsedArguments(item), ...(version ? { version_number: version } : {}) } };
}

// cc1aae219 Y3's toolResult: present once the call settled; `cancelled` when it was stopped, `is_error` when it failed.
export function artifactToolResult(item) {
  if (!item || item.status === 'inProgress' || item.status === 'running' || item.status === 'pending') return undefined;
  if (item.status === 'interrupted' || item.status === 'declined' || item.status === 'cancelled') return { cancelled: true };
  return { is_error: item.status === 'failed' || item.status === 'error' || item.result?.isError === true || !!item.error };
}

const sameMessage = (a, b) => !!a && !!b && a.type !== 'userMessage' && b.type !== 'userMessage' && (a.turnId ?? null) === (b.turnId ?? null);

/**
 * The conversation's artifact store as the rows show it (shared-130 AY / kY): id -> {id, title, type, language}, each
 * field the latest a call (not a failed one) set. Rows are the displayed transcript rows, tool groups included.
 */
const recordsCache = new WeakMap();
export function chatArtifactRecords(rows) {
  if (!Array.isArray(rows)) return {};
  if (recordsCache.has(rows)) return recordsCache.get(rows);
  const records = {};
  const visit = (item) => {
    const call = artifactToolCall(item);
    if (!call || call.failed) return;
    const args = parsedArguments(item) ?? {};
    const record = records[call.id] ?? { id: call.id };
    for (const key of ['title', 'type', 'language']) if (typeof args[key] === 'string' && args[key]) record[key] = args[key];
    const version = artifactResultVersion(item);
    if (version && !(record.latestVersion >= version)) record.latestVersion = version;
    records[call.id] = record;
  };
  for (const row of rows) for (const item of Array.isArray(row?.toolGroup) ? row.toolGroup : [row]) visit(item);
  recordsCache.set(rows, records);
  return records;
}

/** Y3's per-row inputs from the displayed rows: the cell type (PB over the neighbouring rows of the same message), first / last. */
export function artifactCellOf(rows, index) {
  const item = rows[index];
  const previous = sameMessage(rows[index - 1], item) ? rows[index - 1] : undefined;
  const next = sameMessage(rows[index + 1], item) ? rows[index + 1] : undefined;
  return { cellType: artifactCellType(artifactToolUse(previous), artifactToolUse(next), artifactToolUse(item)),
    first: !previous, last: !next };
}

/** Closing the panel hands the focus back to the block that opened it (shared-2 vT restoreFocusToTrigger). */
export function restoreChatArtifactTrigger() {
  drawerTriggerStore.getState().restoreFocusToTrigger();
}

/**
 * Y3's onOpenArtifact(id, messageUuid, versionUuid, {toolUseId}) as the panel opens it: {id, toolUseId, version}, the
 * version only for a block that wrote an older one (the latest block leaves the panel on the latest, so a later write
 * still shows up there).
 */
export function artifactOpenRequest(rows, index, id, toolUseId) {
  const version = artifactResultVersion(rows?.[index]);
  const latest = chatArtifactRecords(rows)[id]?.latestVersion;
  return { id, toolUseId, ...(version && latest && version < latest ? { version } : {}) };
}

/**
 * One `artifacts` call row of a Chat rendered as official ResourceCard (web-live-482626c0a9 shared-974#w2/#de,
 * c25d66042#ls). No legacy pt-4/pb-4 padding: spacing is owned by AssistantMessage's gap-5 (20px).
 * Preserves data-testid="artifact-card-open", drawerTriggerStore focus restoration, and click-to-open / click-again-to-close.
 */
export function SourceChatArtifactCard({ rows, index, threadId, isStreaming = false, selected = null, onOpen, onClose }) {
  const item = rows?.[index];
  const block = artifactToolUse(item);
  const parsed = block?.type === 'tool_use' ? chatArtifactsInputSchema.safeParse(block.input) : { success: false };
  const input = parsed.success
    ? Object.fromEntries(Object.entries(parsed.data).filter(([, value]) => value !== undefined))
    : {};
  const toolResult = artifactToolResult(item);
  const stopped = toolResult?.cancelled === true;
  const records = chatArtifactRecords(rows);
  const storedRecord = input.id && Object.hasOwn(records, input.id) ? records[input.id] : undefined;
  const properties = { isClosed: toolResult !== undefined, ...(storedRecord ?? {}), ...input };
  const isSelected = Boolean(
    selected?.id
      && properties.id
      && selected.id === properties.id
      && (selected.toolUseId === undefined || selected.toolUseId === item?.id),
  );
  const isSelectedById = Boolean(selected?.id && input.id && selected.id === input.id);

  // Close drawer if a cancelled artifact was open and never produced a stored record (cc1aae219#c1).
  useEffect(() => {
    if (stopped && isSelectedById && !storedRecord) onClose?.();
  }, [stopped, isSelectedById, storedRecord, onClose]);

  if (block?.type !== 'tool_use') return null;
  if (!parsed.success || ((toolResult?.is_error || (stopped && !input.content)) && !input.id)) return null;

  const { cellType } = artifactCellOf(rows, index);
  // Hide intermediate edits when multiple edits target the same artifact in one message (shared-80#yf / cc1aae219#c1).
  if (cellType === 'multi_edit_not_last') {
    return <div className="hidden" {...{ [transcriptStaysPutAttribute]: '' }} />;
  }

  const isEdit = cellType !== 'individual_cell_create';
  const versionNum = Number.isInteger(input.version_number) && input.version_number > 1 ? input.version_number : undefined;
  // c25d66042-B9m30SAp.js#ls state machine
  const isEditing = !stopped && isEdit && isStreaming;
  const isDrafting = !stopped && !isEditing && !(properties.id && properties.title);
  const isWriting = isEditing || isDrafting || (!stopped && isStreaming && properties.isClosed === false);

  const stoppedText = t('Stopped');
  const titleNode = isDrafting
    ? <CdsShimmer variant="secondary" className="block truncate">{t('Drafting artifact...')}</CdsShimmer>
    : isEditing
      ? t('Making edits...')
      : (properties.title || stoppedText);
  const openTitleText = properties.title || t('artifact');

  const look = artifactResourceLook(properties.type);
  const iconContent = isWriting ? <CdsSpinner size="lg" inheritColor /> : look.icon;
  const statusMeta = stopped && properties.title
    ? stoppedText
    : versionNum
      ? t('Version {versionNum}', { versionNum })
      : null;
  const meta = [look.label, statusMeta].filter(Boolean);

  const canOpen = Boolean(!stopped && !isDrafting && properties.id);
  const handleOpen = canOpen
    ? (event) => {
        drawerTriggerStore.getState().setTriggerElement(event.currentTarget);
        if (isSelected) {
          onClose?.();
        } else {
          onOpen?.(artifactOpenRequest(rows, index, properties.id, item.id));
        }
      }
    : undefined;

  return (
    <div {...{ [transcriptStaysPutAttribute]: '' }} data-artifact-thread={threadId || undefined}>
      <ChatResourceCard
        icon={iconContent}
        iconColor={look.hue}
        title={titleNode}
        openTitle={openTitleText}
        meta={meta}
        active={isSelected}
        muted={stopped}
        onOpen={handleOpen}
        openTestId="artifact-card-open"
        blockTestId="artifact-card-block"
      />
    </div>
  );
}
