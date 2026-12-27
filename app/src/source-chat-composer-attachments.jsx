// Chat & Cowork composer attachments strip (C-01 / Cowork C26b).
// Mirrors web-live-482626c0a9 shared-36#xel / #Kv / #z3 / #M_, shared-25#si (MessageAttachments),
// and shared-styles ._files_2kd32:
//   - Mounted directly inside ChatComposerParts.Attachments (MessageAttachments), whose strip is
//     `flex items-end gap-xs *:shrink-0 overflow-x-auto overscroll-x-contain scroll-fade-x` (8px gap)
//     inside `[data-cds-composer-attachments]` (`px-1 pt-1 pb-2.5` = 4px 4px 10px, plus 8px card gap-y -> 186px card).
//   - Image, video, file, quote and pasted-text tiles default to 120x120 (7.5rem x 7.5rem), 12px radius (rounded-card),
//     hover-revealed remove (X) button, and click-to-preview.
//   - Pasted long text (>= 4096 UTF-8 bytes; web-live-482626c0a9 shared-36 `m < 4096` & shared-981#ay `> 4095`)
//     renders as a 120x120 rounded-card text excerpt tile with a PASTED badge (shared-36#Kv + shared-25#si variant="text").
// Code keeps ComposerAttachmentTiles (source-composer-tiles.jsx) completely untouched.
import React, { useId, useRef, useState } from "react";
import {
  AttachmentFile,
  AttachmentImage,
  AttachmentQuote,
  videoFileNamePattern,
} from "./generated/code-composer-v4/chat-composer-attachments.mjs";
import { ComposerVideoTile, videoMimeTypePattern } from "./generated/code-composer-v4/composer-attachment-tiles.mjs";
import { HeldTextDialog } from "./generated/code-composer-v4/composer-held-text-dialog.mjs";
import {
  CdsBadge,
  CdsButton,
  CdsCard,
  CdsDialog,
  CdsIcon,
  CdsTooltip,
  cdsClassNames,
} from "./cds-core.mjs";
import {
  annotationText,
  annotationWhere,
  attachmentLabel,
  attachmentOpenAction,
  attachmentViewerState,
  extensionOf,
} from "./composer-attachments-model.mjs";
import { convertedTooltip } from "./chat-attachment-model.mjs";
import { SourceImageViewer } from "./source-image-viewer.jsx";
import { SourcePopover } from "./source-popover";
import {
  SourceContextPill,
  SourceSelectedElementPill,
  attachmentStripHandlers,
  useAttachmentPreviewIntent,
} from "./source-selected-element.jsx";
import { getLocale, t, tn } from "../electron/i18n/index.mjs";

// web-live-482626c0a9 shared-36-DCpEjDDr.js (`m = MO(n); m < 4096`), shared-981-DpBP9RsS.js#ay (`new Blob([n]).size > 4095`),
// and frame-shell-common-CNAcZpCD.js#FS (`/[^\s\p{Cf}\uFFFC]/u.test(e)`).
export const CHAT_PASTE_FOLD_BYTES = 4096;
const VISIBLE_CONTENT_RE = /[^\s\p{Cf}\uFFFC]/u;
const textEncoder = typeof TextEncoder === "function" ? new TextEncoder() : null;

export function utf8ByteLength(text) {
  if (typeof text !== "string" || !text) return 0;
  if (textEncoder) return textEncoder.encode(text).length;
  return new Blob([text]).size;
}

export function shouldFoldPastedText(text) {
  return typeof text === "string" && VISIBLE_CONTENT_RE.test(text) && utf8ByteLength(text) >= CHAT_PASTE_FOLD_BYTES;
}

function isVideoEntry(entry) {
  return (
    entry?.file !== undefined &&
    entry.file !== null &&
    videoFileNamePattern.test(entry.name ?? "") &&
    videoMimeTypePattern.test(entry.file.type ?? "")
  );
}

function isPastedTextEntry(entry, pastedTexts) {
  if (!entry) return false;
  if (entry.kind === "text" || entry.pasted === true) return true;
  if (entry.kind !== "snippet" || entry.annotation || entry.sourceFile || entry.terminalTabId) return false;
  if (pastedTexts?.has?.(entry.text)) return true;
  return shouldFoldPastedText(entry.text);
}

function formatByteSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return undefined;
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

function fileDescription(entry) {
  if (Number.isFinite(entry?.converted?.pages) && entry.converted.pages > 0) {
    return tn(entry.converted.pages, "{count} page", "{count} pages");
  }
  return formatByteSize(entry?.size);
}

