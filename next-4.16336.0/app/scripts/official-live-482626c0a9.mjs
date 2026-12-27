// Static source contract for the Chat & Cowork live target (chat-cowork-live-482626-20261219): the claude.ai web frontend that
// official Claude Desktop 19.39161.1 loads at runtime (getMainWindowUrl → https://claude.ai; the asar's bundled ion-dist is a
// trimmed desktop fallback, not what the official app shows). Build 482626c0a9 (data-build-timestamp 1797471477, 2026-12-17) is
// the latest main-app build in the official app's HTTP cache; its closure was completed from the public CDN and frozen as
// reference/snapshots/claude-web-live-20261219 (manifest.json mainBuild).
//
// The live build ships every chunk in the `$lk$` loader format; analysis/claude-web-live-20261219/tools/normalize-lk.mjs turns
// each chunk into a plain ES module (imports `$<index>`, positional exports `$<index>` plus the chunk's NAMES aliases) under
// esm/v1, with identical file names. `ionSource` points there, so declarations, features and port evidence are read from the
// normalized text (the declaration bodies are the official minified text, byte for byte). `rawSource` keeps the served files.
// Official code is never executed. The desktop main process stays on its own asar version.
import path from 'node:path';
const appRoot = path.resolve(import.meta.dirname, '..');
export const referenceRoot = path.resolve(appRoot, '../reference');
export const referenceVersion = 'web-live-482626c0a9';
export const referenceSnapshot = 'snapshots/claude-web-live-20261219';
export const snapshotRoot = path.join(referenceRoot, referenceSnapshot);
export const ionSource = path.join(snapshotRoot, 'esm/v1');
export const rawSource = path.join(snapshotRoot, 'v2/assets/v1');
export const i18nSource = path.join(snapshotRoot, 'claude-ai-i18n');
export const shellHtml = path.join(snapshotRoot, 'claude-ai-html/index-482626c0a9.html');
export const closureFile = path.resolve(appRoot, '../analysis/claude-web-live-20261219/shell-482626c0a9-closure.json');
export const buildId = '482626c0a9';
export const gitHash = '482626c0a98928c491401e0904da1da5e85a223a';
export const buildTimestamp = 1797471477;
export const desktopVersion = '19.39161.1';
export const entry = 'index-DNsLHtLT.js';
export const preloadHelper = 'preload-helper-BUlw4_tW.js';
export const rolldownRuntime = 'rolldown-runtime-DjTlJ-MA.js';
