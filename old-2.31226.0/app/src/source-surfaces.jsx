import React, { useMemo } from 'react';
import { Px as ProgressSection, Fx as EmptyOutputs } from './generated/current-chat/c21f11e6d-CxD82rYo.js';
import { j as Panel, m as MergedContext, v as LayoutContext, _ as flatLayout } from './generated/current-chat/cc5a62f6f-BgHG1Ree.js';
import { SourceCoworkComputerUseSection, SourceCoworkContextSection, SourceCoworkOutputsSection, SourceCoworkRunsSection, SourceCoworkUpcomingSection,
  useCoworkToolRunning, useProgressExpansion, useSectionToggles } from './source-cowork-panel.jsx';
import { coworkRunsData } from './cowork-runs-model.mjs';
import { coworkContextData, coworkContextGroups } from './cowork-context-model.mjs';
import { coworkOutputsData } from './cowork-outputs-model.mjs';
import { coworkLiveActivity, progressMaxHeight } from './cowork-live-model.mjs';
import { coworkHomeState } from './cowork-home-model.mjs';
import { useLocalRoutines } from './use-local-routines.jsx';
import { itemDeliverables } from './source-deliverables.jsx';
import { planStepStatus } from './source-plan-checklist.jsx';
import { t } from '../electron/i18n/index.mjs';
import { SourceSpark } from './source-spark.jsx';
import { SourceSettingsButton } from './source-settings-button.jsx';
import './source-surfaces.css';

import { uj as Nb, cj as bannerOffset, fj as dockHeight, Dj as greetingSeat } from './generated/current-chat/shared-19-DmuztgN-.js';
import { Px as HomeColumn } from './generated/current-chat/shared-18-DaJGQi6_.js';
import { CN as HomeGreeting, homeColumnClass } from './generated/current-chat/shared-23-CuGEZNcW.js';
export { homeScrollClass } from './generated/current-chat/shared-23-CuGEZNcW.js';
// XI -> Px in installed shared-23/shared-18: the scrolling viewport and column are separate.
// Local transcripts keep their own scroll host when this is no longer a new page.
export function SourceSurfaceHome({ active, children }) {
  if (!active) return children;
  return <HomeColumn className={`surface-home-column ${homeColumnClass} ${Nb('home').columnTopOffsetClass} ${bannerOffset} ${dockHeight}`}>
    {children}
  </HomeColumn>;
}

// Render the original greeting component, including its cap-sized Spark, optical
// centering, responsive spacing, and text-change animation.
export function SourceSurfaceGreeting({ name, incognito = false }) {
  // Chat lane: an incognito New chat greets with "You’re incognito" (0.3 chat-incognito).
  return <header className={`surface-greeting ${Nb('home').greetingSlotClass} ${greetingSeat(Nb('home').greetingPhoneSeat)}`}>
    <HomeGreeting layout={Nb('home').greetingLockup} text={incognito ? t('You’re incognito') : name ? t('{name} returns!', { name }) : t('You’re here!')} />
  </header>;
}

export function coworkOutputs(items = []) {
  const files = new Map();
  for (const item of items) {
    for (const file of itemDeliverables(item) ?? []) files.set(file.path, file);
    if (item.type === 'fileChange' && item.status === 'completed') {
      for (const file of item.changes ?? []) {
        if (!file.path) continue;
        if (file.kind?.type === 'delete') files.delete(file.path);
        else files.set(file.path, { path: file.path });
      }
    }
  }
  return [...files.values()];
}

