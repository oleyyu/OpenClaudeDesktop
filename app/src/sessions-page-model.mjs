import {sessionUpdatedAt,timestampMs,sessionArchived} from './sidebar-model.js';
import {currentSidebarSession} from './sidebar-session-current-model.mjs';
import {parentTabChildIds,listedSessionFields,hostSideSessionFeatures} from './nested-less-side-chats.mjs';
import {t} from '../electron/i18n/index.mjs';
import {ANTIGRAVITY_CLOUD_DEFAULT_ID,ANTIGRAVITY_CLOUD_DEFAULT_LABEL} from '../electron/antigravity-cloud-model.mjs';

const LEGACY_DEFAULT_CLOUD_ENV_NAMES = new Set([
  ANTIGRAVITY_CLOUD_DEFAULT_LABEL.toLowerCase(),
  'antigravity 云端',
]);
const LEGACY_CLOUD_FALLBACK_NAMES = new Set(['cloud', '云端']);

/** Whether `name` is the canonical or localized default Antigravity Cloud environment label. */
export function isDefaultCloudEnvName(name) {
  const clean = typeof name === 'string' ? name.trim() : '';
  if (!clean) return false;
  const lower = clean.toLowerCase();
  return LEGACY_DEFAULT_CLOUD_ENV_NAMES.has(lower) || lower === String(t(ANTIGRAVITY_CLOUD_DEFAULT_LABEL)).toLowerCase();
}

/** Whether `name` is the bare fallback `"Cloud"` label in any supported locale. */
export function isBareCloudFallbackName(name) {
  const clean = typeof name === 'string' ? name.trim() : '';
  if (!clean) return false;
  const lower = clean.toLowerCase();
  return LEGACY_CLOUD_FALLBACK_NAMES.has(lower) || lower === String(t('Cloud')).toLowerCase();
}

/** Localize a Cloud environment name for the active locale without letting persisted zh-CN stick in en-US. */
export function localizeCloudEnvironmentLabel(name) {
  const clean = typeof name === 'string' ? name.trim() : '';
  if (!clean || isDefaultCloudEnvName(clean)) return t(ANTIGRAVITY_CLOUD_DEFAULT_LABEL);
  return clean;
}

/**
 * Derive official v4 `repoInfo` (`{ owner, name, branch? }`) for an Antigravity Cloud session from its
 * attached repositories, remote project, or saved environment name.
 */
export function parseCloudRepoInfo(session, { fallbackToCloud = true } = {}) {
  if (!session || typeof session !== 'object') return undefined;
  if (session.repoInfo && typeof session.repoInfo === 'object') {
    if (!session.repoInfo.owner && !session.repoInfo.branch) {
      if (isDefaultCloudEnvName(session.repoInfo.name)) {
        return fallbackToCloud ? { ...session.repoInfo, name: t(ANTIGRAVITY_CLOUD_DEFAULT_LABEL) } : undefined;
      }
      if (isBareCloudFallbackName(session.repoInfo.name)) {
        return fallbackToCloud ? { ...session.repoInfo, name: t('Cloud') } : undefined;
      }
    }
    return session.repoInfo;
  }
  const rawId = String(session.id || session.sessionId || '');
  const isCloud = !!(
    session.isCloud ||
    session.sessionType === 'remote' ||
    rawId.startsWith('cloud:') ||
    rawId.startsWith('agy-cloud-') ||
    (typeof session.cloudId === 'string' && session.cloudId.trim()) ||
    session.environmentId === ANTIGRAVITY_CLOUD_DEFAULT_ID
  );
  if (!isCloud) return undefined;
  const primary = Array.isArray(session.repos) ? session.repos[0] : null;
  if (typeof primary?.key === 'string' && primary.key.trim()) {
    const trimmed = primary.key.trim();
    const parts = trimmed.split('/').filter(Boolean);
    const branch = typeof primary.branch === 'string' && primary.branch.trim() ? primary.branch.trim() : '';
    if (parts.length >= 2) {
      return { owner: parts[0], name: parts.slice(1).join('/'), ...(branch ? { branch } : {}) };
    }
    return { owner: '', name: trimmed, ...(branch ? { branch } : {}) };
  }
  const project = typeof session.project === 'string' ? session.project.trim() : '';
  if (project) return { owner: '', name: project };
  const envName = typeof session.environmentName === 'string' ? session.environmentName.trim() : '';
  const isDefaultEnv = session.environmentId === ANTIGRAVITY_CLOUD_DEFAULT_ID
    ? (!envName || isDefaultCloudEnvName(envName))
    : isDefaultCloudEnvName(envName);
  if (envName) {
    if (isDefaultEnv) {
      return fallbackToCloud ? { owner: '', name: t(ANTIGRAVITY_CLOUD_DEFAULT_LABEL) } : undefined;
    }
    return { owner: '', name: envName };
  }
  return fallbackToCloud ? { owner: '', name: t('Cloud') } : undefined;
}

