// U-2: the page (app://localhost) never names a file:// URL. A local image / video / audio / PDF it shows is the
// claude-media://v/<token> URL of that one file (electron/session-media.cjs, ported from the 4.16336.0 SessionMedia
// module: x9 / T_o / j_o), asked through the preload bridge window.desktop.mediaUrl. null for a path that is not
// absolute or not a media type, once main has refused it (missing, not a regular file), and when there is no desktop
// bridge (node tests, a plain browser). It never waits on main: main's answer, and a file that changed since, arrive
// through subscribeLocalMedia, which a component showing local media reads with useSyncExternalStore.
export const LOCAL_MEDIA_SCHEME = 'claude-media:';

let revision = 0;
const watchers = new Set();
globalThis.desktop?.onMediaUrlChange?.(() => { revision += 1; for (const watcher of [...watchers]) watcher(); });
export function subscribeLocalMedia(watcher) { watchers.add(watcher); return () => { watchers.delete(watcher); }; }
export const localMediaRevision = () => revision;

export function localMediaUrl(filePath, bridge = globalThis.desktop) {
  if (typeof filePath !== 'string' || !filePath.startsWith('/') || /[\0\n\r]/.test(filePath)) return null;
  const mint = bridge?.mediaUrl;
  if (typeof mint !== 'function') return null;
  try {
    const url = mint(filePath);
    return typeof url === 'string' && url.startsWith(`${LOCAL_MEDIA_SCHEME}//`) ? url : null;
  } catch { return null; }
}

/** Resolves once main has answered for the path: localMediaUrl is then null for a file that is not there. */
export async function localMediaSettled(filePath, bridge = globalThis.desktop) {
  try { await bridge?.resolveMediaUrl?.(filePath); } catch {}
}

export const isLocalMediaUrl = (value) => typeof value === 'string' && value.startsWith(`${LOCAL_MEDIA_SCHEME}//`);

/** Decodes a base64 data URL into a Blob, or null when malformed. */
export function dataUrlToBlob(dataUrl, BlobClass = globalThis.Blob) {
  if (typeof dataUrl !== 'string' || typeof BlobClass !== 'function') return null;
  const match = /^data:([^,;]*?);base64,(.*)$/is.exec(dataUrl);
  if (!match || match[2] === undefined) return null;
  let binary;
  try { binary = atob(match[2]); } catch { return null; }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new BlobClass([bytes], { type: match[1] || 'application/octet-stream' });
}

async function blobUrlToPngBlob(url, { ImageClass = globalThis.Image, doc = globalThis.document } = {}) {
  if (typeof ImageClass !== 'function' || !doc?.createElement) return null;
  const image = new ImageClass();
  await new Promise((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Image decode failed'));
    image.src = url;
  });
  const canvas = doc.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0);
  return await new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? null), 'image/png'));
}

/**
 * Response-like reader for local image URLs that cannot be fetched directly under U-2 (`claude-media://` has no
 * supportFetchAPI, and `blob:` is blocked by `connect-src 'self'`). Used by the extracted image context menus
 * (c26fb8b6b / c5259f582 Copy image & Save image). Returns null for any other URL so callers keep their own policy.
 */
export async function fetchLocalMedia(input, { call = globalThis.desktop?.call, BlobClass = globalThis.Blob, ImageClass = globalThis.Image, doc = globalThis.document } = {}) {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : '';
  const notFound = () => ({ ok: false, status: 404, blob: async () => new BlobClass([]) });
  if (isLocalMediaUrl(url)) {
    if (typeof call !== 'function') return notFound();
    const result = await call('media:data-url', { url });
    const blob = dataUrlToBlob(result?.dataUrl, BlobClass);
    return blob ? { ok: true, status: 200, blob: async () => blob } : notFound();
  }
  if (url.startsWith('blob:')) {
    try {
      const blob = await blobUrlToPngBlob(url, { ImageClass, doc });
      return blob ? { ok: true, status: 200, blob: async () => blob } : notFound();
    } catch { return notFound(); }
  }
  return null;
}

/**
 * c5259f582 K / Ae (Copy image of a claude-media image): the minted image's bytes come from main as a data URL
 * (main.cjs media:data-url = readSessionImageAsDataUrl) and are decoded in a same-origin Image, because a canvas that
 * draws the cross-origin claude-media image is tainted. Any other image element is answered as it is.
 */
export async function copyableImage(element, { call = globalThis.desktop?.call, ImageClass = globalThis.Image } = {}) {
  const src = element?.currentSrc || element?.src || '';
  if (!isLocalMediaUrl(src)) return element;
  if (typeof call !== 'function' || typeof ImageClass !== 'function') throw new Error('Image bytes unavailable');
  const result = await call('media:data-url', { url: src });
  if (typeof result?.dataUrl !== 'string' || !result.dataUrl.startsWith('data:image/')) throw new Error('Image bytes unavailable');
  const image = new ImageClass();
  await new Promise((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error('Image decode failed')); image.src = result.dataUrl; });
  return image;
}