function annotationWhereLabel(annotation) {
  const where = annotationWhere(annotation);
  return annotation.side === "deletions" ? t("{where} (before changes)", { where }) : where;
}

function countLines(text) {
  if (typeof text !== "string" || !text) return 0;
  return text.split(/\r\n|\r|\n/).length;
}

function excerptText(text) {
  const normalized = String(text ?? "").replace(/\s+/g, " ").trim();
  return normalized.length > 240 ? normalized.slice(0, 240) : normalized;
}

function keepFocusOnRemoveMouseDown(event) {
  const button = event.target?.closest?.('button:not([data-cds="CardLink"])');
  if (button && event.currentTarget.contains(button)) event.preventDefault();
}

// Matches chat-composer-attachments.mjs#Nc / #Pc / #Mc / #il and web-live-482626c0a9 shared-36#Kv + shared-25#si (variant="text"):
// 120x120 (7.5rem), 12px radius (rounded-card), 5-line text excerpt without quote rail, PASTED badge, hover X remove button.
const TILE_SHELL_CLASS =
  "group/tile relative isolate size-[calc(7.5rem*var(--cds-rem-scale,1))] shrink-0 rounded-card outline-none focus-visible:shadow-focus";
const TILE_CARD_CLASS =
  "size-full [--cds-ring-color:var(--cds-border-strong)] [--cds-ring-inner:var(--cds-ring-hairline)] [--cds-ring-outer:0px]";
const REMOVE_BUTTON_CLASS = cdsClassNames(
  "cds-reset absolute -end-2 -top-2 z-[1] inline-flex size-5 items-center justify-center rounded-full",
  "bg-surface-3 text-secondary shadow-card-ring hover:text-primary",
  "outline-none focus-visible:shadow-focus focus-visible:outline-hidden",
  "before:absolute before:-inset-0.5 before:content-['']",
  "opacity-0 group-hover/tile:opacity-100 group-focus-visible/tile:opacity-100 group-has-[:focus-visible]/tile:opacity-100",
  "pointer-coarse:opacity-100 [@media(hover:none)]:opacity-100",
);

function PastedTextCard({ entry, onOpen, onRemove }) {
  const contentId = useId();
  const badgeId = useId();
  const lines = countLines(entry.text);
  const pastedTitle = t("Pasted text");
  const linesLabel = tn(lines || 1, "{count} line", "{count} lines");
  const cardLabel = `${pastedTitle}, ${linesLabel}`;
  const removeLabel = t("Remove {name}", { name: cardLabel });
  const badgeText = t("Pasted").toLocaleUpperCase(getLocale());
  const preview = excerptText(entry.text) || pastedTitle;

  const onKeyDown = (event) => {
    if (!onRemove || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.repeat) return;
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      event.stopPropagation();
      onRemove();
    }
  };

  return (
    <div
      tabIndex={-1}
      data-cds="MessageAttachmentsQuote"
      data-pasted-text=""
      onKeyDown={onKeyDown}
      onMouseDown={keepFocusOnRemoveMouseDown}
      className={TILE_SHELL_CLASS}
    >
      <CdsCard size="xs" className={TILE_CARD_CLASS} backgroundClassName="shadow-field-drop">
        <CdsCard.Link onClick={onOpen} title={cardLabel} aria-describedby={`${contentId} ${badgeId}`}>
          <span className="sr-only">{cardLabel}</span>
        </CdsCard.Link>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col justify-between gap-xs">
          <div className="flex min-h-0 min-w-0 gap-xs">
            <blockquote
              id={contentId}
              dir="auto"
              className="min-w-0 flex-1 break-words [overflow-wrap:anywhere] text-caption font-normal leading-tight text-secondary line-clamp-5"
            >
              {preview}
            </blockquote>
          </div>
          <CdsBadge id={badgeId} variant="neutral" truncate className="max-w-full self-start">
            <bdi>{badgeText}</bdi>
          </CdsBadge>
        </div>
      </CdsCard>
      {onRemove && (
        <CdsTooltip content={removeLabel} side="top">
          <button
            type="button"
            aria-label={removeLabel}
            data-cds-attachment-remove=""
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => {
              event.stopPropagation();
              onRemove();
            }}
            className={REMOVE_BUTTON_CLASS}
          >
            <CdsIcon name="X" size="xs" />
          </button>
        </CdsTooltip>
      )}
    </div>
  );
}