// inParentTabs: shared-11 _g's su set (nested-less-side-chats.mjs), carried on the row as shownInParentTabs for pb.
// title: the name the sidebar shows (sidebar-model sessionName: name, else preview) so Hf's row text and title search
// match it; an unnamed thread (CLI resume, title not generated yet) falls back to its preview instead of "Untitled".
export function sessionPageRecord(session,{state={},metadata={},repoIdentities={},inParentTabs}={}) {
  const isCloud=!!(session?.isCloud||String(session?.id||'').startsWith('cloud:'));
  const meta=metadata[session.id]??{},view=currentSidebarSession(session,state,meta,{showPrStatus:false});
  const identity=repoIdentities[session.cwd];
  const repoInfo=(isCloud?parseCloudRepoInfo(session,{fallbackToCloud:true}):session.repoInfo)??(identity?.isRepo?{owner:identity.owner,name:identity.name}:undefined);
  const cloudId=isCloud?(session.cloudId||String(session.id).slice(6)):undefined;
  const pendingPermissions=isCloud?(view.mark==='awaiting'?Math.max(1,Number(session.pendingPermissions)||1):0):session.pendingPermissions;
  // generated/code-current-v4/sidebar-status-glyph.mjs expects `remote` to be an SSH/WSL object `{ kind, host }` or undefined, never boolean `true`.
  const sanitizeRemote='remote' in session&&typeof session.remote!=='object';
  return {ref:{kind:'code',id:session.id},title:session.name?.trim()||session.title?.trim()||session.preview?.trim()||null,
    updatedAtMs:sessionUpdatedAt(session),createdAtMs:timestampMs(session.createdAt??session.createdAtMs),
    liveStatus:view.mark==='awaiting'?'awaiting':view.mark==='running'?'running':'idle',
    hasError:view.mark==='error',hasCompleted:view.unread,isUnread:view.unread,isStarred:!!(meta.pinned||session.isStarred),
    source:{kind:'code',data:{...session,...listedSessionFields(session,metadata,inParentTabs),
      ...(isCloud?{isCloud:true,cloudId,pendingPermissions}:{}),
      ...(sanitizeRemote?{remote:undefined}:{}),
      isArchived:sessionArchived(session),errorCategory:view.errorCategory,
      repoInfo}},
    hostSession:session};
}
// engine: boot.core; its btwChildSessions capability turns on nested_less_side_chats (shared-11 Nu).
// Every local session once, as the Hf row the merged list hands the 3.6556.2 Sessions page (shared-11 GC `sessions`):
// active and archived together. Hf itself lists them (ba = shared-11 pw before the surface filter, ia for Archived,
// jC search, AC sort), so nothing is filtered here.
// sideChatRowsShown: Show › Side chats (shared-11 lf), the same Ff snapshot the sidebar reads.
export function sessionPageRecords(sessions,{engine,sideChatRowsShown=false,...context}={}) {
  const seen=new Set();
  const unique=sessions.filter(session=>session?.id&&!seen.has(session.id)&&seen.add(session.id));
  const inParentTabs=parentTabChildIds(unique,context.metadata,engine,hostSideSessionFeatures(engine,sideChatRowsShown));
  return unique.map(session=>sessionPageRecord(session,{...context,inParentTabs}));
}
export const sessionPageHref=id=>`#code-session/${encodeURIComponent(id)}`;
export function sessionIdFromPageHref(href) {
  if(typeof href!=='string'||!href.startsWith('#code-session/'))return null;
  try{return decodeURIComponent(href.slice('#code-session/'.length));}catch{return null;}
}
