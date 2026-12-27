// Host side of the 4.16336.0 projects graph (src/generated/chat-projects-v4, scripts/extract-chat-projects-v4.mjs).
// Every export stands in for one official binding named in the generator's HOST_ADAPTERS table (file#local, pinned by
// features and declaration sha256) and in the manifest's imports.
//
// The boundaries are the same official services the 3.6556.2 projects graph adapts (src/source-project-v3-adapters.jsx:
// the local project through LocalProjectContext, the local memory, the host tools, the closed claude.ai services), now in
// their 4.16336.0 chunks / locals, plus the services other 4.16336.0 graphs adapt for the same bindings (intl, router
// link, account, errors, analytics, hub, lazy surfaces, navigation marks, GrowthBook). They are re-exported unchanged.
// Declared here: the four 3.6556.2 host adapters that render, ported onto the cds-core 4.16336.0 facade (the 3.6556.2 ones
// render the 3.6556.2 view-tabs components): the same logic and the same official items, over the components of the
// graph that renders them. Nothing official is executed here; nothing is hand-rendered in place of an official component.
import { useContext, useMemo, useState } from 'react';
import { useErrors as useHostErrors } from './source-routines-shared-adapters.jsx';
import { announcePolite } from './source-live-announcer.jsx';
import { CdsConfirmationDialog, CdsDropdown, CdsIcon, CdsRelativeTime, SessionsDateLayout, SessionsRowLayout } from './cds-core.mjs';
import { LocalProjectContext } from './source-project-v3-adapters.jsx';
import { useAfterMenuClose } from './source-row-menu-6.jsx';
import { getLocale, t } from '../electron/i18n/index.mjs';

export {
  ProjectHeaderGatedSlot, useLocalSpaceSelector, useRenameConversation, useProjectToolOptions, useRecommendedToolConfigs,
  useProjectMutation, useIntegrationsAvailable, useSettingsLinkClick, useProjectDynamicConfigValue, zodArraySchema,
  zodStringSchema, useProjectQueriesInvalidate, ProjectMemoryDialog, useMemoryAvailable, useProjectMemoryModal,
  useProjectMemoryQuery, useMemoryResynthesizeEnabled, useMemoryResynthesize, ProjectCoworkRowLink, SpaceMenu,
  DeferredProjectMenu, useProjectPermissions, useProjectStarToggle, useProjectShareEligible, projectShareModal,
  ProjectShareDialog, useProjectSubtitle, useProjectOptimisticUpdate, ExampleProjectTooltip, NamedPictogram,
  loadExtensionMimes,
} from "./source-project-v3-adapters.jsx";
export { useIntl, FormattedMessage, RouterLink, useCurrentAccount, useAnalytics, useHubAvailable } from "./source-routines-shared-adapters.jsx";
// shared-62 rP (useErrors): the routines-shared host errors plus `announce` (library-13b, claude-6.28899.6-1to1-20261130):
// 6.28899.6 c9b54eb90-DgmLVeZ2.js#E announces "Saved instructions" through `_` = shared-206-DmJmFrn0.js#_x (exported Dh,
// key "project-instructions", inFrontWindow), the polite live region, not a toast. The 4.16336.0 closure has no binding for
// _x, so the host announcer (src/source-live-announcer.jsx) rides on this adapter.
export function useErrors() {
  const errors = useHostErrors();
  return useMemo(() => ({ ...errors, announce: message => announcePolite(message) }), [errors]);
}
export { useLazySurfacePending } from "./source-code-routines-adapters.jsx";
export { useHomePinsEnabled } from "./source-cowork-home-v3-adapters.jsx";
export { markNavigation } from "./source-sessions-page-hf-adapters.jsx";
export { markConversationNavigationIntent } from "./source-sessions-page-v4-adapters.jsx";
export { useGrowthBookFeatureOn } from "./settings-nav-adapter.mjs";
// shared-0 PO: the cowork spaces bridge the sliced Edit details form (shared-19 NI / FI) saves through (r2-02).
export { CoworkSpaces } from "./source-project-spaces-bridge.mjs";

// shared-123 PD (3.6556.2 shared-78 WF): a connector's favicon through a remote favicon service; no such request here
// (E59), so the official fallback renders: the caller's fallbackSvg (Ie passes the letter avatar), else PD's own Globe
// (`name: "Globe", customSize: l + 2`, l the size, 12 by default).
export function ConnectorFavicon({ fallbackSvg, size = 12 }) {
  // web-live-482626c0a9 shared-946-DzGm8up2.js#dK: secondary icon tone uses text-secondary
  return fallbackSvg || <CdsIcon name="Globe" customSize={size + 2} className="text-secondary" />;
}