const NO_ROUTINES = () => Promise.resolve([]);
// Installed c21f11e6d SessionActivityPanel -> cc5a62f6f: original flat panel sections,
// progress timeline, fold behavior, typography and illustrations. Host supplies task data.
// Cowork port (0.3 AT section order): Runs and Upcoming (a scheduled task's runs, send_later triggers), Progress, Outputs
// grouped under the working folder, the computer use live card, then Context (connectors, skills, searches, sites,
// memory); the sections are source-cowork-panel.jsx.
export function SourceCoworkProgress({ plan, items, cwd, running, sessionId, onOpenFile, onOpenFolder,
  call, sessions = [], metadata = {}, state = {}, onOpenSession, onOpenTask, onReveal }) {
  const steps = Array.isArray(plan) ? plan : plan?.plan ?? [];
  const todos = steps.map(step => ({ ...step, content: step.content ?? step.step, status: planStepStatus(step.status) }));
  const allDone = todos.length > 0 && todos.every(step => step.status === 'completed');
  const progress = useProgressExpansion(todos.length, allDone);
  const { tasks } = useLocalRoutines(call ?? NO_ROUTINES);
  const rows = useMemo(() => coworkHomeState(sessions, metadata, state).rows, [sessions, metadata, state]);
  const runs = useMemo(() => coworkRunsData({ tasks: tasks ?? [], sessionId, rows, metadata, items }), [tasks, sessionId, rows, metadata, items]);
  const context = useMemo(() => coworkContextGroups(coworkContextData({ items, cwd, sessionId }).contextResourceActivity), [items, cwd, sessionId]);
  const outputs = useMemo(() => coworkOutputsData({ items, cwd, deliverables: itemDeliverables }), [items, cwd]);
  const live = useMemo(() => coworkLiveActivity(items), [items]);
  const computerUseRunning = useCoworkToolRunning(live.isComputerUseToolPending, !!running, sessionId);
  const sections = useSectionToggles();
  return <aside className="cowork-progress cds-root" data-density="comfortable" aria-label={t('Task details')}>
    <MergedContext.Provider value={true}><LayoutContext.Provider value={flatLayout}>
      <Panel shrinkSections>
        <SourceCoworkRunsSection data={runs} currentId={sessionId} isExpanded={sections.isOpen('runs')} onToggle={sections.toggle('runs')}
          onOpenSession={onOpenSession} onOpenTask={onOpenTask} />
        <SourceCoworkUpcomingSection triggers={runs.triggers} isExpanded={sections.isOpen('upcoming')} onToggle={sections.toggle('upcoming')} />
        <ProgressSection todos={todos} allTodosCompleted={allDone}
          isExpanded={progress.open} setIsExpanded={progress.setOpen} headerHostedToggle
          conversationUuid={sessionId} sessionId={sessionId} isSessionActive={running}
          disableTodoCommentAttachment maxContentHeight={progressMaxHeight(todos.length)} />
        <SourceCoworkOutputsSection data={outputs} cwd={cwd} isExpanded={sections.isOpen('outputs')} onToggle={sections.toggle('outputs')}
          onOpenFile={onOpenFile} onOpenFolder={onOpenFolder} EmptyOutputs={EmptyOutputs} />
        <SourceCoworkComputerUseSection activity={live} isSessionActive={!!running} isToolRunning={computerUseRunning}
          isExpanded={sections.isOpen('computerUse')} onToggle={sections.toggle('computerUse')} onReveal={onReveal} />
        <SourceCoworkContextSection groups={context} isExpanded={sections.isOpen('context')} onToggle={sections.toggle('context')} onReveal={onReveal} />
      </Panel>
    </LayoutContext.Provider></MergedContext.Provider>
  </aside>;
}

// Cowork while it is still in development (main COWORK_ENABLED off): this page instead of its home, with no composer,
// so no Cowork session can start; Code and Chat are one click away.
export function SourceCoworkComingSoon({ onMode }) {
  return <div className="cowork-soon" role="region" aria-labelledby="cowork-soon-title">
    <SourceSpark size={48} className="cowork-soon-spark" />
    <h1 id="cowork-soon-title" className="cowork-soon-title">{t('Cowork is in development')}</h1>
    <p className="cowork-soon-text">{t('It’s coming in a later release. For now, use Code to work in a project, or Chat to talk.')}</p>
    <div className="cowork-soon-actions">
      <SourceSettingsButton variant="primary" onClick={() => onMode?.('code')}>{t('Open Code')}</SourceSettingsButton>
      <SourceSettingsButton onClick={() => onMode?.('chat')}>{t('Open Chat')}</SourceSettingsButton>
    </div>
  </div>;
}
