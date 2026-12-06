// Native 0.1 Low Disk Space monitor & toast (zero src/generated/ imports).
// Checks `desktop-free-disk-space` once on mount after boot and shows a warning toast when free space < 2 GiB.
import { useEffect, useRef } from 'react';
import { t } from '../electron/i18n/index.mjs';

export const LOW_DISK_THRESHOLD_BYTES = 2 * 1024 * 1024 * 1024; // 2 GiB

function formatSpace(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  return `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`;
}

export function DesktopLowDiskToastMount({ ready, toasts, onManageStorage, call }) {
  const checked = useRef(false);
  useEffect(() => {
    if (!ready || !toasts || checked.current) return;
    const invoke = typeof call === 'function' ? call : globalThis.window?.desktop?.call;
    if (typeof invoke !== 'function') return;
    checked.current = true;
    let live = true;
    Promise.resolve(invoke('desktop-free-disk-space', {}))
      .then((freeBytes) => {
        if (!live || !Number.isFinite(freeBytes) || freeBytes >= LOW_DISK_THRESHOLD_BYTES) return;
        const text = t('Low disk space ({space} free). Free up space to keep sessions running smoothly.', { space: formatSpace(freeBytes) });
        if (typeof toasts.addToast === 'function') {
          toasts.addToast(text, {
            variant: 'warning',
            uniqueKey: 'desktop-low-disk',
            ...(onManageStorage ? { action: { label: t('Manage storage'), onClick: onManageStorage } } : {}),
          });
        } else if (typeof toasts.addWarning === 'function') {
          toasts.addWarning(text, { uniqueKey: 'desktop-low-disk' });
        }
      })
      .catch(() => {});
    return () => { live = false; };
  }, [ready, toasts, onManageStorage, call]);
  return null;
}