// shared-19 YL (3.6556.2 TI): the project menu body ({ items, modals, hasDebugMenu }) the official dropdown renders, in
// eR's order (library-fix Q7): Edit details (rename-project-trigger), the separator, Archive (archive-project-trigger)
// and Delete (delete-project-trigger, danger, Trash); an archived project (eR's `b = t.archived_at !== null`) shows no
// Edit details and opens with Unarchive (no separator before it: eR adds one only after a star / activity / debug item,
// none of which this page passes) followed by Delete. Host boundary: the dialogs act on the host's local-projects
// archive / unarchive / delete (LocalProjectContext archive / unarchive / remove, source-projects.jsx); Report is a
// claude.ai flow (not offered); Open folder (LocalProjectContext reveal) follows the official items.
// library-41 / library-15b (6.28899.6 port, cited): shared-18-D9aEQHpt.js#FG runs Archive as `M(() => b(!0))` and Delete
// as `w(ay(e.nativeEvent)); M(() => S(!0))` with M = Av() (shared-140#xf: after the menu has closed; useAfterMenuClose,
// not 4.16336.0's setTimeout 100). ay = shared-41#rv = shared-1 yO || bO; bO needs gate __gb__1951358650 (absent here,
// off), so a keyboard press is `detail === 0 && !pointerType`. #lG: title "Archive project", description "Are you sure you
// want to archive {projectName}?", confirmLabel "Archive", confirmVariant "danger", closeOnConfirm (initial focus the
// default, Confirm). #hG / #gG: title "Delete project", confirmLabel "Delete", danger, closeOnConfirm, `initialFocus: o ?
// "cancel" : "confirm"` with o = cancelFirst. Both close first, then leave the project page and run the change in the
// background (the host's archive / remove do that; toasts in source-projects.jsx). gG's description is the server string
// jm.deleteProjectBody the bundle does not hold, so Delete keeps the host's own sentence; the delete-project-moved-line
// span depends on gate __gb__3890539027 (local-space migration, absent here): its gate-off branch, the plain description.
export function useProjectMenuItems({ project, showEditItems }) {
  const host = useContext(LocalProjectContext);
  const [confirming, setConfirming] = useState(null);
  const [cancelFirst, setCancelFirst] = useState(false);
  const afterClose = useAfterMenuClose();
  const lifecycle = !!(host?.archive && host?.remove);
  const archived = project ? project.archived_at != null : !!host?.archived;
  const onArchive = () => afterClose(() => setConfirming('archive'));
  const onDelete = event => {
    const press = event?.nativeEvent ?? event;
    setCancelFirst(!!press && press.detail === 0 && !('pointerType' in press && press.pointerType));
    afterClose(() => setConfirming('delete'));
  };
  const items = <>
    {/* library-15: 6.28899.6 shared-18-D9aEQHpt.js#VG (4.16336.0 shared-19 eR): no item icons. An archived project gets no
        separator before Unarchive: VG adds one only when `(!!l || n || a !== null)`, and the page header (c71dee58b-BckYXt8x.js#Bu)
        passes star `x = Gt(!b)` (false once archived), no onActivity, and FG's debugMenu `N = m || null` is null.
        Open folder is OpenClaude's own local-project item: it keeps its place, without its icon. */}
    {showEditItems && !archived && <CdsDropdown.Item data-testid="rename-project-trigger" onClick={() => host.edit('details')}>{t('Edit details')}</CdsDropdown.Item>}
    {lifecycle && <>
      {/* web-live-482626c0a9 shared-27-DL5ZeG7Y.js#Cg: Unarchive carries data-testid="unarchive-project-trigger" */}
      {archived
        ? <CdsDropdown.Item data-testid="unarchive-project-trigger" onClick={() => host.unarchive()}>{t('Unarchive')}</CdsDropdown.Item>
        : <><CdsDropdown.Separator /><CdsDropdown.Item data-testid="archive-project-trigger" onClick={onArchive}>{t('Archive')}</CdsDropdown.Item></>}
      <CdsDropdown.Item variant="danger" data-testid="delete-project-trigger" onClick={onDelete}>{t('Delete')}</CdsDropdown.Item>
      <CdsDropdown.Separator />
    </>}
    <CdsDropdown.Item onClick={host.reveal}>{t('Open folder')}</CdsDropdown.Item>
  </>;
  const name = host?.name ?? '';
  const close = open => { if (!open) setConfirming(null); };
  const modals = lifecycle ? <>
    {/* web-live-482626c0a9 shared-27-DL5ZeG7Y.js#wd: Archive dialog uses default primary confirmVariant (only Delete uses danger) */}
    <CdsConfirmationDialog open={confirming === 'archive'} onOpenChange={close} closeOnConfirm onConfirm={() => host.archive()}
      title={t('Archive project')} description={t('Are you sure you want to archive {projectName}?', { projectName: name })}
      confirmLabel={t('Archive')} />
    <CdsConfirmationDialog open={confirming === 'delete'} onOpenChange={close} closeOnConfirm onConfirm={() => host.remove()}
      title={t('Delete project')} confirmLabel={t('Delete')} confirmVariant="danger" initialFocus={cancelFirst ? 'cancel' : 'confirm'}
      description={t('“{spaceName}” will be removed from OpenClaude. Its folder and files on this computer won’t be deleted.', { spaceName: name })} />
  </> : null;
  return { items, modals, hasDebugMenu: false };
}

