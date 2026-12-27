import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { StartCard, StartSlot, environmentLastUsed, startEnvironmentRows, useStableEnvironmentOrder } from './generated/code-start-v4/start.mjs';
import { showStartSlot, startFace } from './generated/code-start-v4/face.mjs';
import { StartHostContext } from './source-code-start-v4-adapters.jsx';
import { startTaskDetail, startTaskPrompt, startTaskTitle, useStartIntl, useStartPref } from './source-code-start-adapters.jsx';
import { SourcePet } from './source-pet.jsx';
import { HomeGreeting as HomeGreetingV4 } from './generated/home-chat-cowork/shared-23.mjs';
import { dismissalsPrefKey } from './generated/code-start/model.mjs';
import { CdsButton, CdsIcon, CdsTooltip, cdsClassNames } from './cds-core.mjs';
import { t } from '../electron/i18n/index.mjs';
// composer-env label context (relink C3 L1): cc43287c9 dxe `Qt=rT()` (rT = cd8a7d7c0 export i = y, the official home label
// context over window.desktopHomePath), linked once through the composer-env adapters.
import { useHomeLabelContext } from './source-composer-env-adapters.jsx';
import { hostGrowthBookFlag } from './host-growthbook.mjs';
import { environmentActivity, startEnvironmentItems, startEnvironmentRecords, startSetupRows, startWaitingSessions } from './code-start-host-model.mjs';
import { useTaskBacklog } from './source-task-backlog.jsx';
import { TAKE_GUARD_MS } from './task-backlog-model.mjs';
import { applyQuietStartAnchor } from './home-switch-animation.mjs';
import './source-code-start.css';

// Quiet Start (Claude Desktop 2026-12-14 web frontend: cf6ca6d60 Cr + c93e87569 Sj + shared-902 aw / NJ / Chc / fMz).
const QUIET_ICONS = {
  'waiting-session': 'ChatDots',
  'resume-session': 'ChatDots',
  'choose-folder': 'Folder',
  'worktree-apart': 'GitFork',
  'continue-branch': 'GitBranch',
  'suggested-task': 'ArrowBendUpRight',
  'cloud-continue': 'History',
  'cloud-new-project': 'Add',
  'cloud-projects': 'Folder',
};

function quietDisplayFirstName(name) {
  const clean = typeof name === 'string' ? name.trim() : '';
  if (!clean || clean.includes('@')) return '';
  return clean.split(/\s+/)[0] || '';
}

function quietWaitingReason(ask, intl) {
  switch (ask) {
    case 'permission': return intl.formatMessage({ defaultMessage: 'Needs permission', id: '4gvSvI' });
    case 'plan': return intl.formatMessage({ defaultMessage: 'Plan ready', id: '7u1ZML' });
    case 'error': return intl.formatMessage({ defaultMessage: 'Hit an error', id: 'y6rkoO' });
    case 'message': return intl.formatMessage({ defaultMessage: 'Unsent message', id: 'ss9WWS' });
    case 'tasks': return intl.formatMessage({ defaultMessage: 'Tasks stopped', id: 'dfSc0v' });
    default: return intl.formatMessage({ defaultMessage: 'Asked a question', id: 'BVbtym' });
  }
}

/**
 * Quiet Start greeting (Claude Desktop 2026-12-14: c93e87569 Sj + cf6ca6d60 Cr + shared-971 BA layout="compact").
 */
export function SourceCodeQuietGreeting({ name = '', incognito = false }) {
  const intl = useStartIntl();
  const hostRef = useRef(null);
  useLayoutEffect(() => applyQuietStartAnchor(hostRef.current), []);
  const firstName = quietDisplayFirstName(name);
  const text = incognito
    ? t('You’re incognito')
    : firstName
      ? intl.formatMessage({ defaultMessage: 'What\u2019s up next, {name}?', id: 'flLEnD' }, { name: firstName })
      : intl.formatMessage({ defaultMessage: 'What\u2019s up next?', id: 'W8pMCd' });
  return (
    <div ref={hostRef} data-quiet-greeting="" className="oc-quiet-greeting-host">
      <div className="oc-quiet-greeting-inner">
        <div className="contents">
          <HomeGreetingV4 text={text} isAgentRoute={false} layout="compact" spark={incognito} />
        </div>
      </div>
    </div>
  );
}