function PastedTextPreviewDialog({ entry, open, onOpenChange, onRemove }) {
  if (!entry) return null;
  const lines = countLines(entry.text);
  const subtitle = `${tn(lines || 1, "{count} line", "{count} lines")} · ${formatByteSize(utf8ByteLength(entry.text)) ?? ""}`;
  return (
    <CdsDialog.Root open={open} onOpenChange={onOpenChange}>
      <CdsDialog.Popup size="3xl">
        <CdsDialog.Header>
          <div className="flex items-baseline gap-sm">
            <span>{t("Pasted text")}</span>
            <span className="text-caption font-normal text-secondary">{subtitle}</span>
          </div>
        </CdsDialog.Header>
        <div className="max-h-96 overflow-auto rounded border border-alpha-3 p-md">
          <pre className="whitespace-pre-wrap break-words text-code text-primary" dir="auto">
            {entry.text}
          </pre>
        </div>
        <CdsDialog.Footer>
          {onRemove && (
            <CdsButton
              variant="secondary"
              onClick={() => {
                onRemove();
                onOpenChange(false);
              }}
            >
              {t("Remove")}
            </CdsButton>
          )}
          <CdsDialog.Close render={<CdsButton variant="primary">{t("Close")}</CdsButton>} />
        </CdsDialog.Footer>
      </CdsDialog.Popup>
    </CdsDialog.Root>
  );
}

/**
 * Chat / Cowork composer attachment strip items.
 * Returns a Fragment whose direct tile children sit inside ChatComposerParts.Attachments (MessageAttachments)
 * so the official single-row horizontal scroll strip (`flex items-end gap-xs *:shrink-0 overflow-x-auto`)
 * lays out every 120x120 tile directly without an extra wrapper box.
 */
