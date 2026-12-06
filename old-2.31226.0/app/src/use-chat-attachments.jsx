// Chat lane (0.3 → 0.1 port, as 0.2 ported it, 0.3 main.jsx w13-chatfn-attachments / w13-close-chat-composer): Chat attachments.
//  · A staged PDF / Word / RTF / HTML / ODT file is read as text by the main process ("convert-document",
//    electron/document-convert.cjs) and sent as that text (composer-attachments-model attachmentInputs); a refusal leaves
//    it a file reference. Until the answer the send waits (source-composer.jsx attachmentsReady).
//  · Add › Take a screenshot ("capture-screenshot"): the main display, staged like an attached image.
//  · From 80 of the 100 images a conversation may hold, a band above the composer says so, dismissible per conversation
//    and state (0.3 kept the dismissals in localStorage under the official key; so does this).
// The logic is 0.3's (chat-attachment-model.mjs); the controls are 0.1's own: an Add menu row and the composer's
// sc-warning-row band (data-tone="info") with its sc-warning-action button. main.jsx calls it once per App.
import React, { useEffect, useRef, useState } from 'react';
import { conversationImageCount, conversionPatch, IMAGE_LIMIT_DISMISSED_KEY, imageLimitDismissal, imageLimitNotice, pendingConversions, SCREENSHOT_ICON, SCREENSHOT_TESTID } from './chat-attachment-model.mjs';
import { SourceMenu } from './source-menu';
import { t } from '../electron/i18n/index.mjs';

const readDismissed = () => { try { return window.localStorage.getItem(IMAGE_LIMIT_DISMISSED_KEY) ?? ''; } catch { return ''; } };

function ChatImageLimitNotice({ notice, conversationId }) {
  const [stored, setStored] = useState(() => (typeof window === 'undefined' ? '' : readDismissed()));
  if (!notice) return null;
  const { hidden, next } = imageLimitDismissal({ stored, conversationId, reached: notice.key === 'max' });
  if (hidden) return null;
  const dismiss = () => {
    try { window.localStorage.setItem(IMAGE_LIMIT_DISMISSED_KEY, next); } catch { /* storage off: dismissed for this view only */ }
    setStored(next);
  };
  return <div className="sc-warning-row" role="status" data-tone="info" data-image-limit={notice.key}>
    <span className="sc-warning-text">{notice.text}</span>
    {next !== null && <button type="button" className="sc-warning-action" onClick={dismiss}>{t('Dismiss')}</button>}
  </div>;
}

/**
 * ctx: mode, current, items, attachments, setAttachments, call, stageFiles, markReady, filePreviewUrl, imagesAllowed,
 * imageNotice, notifyError(message), notify(message).
 */
export function useChatAttachments(ctx) {
  const { mode, current, items, attachments, setAttachments, call } = ctx;
  const chat = mode === 'chat';
  const live = useRef(ctx);
  live.current = ctx;
  const inFlight = useRef(new Set());
  useEffect(() => {
    for (const entry of pendingConversions(attachments, { surface: mode, inFlight: inFlight.current })) {
      inFlight.current.add(entry.id);
      call('convert-document', { path: entry.path }).catch(() => ({ ok: false, reason: 'unreadable' }))
        .then((result) => setAttachments((entries) => entries.map((item) => (item.id === entry.id ? { ...item, ...conversionPatch(result) } : item))))
        .finally(() => inFlight.current.delete(entry.id));
    }
  }, [attachments, mode]);

  function captureScreenshot() {
    const { stageFiles, markReady, filePreviewUrl, imagesAllowed, imageNotice } = live.current;
    return call('capture-screenshot')
      .then((file) => setAttachments((entries) => {
        const staged = stageFiles(entries, [file], { imagesAllowed, imageNotice });
        if (staged.notices.length) live.current.notify(staged.notices.join('\n'));
        let next = staged.entries;
        for (const entry of staged.added) if (entry.kind === 'image') next = markReady(next, entry.id, { previewUrl: filePreviewUrl(entry.path) });
        return next;
      }))
      .catch((error) => { console.warn('Could not capture screen', error); live.current.notifyError(t('Could not capture screen.')); });
  }

  const notice = chat ? imageLimitNotice(conversationImageCount({ items, entries: attachments })) : null;
  return {
    /** Add › Take a screenshot (Chat only), right after Add files or photos. */
    screenshotRow: chat ? <SourceMenu.Item icon={SCREENSHOT_ICON} data-testid={SCREENSHOT_TESTID} onClick={captureScreenshot}>{t('Take a screenshot')}</SourceMenu.Item> : null,
    /** The composer's beforeComposer band (Chat only). */
    imageNotice: chat && notice ? <ChatImageLimitNotice key={current || 'new'} notice={notice} conversationId={current || null} /> : null,
    captureScreenshot,
  };
}