// shared-140 Il (3.6556.2 shared-16 Lf): the conversation's menu a project page row opens (c71dee58b Nl passes
// { conversation, initialName, open, onOpenChange, trigger } or a contextMenuTrigger). Its items for such a row (Fl):
// Pin / Unpin (star-chat-trigger, Pin / PinSlash, p), Rename (rename-chat-trigger, Edit, r: the sliced shared-140 ts
// opens 100 ms later, as the official startRename), a separator and Delete (delete-chat-trigger, danger, Trash, d), with
// the letter keys on the popup. They act on the local session (LocalProjectContext sessionAction / renameChat /
// deleteChat). Not offered: the read-state, bulk-select, project, artifact and archive items (claude.ai services or props
// this caller does not pass) and the right-click variant (a contextMenuTrigger renders as is).
export function ProjectConversationMenu({ conversation, initialName, open, onOpenChange, trigger, contextMenuTrigger }) {
  const host = useContext(LocalProjectContext);
  if (contextMenuTrigger) return contextMenuTrigger;
  const starred = conversation.is_starred === true;
  const close = () => onOpenChange?.(false);
  const actions = {
    p: () => host?.sessionAction?.(starred ? 'unpin' : 'pin', conversation.uuid),
    r: () => setTimeout(() => host?.renameChat?.({ uuid: conversation.uuid, name: initialName ?? conversation.name ?? '' }), 100),
    d: () => host?.deleteChat?.(conversation.uuid),
  };
  const run = key => { close(); actions[key](); };
  // A plain letter (no modifier) the map holds runs its action and is consumed.
  const onKeyDownCapture = event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.key?.length !== 1) return;
    const key = event.key.toLowerCase();
    if (!Object.hasOwn(actions, key)) return;
    event.preventDefault(); event.stopPropagation();
    run(key);
  };
  return <CdsDropdown.Root open={open} onOpenChange={onOpenChange}>
    <CdsDropdown.Trigger render={trigger} />
    <CdsDropdown.Popup align="end" onKeyDownCapture={onKeyDownCapture}>
      <CdsDropdown.Item data-testid="star-chat-trigger" onClick={() => run('p')} icon={starred ? 'PinSlash' : 'Pin'} shortcut="p">{t(starred ? 'Unpin' : 'Pin')}</CdsDropdown.Item>
      <CdsDropdown.Item data-testid="rename-chat-trigger" onClick={() => run('r')} icon="Edit" shortcut="r">{t('Rename')}</CdsDropdown.Item>
      <CdsDropdown.Separator />
      <CdsDropdown.Item variant="danger" data-testid="delete-chat-trigger" onClick={() => run('d')} icon="Trash" shortcut="d">{t('Delete')}</CdsDropdown.Item>
    </CdsDropdown.Popup>
  </CdsDropdown.Root>;
}

// c71dee58b Ul (3.6556.2 Ml): a cowork session filed in a local project, as the official row layout (c75e89812 a) with
// Ul's title (`t.title ?? "Local task"`) and date rail (c75e89812 o over CdsRelativeTime of `lastActivityAt ?? createdAt`);
// no live status dot, review popover, files strip, inline approval or session menu (those read the claude.ai session
// stores).
export function ProjectCoworkSessionRow({ session }) {
  const at = session.lastActivityAt ?? session.createdAt;
  return <SessionsRowLayout title={session.title ?? t('Local task')}
    rail={at ? <SessionsDateLayout><CdsRelativeTime date={new Date(at).toISOString()} locale={getLocale()} /></SessionsDateLayout> : null} />;
}