export function SourceChatComposerAttachments({
  entries = [],
  contextPills = [],
  pastedTexts = null,
  onRemove,
  onOpenFile,
  onClickAnnotation,
  onEditHeldText,
  disabled = false,
  previewLayerBase = 0,
}) {
  const [viewer, setViewer] = useState(null);
  const [held, setHeld] = useState(null);
  const [pastedPreview, setPastedPreview] = useState(null);
  const [quote, setQuote] = useState(null);
  const intent = useAttachmentPreviewIntent();
  const firstElementPill = useRef(null);

  const shownImage = attachmentViewerState(viewer, entries);
  if (viewer && !shownImage) setViewer(null);
  const quoted = quote ? entries.find((entry) => entry.id === quote.id && entry.kind === "snippet") : null;
  if (quote && !quoted) setQuote(null);
  const previewedPasted = pastedPreview ? entries.find((entry) => entry.id === pastedPreview.id) : null;
  if (pastedPreview && !previewedPasted) setPastedPreview(null);

  if (!entries.length && !contextPills.length) return null;

  const remove = onRemove && !disabled ? (id) => onRemove(id) : undefined;
  const firstElement = entries.find((entry) => entry.kind === "elementContext");

  return (
    <>
      {contextPills.length > 0 && (
        <div className="flex shrink-0 items-center gap-1" {...attachmentStripHandlers(intent)}>
          {contextPills.map((pill) => (
            <SourceContextPill key={pill.kind} pill={pill} intent={intent} disabled={disabled} />
          ))}
        </div>
      )}
      {entries.map((entry) => {
        if (entry.kind === "image") {
          const pending = entry.status === "loading";
          const canView = !pending && attachmentOpenAction(entry) === "view";
          return (
            <React.Fragment key={entry.id}>
              <AttachmentImage
                src={entry.previewUrl || undefined}
                alt={entry.name}
                state={pending ? "pending" : undefined}
                onMouseDown={keepFocusOnRemoveMouseDown}
                onClick={
                  canView
                    ? (event) => {
                        const tile = event.currentTarget.closest?.('[data-cds="MessageAttachmentsImage"]');
                        setViewer({
                          id: entry.id,
                          src: entry.previewUrl,
                          alt: entry.name,
                          origin: tile?.querySelector?.("img") ?? event.currentTarget,
                        });
                      }
                    : undefined
                }
                onRemove={remove ? () => remove(entry.id) : undefined}
              />
              {pending && (
                <span role="status" className="sr-only">
                  {t("Processing image")}
                </span>
              )}
            </React.Fragment>
          );
        }

        if (entry.kind === "file") {
          const action = attachmentOpenAction(entry);
          if (isVideoEntry(entry)) {
            return (
              <ComposerVideoTile
                key={entry.id}
                file={entry.file}
                name={attachmentLabel(entry)}
                onOpen={action ? () => onOpenFile?.(entry, action) : undefined}
                onRemove={remove ? () => remove(entry.id) : undefined}
              />
            );
          }
          const badge = entry.isDirectory ? t("Folder") : extensionOf(entry.name).toUpperCase();
          return (
            <AttachmentFile
              key={entry.id}
              name={attachmentLabel(entry)}
              badge={badge}
              badgeTooltip={convertedTooltip(entry) ?? (entry.path || undefined)}
              description={fileDescription(entry)}
              onMouseDown={keepFocusOnRemoveMouseDown}
              onClick={action ? () => onOpenFile?.(entry, action) : undefined}
              onRemove={remove ? () => remove(entry.id) : undefined}
            />
          );
        }

        if (isPastedTextEntry(entry, pastedTexts)) {
          return (
            <PastedTextCard
              key={entry.id}
              entry={entry}
              onOpen={() => {
                if (entry.kind === "text" && onEditHeldText) {
                  setHeld((current) => ({
                    id: entry.id,
                    text: entry.text,
                    open: true,
                    opening: (current?.opening ?? 0) + 1,
                  }));
                } else {
                  setPastedPreview({ id: entry.id });
                }
              }}
              onRemove={remove ? () => remove(entry.id) : undefined}
            />
          );
        }

        if (entry.kind === "snippet" && entry.annotation) {
          const where = annotationWhereLabel(entry.annotation);
          return (
            <AttachmentQuote
              key={entry.id}
              name={t("Comment on {where}", { where })}
              text={annotationText(entry.annotation, where)}
              badge={t("Comment")}
              badgeTooltip={where}
              onMouseDown={keepFocusOnRemoveMouseDown}
              onClick={onClickAnnotation ? () => onClickAnnotation(entry.annotation) : undefined}
              onRemove={remove ? () => remove(entry.id) : undefined}
            />
          );
        }

        if (entry.kind === "snippet") {
          return (
            <AttachmentQuote
              key={entry.id}
              name={entry.label}
              text={entry.text ?? ""}
              badge={t("Excerpt")}
              badgeTooltip={entry.label}
              onMouseDown={keepFocusOnRemoveMouseDown}
              onClick={(event) =>
                setQuote((current) =>
                  current?.id === entry.id ? null : { id: entry.id, anchor: event?.currentTarget ?? null },
                )
              }
              onRemove={remove ? () => remove(entry.id) : undefined}
            />
          );
        }

        if (entry.kind === "elementContext") {
          return (
            <div key={entry.id} className="flex shrink-0 items-center" {...attachmentStripHandlers(intent)}>
              <SourceSelectedElementPill
                entry={entry}
                intent={intent}
                anchorRef={entry === firstElement ? firstElementPill : undefined}
                onRemove={remove}
                disabled={disabled}
              />
            </div>
          );
        }

        return null;
      })}

      {shownImage && (
        <SourceImageViewer
          key={shownImage.id}
          src={shownImage.src}
          alt={shownImage.alt}
          originRef={{ current: shownImage.origin }}
          onClose={() => setViewer(null)}
        />
      )}

      {held && (
        <HeldTextDialog
          key={`${held.id}:${held.opening}`}
          open={held.open}
          onOpenChange={(open) => {
            if (!open) setHeld((current) => (current ? { ...current, open: false } : current));
          }}
          text={held.text}
          onSave={(text) => onEditHeldText?.(held.id, text)}
          onClosed={() => setHeld(null)}
          onRemove={() => remove?.(held.id)}
          readOnly={!onEditHeldText}
        />
      )}

      <PastedTextPreviewDialog
        entry={previewedPasted}
        open={!!previewedPasted}
        onOpenChange={(open) => {
          if (!open) setPastedPreview(null);
        }}
        onRemove={previewedPasted && remove ? () => remove(previewedPasted.id) : undefined}
      />

      {quoted && quote.anchor && (
        <SourcePopover
          anchor={quote.anchor}
          side="top"
          align="start"
          sideOffset={8}
          padding="none"
          label={quoted.label}
          dataCds="AttachmentPreview"
          layerBase={previewLayerBase}
          className="sca-preview"
          onClose={() => setQuote(null)}
        >
          <div className="sca-preview-body" tabIndex={0} role="group" aria-label={quoted.label} data-epitaxy-pill-preview="">
            <span className="sca-preview-text">{quoted.text}</span>
          </div>
        </SourcePopover>
      )}
    </>
  );
}