/**
 * Quiet Start rows below the composer bar (Claude Desktop 2026-12-14: shared-902 aw + xI page mode + ON + fMz).
 * Renders borderless h-9 rows for waiting sessions ("Waiting {title}" with warning accent), local setup actions,
 * and backlog tasks. Fades while typing unless a blocking setup row is present.
 */
export function SourceCodeQuietRows({
  ready, folder, call, onError, sessions = EMPTY, workspace, worktree, onSetWorktree, starting,
  cloudSelected = false, cloudReady = true, onContinueCloud = null, onNewCloudProject = null, onManageCloudProjects = null,
  onChoose, onOpenSession, onTake, onFocusComposer, onStartBesideDraft,
  showTasks = true, hasText = false,
}) {
  const intl = useStartIntl();
  const [dismissals, setDismissals] = useStartPref(dismissalsPrefKey, {});
  const { items: taskItems, settled: tasksSettled, remove: removeTask } = useTaskBacklog(showTasks && !cloudSelected ? folder || null : null, call, onError);
  const [git, setGit] = useState(null);
  const lastTake = useRef(-Infinity);

  useEffect(() => {
    if (!folder || cloudSelected || !workspace?.isRepo || !call) return;
    let live = true;
    const read = () => call('workspace-git-status', { cwd: folder }).then(status => { if (live) setGit({ folder, status }); }, () => {});
    read();
    window.addEventListener('focus', read);
    return () => { live = false; window.removeEventListener('focus', read); };
  }, [folder, cloudSelected, workspace?.isRepo, call]);

  const dismissKey = (key, stamp) => {
    setDismissals(prev => ({ ...(prev && typeof prev === 'object' ? prev : {}), [key]: String(stamp || Date.now()) }));
  };

  const rows = useMemo(() => {
    if (!ready || starting) return [];
    const map = dismissals && typeof dismissals === 'object' ? dismissals : {};
    const list = [];

    // 1. Waiting sessions (fve -> fMz "<status>Waiting</status> {title}")
    for (const session of startWaitingSessions(sessions)) {
      const dKey = `waiting:${session.id}`;
      if (map[dKey] && map[dKey] === session.stamp) continue;
      const reason = quietWaitingReason(session.ask, intl);
      const titleNode = intl.formatMessage(
        { defaultMessage: '<status>Waiting</status> {title}', id: '3uH0Tn' },
        {
          title: session.title,
          status: chunks => <span className="text-warning">{chunks}</span>,
        },
      );
      list.push({
        key: `waiting:${session.id}`,
        id: 'waiting-session',
        icon: QUIET_ICONS['waiting-session'],
        title: titleNode,
        plainTitle: session.title,
        detail: reason,
        tooltip: session.title,
        blocksSend: false,
        onPress: () => onOpenSession?.(session.id),
        onDismiss: () => dismissKey(dKey, session.stamp),
      });
    }

    // 2. Local setup rows (choose-folder, worktree-apart, continue-branch, resume-session)
    const setup = startSetupRows({
      folder, sessions, workspace, worktree, starting,
      status: git?.folder === folder ? git.status : undefined,
      cloud: cloudSelected,
    });
    for (const row of setup) {
      const card = row.card;
      if (card.id === 'choose-folder') {
        list.push({
          key: 'setup:choose-folder',
          id: 'choose-folder',
          icon: QUIET_ICONS['choose-folder'],
          title: intl.formatMessage({ defaultMessage: 'Choose a folder', id: 'J5XI7r' }),
          plainTitle: intl.formatMessage({ defaultMessage: 'Choose a folder', id: 'J5XI7r' }),
          detail: intl.formatMessage({ defaultMessage: 'Needed to start', id: 'Pbt/hF' }),
          blocksSend: !!card.blocksSend,
          onPress: event => onChoose?.(event.currentTarget),
        });
      } else if (card.id === 'worktree-apart' && !card.taken) {
        const dKey = `worktree:${card.folder}`;
        if (map[dKey]) continue;
        list.push({
          key: `setup:worktree:${card.folder}`,
          id: 'worktree-apart',
          icon: QUIET_ICONS['worktree-apart'],
          title: intl.formatMessage({ defaultMessage: 'Turn on Worktree', id: 'BQaFiT' }),
          plainTitle: intl.formatMessage({ defaultMessage: 'Turn on Worktree', id: 'BQaFiT' }),
          detail: intl.formatMessage({ defaultMessage: 'Session running here', id: 'KmfIcG' }),
          blocksSend: false,
          onPress: () => { onSetWorktree?.(true); onFocusComposer?.(); },
          onDismiss: () => dismissKey(dKey, '1'),
        });
      } else if (card.id === 'continue-branch') {
        const dKey = `continue:${card.folder}:${card.branch}`;
        if (map[dKey]) continue;
        list.push({
          key: `setup:continue:${card.branch}`,
          id: 'continue-branch',
          icon: QUIET_ICONS['continue-branch'],
          title: intl.formatMessage({ defaultMessage: 'Continue uncommitted work', id: 'P8Sg4J' }),
          plainTitle: intl.formatMessage({ defaultMessage: 'Continue uncommitted work', id: 'P8Sg4J' }),
          detail: intl.formatMessage({ defaultMessage: '{count, plural, one {# file} other {# files}}', id: 'n2c7Xj' }, { count: card.files }),
          blocksSend: false,
          onPress: () => {
            onTake?.(intl.formatMessage(CONTINUE_PROMPT, { branch: card.branch }));
            onFocusComposer?.();
          },
          onDismiss: () => dismissKey(dKey, '1'),
        });
      } else if (card.id === 'resume-session') {
        const dKey = `resume:${card.sessionId}`;
        if (map[dKey] && map[dKey] === card.stamp) continue;
        const reason = quietWaitingReason(card.on || 'error', intl);
        list.push({
          key: `setup:resume:${card.sessionId}`,
          id: 'resume-session',
          icon: QUIET_ICONS['resume-session'],
          title: intl.formatMessage(
            { defaultMessage: '<status>Waiting</status> {title}', id: '3uH0Tn' },
            { title: card.title, status: chunks => <span className="text-warning">{chunks}</span> },
          ),
          plainTitle: card.title,
          detail: reason,
          blocksSend: false,
          onPress: () => onOpenSession?.(card.sessionId),
          onDismiss: () => dismissKey(dKey, card.stamp),
        });
      }
    }

    // 2b. Cloud quick-start rows (when Cloud Home is active & ready)
    if (cloudSelected && cloudReady) {
      if (onContinueCloud) {
        const title = t('Continue latest cloud session');
        list.push({
          key: 'cloud:continue-latest',
          id: 'cloud-continue',
          icon: QUIET_ICONS['cloud-continue'],
          title,
          plainTitle: title,
          detail: t('Continue latest'),
          blocksSend: false,
          onPress: () => onContinueCloud(),
        });
      }
      if (onNewCloudProject) {
        const title = t('New remote project');
        list.push({
          key: 'cloud:new-project',
          id: 'cloud-new-project',
          icon: QUIET_ICONS['cloud-new-project'],
          title,
          plainTitle: title,
          detail: '--new-project',
          blocksSend: false,
          onPress: () => onNewCloudProject(),
        });
      }
      if (onManageCloudProjects) {
        const title = t('Manage remote projects (/projects)');
        list.push({
          key: 'cloud:projects',
          id: 'cloud-projects',
          icon: QUIET_ICONS['cloud-projects'],
          title,
          plainTitle: title,
          detail: '/projects',
          blocksSend: false,
          onPress: () => onManageCloudProjects(),
        });
      }
    }

    // 3. Suggested tasks from local backlog (only in local mode when settled and space remains)
    if (!cloudSelected && tasksSettled && Array.isArray(taskItems)) {
      for (const item of taskItems.slice(0, 3)) {
        const title = startTaskTitle(item, intl);
        const detail = startTaskDetail(item);
        list.push({
          key: `task:${item.id}`,
          id: 'suggested-task',
          icon: QUIET_ICONS['suggested-task'],
          title,
          plainTitle: title,
          detail: detail || undefined,
          tooltip: title,
          blocksSend: false,
          onPress: () => {
            if (Date.now() - lastTake.current < TAKE_GUARD_MS) return;
            lastTake.current = Date.now();
            const prompt = startTaskPrompt(item);
            if (!prompt) return;
            const beside = onStartBesideDraft?.(prompt, () => removeTask(item.id, true));
            if (beside === 'asked') return;
            if (beside === 'busy') return;
            if (onTake?.(item.prompt)) {
              removeTask(item.id, true);
              onFocusComposer?.();
            }
          },
          onDismiss: () => { removeTask(item.id, false); },
        });
      }
    }

    return list;
  }, [ready, starting, dismissals, sessions, folder, workspace, worktree, git, cloudSelected, cloudReady, onContinueCloud, onNewCloudProject, onManageCloudProjects, taskItems, tasksSettled, intl]);

  if (!ready || starting || rows.length === 0) return null;

  const hasBlocking = rows.some(r => r.blocksSend);
  const fadeOut = hasText && !hasBlocking;

  return (
    <div
      data-testid="quiet-start-rows"
      data-quiet-rows=""
      inert={fadeOut ? '' : undefined}
      className={cdsClassNames('transition-opacity duration-base motion-reduce:transition-none', fadeOut && 'opacity-0')}
    >
      <ul role="list" aria-label={t('Next steps')} data-testid="start-card-setup" className="oc-quiet-rows-list">
        {rows.map(row => (
          <li key={row.key} data-row-key={row.key} className="oc-quiet-row group/row">
            <button
              type="button"
              data-testid={`start-card-${row.id}`}
              className="oc-quiet-row-btn"
              title={row.tooltip}
              onClick={row.onPress}
            >
              <span className="oc-quiet-row-icon" aria-hidden="true">
                <CdsIcon name={row.icon} size="md" />
              </span>
              <span className="oc-quiet-row-words">
                <span className="oc-quiet-row-title">{row.title}</span>
                {row.detail && <span className="oc-quiet-row-detail">{row.detail}</span>}
              </span>
            </button>
            {row.onDismiss && (
              <CdsTooltip content={t('Dismiss')} hoverable={false}>
                <CdsButton
                  variant="ghost"
                  size="xxs"
                  iconOnly
                  icon="X"
                  className="oc-quiet-row-dismiss"
                  aria-label={intl.formatMessage({ defaultMessage: 'Dismiss \u201C{title}\u201D', id: 'jvhJkJ' }, { title: row.plainTitle })}
                  onClick={event => { event.stopPropagation(); row.onDismiss(); onFocusComposer?.(); }}
                />
              </CdsTooltip>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

const EMPTY = [];
// The host's setup row titles: $be's (cc43287c9, 4.16336.0) messages for the setup rows this host can raise. $be itself is
// not sliced (GitHub / PR / CLI import / auto-mode stores); code-start-host-model startSetupRows decides the rows.
const SETUP_TITLES = {
  choose: { defaultMessage: 'Choose a folder to work in', id: 'KzebaIQiSh' },
  worktree: { defaultMessage: 'Another session is running here', id: 'Z61amEZusU' },
  continue: { defaultMessage: 'Continue on {branch}', id: 'YkDX9sS5qu' },
  resume: { defaultMessage: 'Resume “{title}”', id: 'rGVfL0pQ5q' },
};
const CONTINUE_PROMPT = { defaultMessage: 'Continue the work in progress on {branch}: look at the uncommitted changes, tell me what state they’re in, and finish what’s started.', id: 'WWOBi0J82E' };

/** $be's row objects ({id, title, onPress, card}) for the host's setup rows (code-start-host-model startSetupRows). */
export function startSetupCards(rows, intl, { onChoose, onSetWorktree, onOpenSession, onTake }) {
  return rows.map(row => ({
    id: row.card.id, card: row.card,
    title: intl.formatMessage(SETUP_TITLES[row.action], row.action === 'continue' ? { branch: row.card.branch } : row.action === 'resume' ? { title: row.card.title } : undefined),
    // Dve rows call onPress(event, listed, readToEnd, picks); setup rows only use the event.
    onPress: event => {
      if (row.action === 'choose') onChoose(event.currentTarget);
      if (row.action === 'worktree') onSetWorktree(true);
      if (row.action === 'resume') onOpenSession(row.card.sessionId);
      if (row.action === 'continue') onTake(intl.formatMessage(CONTINUE_PROMPT, { branch: row.card.branch }));
    },
  }));
}

/**
 * Home's start card, Claude Desktop 4.16336.0 (cc43287c9 fAe -> MQ slot; jye -> Nye -> Aye card). The host plays the
 * draft page's face decision (shared-20 Ob / kb over the host GrowthBook presets gate), jye's portal and Nye's data
 * assembly: environment rows (Dye + B5 + s3, the local recent folders as local items after the named environments, D14),
 * setup rows ($be's local rows), the task backlog (q8 over the local backlog) and the awaiting sessions (fve).
 * onStartBesideDraft(prompt, onSent, picks) is Nye's startBesideDraft: it starts a session with the prompt while the Home
 * draft stays, and answers 'busy' / 'blocked' / 'asked'. Not passed (gated, report.json): repoRows, tasks.startContext,
 * chooseAlone (the cloud / auto place flow), the cloud auto environment row.
 */
export function SourceCodeStart({ ready, folders, folder, onSelect, onChoose, chooseOpen, call, onError,
  savedEnvironments = EMPTY, selectedEnvironmentId, onSelectEnvironment, cloudEnabled = false, cloudSelected = false, inSplitWindow = false,
  sessions = EMPTY, workspace, worktree, onSetWorktree, starting, onOpenSession, onTake, onFocusComposer,
  onStartBesideDraft, showTasks = true }) {
  const intl = useStartIntl();
  const labelContext = useHomeLabelContext();
  const [slot, setSlot] = useState(null);
  // U-31: shared-20 Eb `environments && !hasExtraPanes ? "card" : "chips"`; cc43287c9 passes the card
  // `tasksFolder: placement === "card" ? folder : null`, so with an extra pane open the tasks are the chips under the
  // composer only (main.jsx afterComposer), never both.
  const { items, settled, remove } = useTaskBacklog(showTasks && !cloudSelected ? folder || null : null, call, onError);
  const [git, setGit] = useState(null);
  useEffect(() => {
    if (!folder || cloudSelected || !workspace?.isRepo || !call) return;
    let live = true;
    const read = () => call('workspace-git-status', { cwd: folder }).then(status => { if (live) setGit({ folder, status }); }, () => {});
    read();
    window.addEventListener('focus', read);
    return () => { live = false; window.removeEventListener('focus', read); };
  }, [folder, cloudSelected, workspace?.isRepo, call]);
  // fAe: face = Ob({environments: presets gate}); the slot shows when kb({face, inSplitWindow}). The host gate is on
  // (host-growthbook.mjs __gb__3264789062), so the face is the start card; the greeting face (hJ) is not sliced.
  const face = startFace({ environments: hostGrowthBookFlag('claudeai_cc_epitaxy_session_presets_main') });
  if (face !== 'start-card') throw Error('code-start v4: the greeting face (hJ) is not sliced; the host presets gate must stay on');
  // Recent environments: Dye rows (local paths ~-relative under the official home label context, dxe
  // `Dye({items:nr,labelContext:Qt,…})`), B5 last use, s3 stable order. The local recent folders follow the named
  // environments as local items (D14) and rank by the host folder activity.
  const rows = startEnvironmentRows({ items: startEnvironmentItems(savedEnvironments, folders), labelContext,
    sshOffered: false, sshLoaded: true, sshHosts: EMPTY }) ?? EMPTY;
  const activity = environmentLastUsed({ environments: startEnvironmentRecords(savedEnvironments), startedPlaces: EMPTY });
  for (const row of savedEnvironments) if (row.target?.kind === 'cloud') activity.set(`preset:${row.id}`, row.lastUsedAt || row.createdAt || 0);
  for (const [path, at] of environmentActivity(folders, sessions)) if (!activity.has(path)) activity.set(path, at);
  const order = useStableEnvironmentOrder(new Map(rows.map(row => [row.id, activity.get(row.id) ?? 0])), ready);
  const environments = order.flatMap(id => rows.find(row => row.id === id) ?? []);
  const host = useMemo(() => ({ settled: ready, onOpenSession, sessions: startWaitingSessions(sessions), ClawdLaptop: SourcePet }),
    [ready, onOpenSession, sessions]);
  const setupRows = startSetupCards(startSetupRows({ folder, sessions, workspace, worktree, starting, status: git?.folder === folder ? git.status : undefined, cloud: cloudSelected }),
    intl, { onChoose, onSetWorktree, onOpenSession, onTake });
  // Nye's tasks over the local backlog (q8's start / drop / dropAll). A pointer take or delete within TAKE_GUARD_MS of the
  // last one is a double click; onShown is analytics only (not passed).
  const lastTake = useRef(-Infinity);
  const doubled = keyboard => !keyboard && Date.now() - lastTake.current < TAKE_GUARD_MS;
  const drop = (list, { keyboard = false } = {}) => {
    if (!keyboard) { if (doubled(false)) return false; lastTake.current = Date.now(); }
    for (const item of list) remove(item.id, false);
    return true;
  };
  const tasks = {
    items: cloudSelected ? EMPTY : items, settled: cloudSelected ? true : settled,
    // Read to the end in its preview (shown): startBesideDraft starts the task beside the draft and opens it once sent
    // ('starting'). Otherwise (or when Home can't send now) the prompt goes into the message box ('staged').
    onStart: (item, { keyboard = false, shown = false, picks, onStart } = {}) => {
      if (doubled(keyboard)) return null;
      const prompt = startTaskPrompt(item);
      const beside = shown && prompt !== '' ? onStartBesideDraft?.(prompt, sessionId => { remove(item.id, true); onStart?.(sessionId); }, picks) : undefined;
      if (beside === 'busy') return null;
      if (beside === 'asked') { lastTake.current = Date.now(); return 'starting'; }
      if (picks !== undefined) return null;
      const staged = !!onTake(item.prompt);
      if (staged) { lastTake.current = Date.now(); remove(item.id, true); }
      return staged ? 'staged' : null;
    },
    onDelete: (item, entry) => drop([item], entry),
    onDeleteAll: (list, entry) => drop(list, entry),
  };
  if (!showStartSlot({ face, inSplitWindow })) return null;
  return <StartHostContext.Provider value={host}>
    <div className="oc-start-slot"><StartSlot slotRef={setSlot} /></div>
    {slot && !starting && createPortal(<StartCard ready={ready} environments={environments} selectedId={selectedEnvironmentId ? `preset:${selectedEnvironmentId}` : cloudSelected ? null : folder} setupRows={setupRows}
      tasks={tasks} openingKey={selectedEnvironmentId || folder || ''} onSelect={id => id.startsWith('preset:') ? onSelectEnvironment?.(id.slice(7)) : onSelect(id)} chooseOpen={chooseOpen} onChoose={onChoose}
      onRequestComposerFocus={onFocusComposer} />, slot)}
  </StartHostContext.Provider>;
}
