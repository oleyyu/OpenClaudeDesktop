// The Cowork activity panel's sections beyond Progress (Cowork port of the 0.3 sections, ui-v3 src/source-cowork-runs*,
// source-cowork-context*, source-cowork-live*, cowork-outputs-model). 0.3 renders the 3.6556.2 / 4.16336.0 slices; 0.1
// draws the same sections the way 2.31226.0 draws them in its flat panel (c21f11e6d Xb "Runs", the Upcoming list, Vx
// "Context", the Outputs / Working folder group and x_ "Computer use") with the panel primitives 0.1 already uses for
// Progress (cc5a62f6f N Section, y row classes), 0.1's own SourceTooltip and its CDS badge classes. Data comes from the
// pure models (cowork-runs-model.mjs, cowork-context-model.mjs, cowork-outputs-model.mjs, cowork-live-model.mjs);
// nothing here reaches a claude.ai account.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './icons';
import { kx as Illustration } from './generated/current-chat/c21f11e6d-CxD82rYo.js';
import { N as Section, y as row } from './generated/current-chat/cc5a62f6f-BgHG1Ree.js';
import { SourceTooltip } from './source-tooltip.jsx';
import { formatRelative } from './relative-time-model.mjs';
import { coworkFolderExpanded, toggleCoworkFolder } from './cowork-outputs-model.mjs';
import { coworkToolRunning, progressExpansion, TOOL_RUNNING_LINGER_MS } from './cowork-live-model.mjs';
import { getAssistantName, getLocale, t, tn } from '../electron/i18n/index.mjs';

const slash = value => String(value ?? '').replace(/\\/g, '/').replace(/\/+$/, '');
const baseName = value => slash(value).split('/').pop() || slash(value);
const relative = (value, now = Date.now()) => {
  const ms = value instanceof Date ? value.getTime() : typeof value === 'number' ? value : Date.parse(value);
  return Number.isFinite(ms) ? formatRelative(ms, now, getLocale()) ?? '' : '';
};
// first-letter:uppercase in the official row ("yesterday" -> "Yesterday").
const capital = text => (text ? text.charAt(0).toLocaleUpperCase(getLocale()) + text.slice(1) : text);
// shared-frame Xo (CDS Badge) neutral at size xxs: the 2.31226.0 class string at comfortable density.
const CHIP = 'inline-flex items-center gap-1 align-middle h-4 whitespace-nowrap rounded-chip px-1.5 font-sans text-caption font-medium leading-3 bg-neutral text-secondary min-w-0 shrink group-hover/task-chip:text-primary';

/** c21f11e6d Xb (flat): the runs of the scheduled task that started this session, newest first. */
export function SourceCoworkRunsSection({ data, currentId, isExpanded, onToggle, onOpenSession, onOpenTask }) {
  const task = data?.host?.scheduledTasks?.[0];
  if (!data?.scheduledTaskId || !task) return null;
  const runs = data.host.sessions;
  const read = data.host.readState?.sessions ?? {};
  const openTaskLabel = t('Open scheduled task');
  const chip = <SourceTooltip content={openTaskLabel} side="top">
    <button type="button" className="group/task-chip inline-flex min-w-0 rounded-chip outline-none focus-visible:shadow-focus" aria-label={openTaskLabel}
      onClick={event => { event.stopPropagation(); onOpenTask?.(data.scheduledTaskId); }}>
      <span data-cds="Badge" data-variant="neutral" data-size="xxs" className={CHIP}>
        <bdi className="-my-[0.125em] truncate py-[0.125em] leading-3">{task.displayName}</bdi><Icon name="ArrowOutSquare" size={12} />
      </span>
    </button>
  </SourceTooltip>;
  return <Section title={t('Runs')} titleAccessory={chip} isExpanded={isExpanded} onToggle={onToggle} maxContentHeight="16rem">
    <ul role="list" className="-my-1 flex flex-col" data-cowork-runs="">
      {runs.map(run => {
        const current = run.sessionId === currentId;
        const unread = !run.isRunning && !run.pendingToolPermissions?.length && run.lastActivityAt !== undefined && read[run.sessionId] === 0;
        const when = run.createdAt ? relative(run.createdAt) : '';
        return <li key={run.sessionId}>
          <button type="button" aria-current={current ? 'page' : undefined} onClick={() => onOpenSession?.(run.sessionId)}
            className={`-mx-2 flex w-[calc(100%+1rem)] items-center gap-2.5 rounded px-2 py-1.5 text-left ${current ? 'bg-neutral-30' : 'hover:bg-fill-ghost-hover'}`}>
            <span className={row.glyph}><Icon name={run.isRunning ? 'Clock' : 'History'} size={16} /></span>
            <span className={`min-w-0 flex-1 truncate text-body ${current ? 'text-primary' : 'text-secondary'}`}>
              <span aria-hidden="true">{capital(when)}</span>
              <span className="sr-only">{when ? t('Run - {time}', { time: when }) : ''}</span>
              {run.origin === 'force_run_trigger' && <span className="text-muted">{t(' · Manual')}</span>}
            </span>
            {unread && <span aria-label={t('Unread completed run')} className="size-2 shrink-0 rounded-full bg-fill-accent" />}
          </button>
        </li>;
      })}
    </ul>
  </Section>;
}

/** The Upcoming list (flat): send_later triggers still in the future; nothing when there are none. */
export function SourceCoworkUpcomingSection({ triggers, isExpanded, onToggle, now = Date.now() }) {
  const upcoming = (triggers ?? []).filter(trigger => trigger.fireAt.getTime() > now);
  if (!upcoming.length) return null;
  const firstLine = text => { const line = String(text ?? '').split('\n', 1)[0] ?? ''; return line.length > 120 ? `${line.slice(0, 120)}…` : line; };
  return <Section title={t('Upcoming')} isExpanded={isExpanded} onToggle={onToggle} maxContentHeight="12rem">
    <ul className="-my-1 flex flex-col" data-cowork-upcoming="">
      {upcoming.map(trigger => <li key={trigger.triggerId} className="flex items-center gap-2.5 py-1.5" title={trigger.message}>
        <span className={row.glyph}><Icon name="Clock" size={16} /></span>
        <span className={row.name}>{firstLine(trigger.message)}</span>
        <span className={row.kind}>{relative(trigger.fireAt, now)}</span>
      </li>)}
    </ul>
  </Section>;
}

const CONTEXT_ICON = { connector: 'Connectors', skill: 'Scroll', search: 'Search', site: 'Globe', memory: 'Memory' };
const MEMORY_VERB = { read: 'Read', write: 'Saved', edit: 'Edited' };
/** One Context row's trailing text: what it is and how often it was used. */
export function contextRowKind(entry) {
  switch (entry.kind) {
    case 'connector': return `${t('Connector')} · ${tn(entry.count, '{count} call', '{count} calls', { count: entry.count })}`;
    case 'skill': return entry.details[0] ? t('{pluginName} plugin', { pluginName: entry.details[0] }) : t('Skill');
    case 'search': return tn(entry.count, '{count} search', '{count} searches', { count: entry.count });
    case 'site': return tn(entry.count, '{count} page', '{count} pages', { count: entry.count });
    case 'memory': return t(MEMORY_VERB[entry.details[0]] ?? 'Read');
    default: return '';
  }
}
const contextRowName = entry => entry.kind === 'search' ? (entry.details.length ? entry.details.join(', ') : t('Web search')) : entry.name;
const CONTEXT_LABEL = { connector: 'Connectors', skill: 'Skills', search: 'Searches', site: 'Sites read', memory: 'Memory' };

/** c21f11e6d Vx (flat): the connectors, skills, searches, sites and memory this task used; a row scrolls the chat to it. */
export function SourceCoworkContextSection({ groups, isExpanded, onToggle, onReveal }) {
  return <Section title={t('Context')} isExpanded={isExpanded} onToggle={onToggle} maxContentHeight="24rem">
    {groups?.length ? <div className="flex flex-col gap-2" data-cowork-context="" aria-description={t('Buttons that scroll the chat to where each one was used')}>
      {groups.map(group => <div key={group.kind} role="group" aria-label={t(CONTEXT_LABEL[group.kind])} data-context-kind={group.kind}>
        {groups.length > 1 && <div className="text-caption text-muted pb-0.5">{t(CONTEXT_LABEL[group.kind])}</div>}
        {group.rows.map(entry => <button key={entry.key} type="button" className={row.button} title={entry.kind === 'memory' ? entry.path : contextRowName(entry)}
          disabled={!entry.lastItemId || !onReveal} onClick={() => onReveal?.(entry.lastItemId)}>
          <span className={row.glyph}><Icon name={CONTEXT_ICON[entry.kind]} size={16} /></span>
          <span className={row.name}>{contextRowName(entry)}</span>
          <span className={row.kind}>{contextRowKind(entry)}</span>
        </button>)}
      </div>)}
    </div> : <div className="flex flex-col items-start gap-3">
      <Illustration src="./images/illustrations/session-context.svg" darkSrc="./images/illustrations/session-context-dark.svg" width={114} height={56} />
      <p className="text-muted font-small">{t('Track tools and referenced files used in this task.')}</p>
    </div>}
  </Section>;
}

const OPERATION_VERB = { create: 'Created', edit: 'Edited' };
function OutputRow({ event, onOpenFile }) {
  return <button className={row.button} onClick={() => onOpenFile(event.filePath)} title={event.filePath}>
    <span className={row.glyph}><Icon name="File" size={20} /></span>
    <span className={row.name}>{event.fileName || baseName(event.filePath)}</span>
    {OPERATION_VERB[event.operation] && <span className={row.kind}>{t(OPERATION_VERB[event.operation])}</span>}
  </button>;
}

/**
 * Outputs (flat, one folder): the working folder's group (its files newest first, folded with the folder row, official
 * Ox) and a header button that opens the folder; files the task wrote outside it are listed after, ungrouped. Without
 * files the 2.31226.0 empty state (Fx) and the folder row 0.1 showed before.
 */
export function SourceCoworkOutputsSection({ data, cwd, isExpanded, onToggle, onOpenFile, onOpenFolder, EmptyOutputs }) {
  const [folders, setFolders] = useState({});
  const groups = data?.outputsByFolder?.groups ?? [];
  const ungrouped = data?.outputsByFolder?.ungrouped ?? [];
  const any = groups.some(group => group.activities.length) || ungrouped.length > 0;
  const folderButton = cwd ? <SourceTooltip content={t('Open folder')} side="top">
    <button type="button" className="inline-flex h-5 w-5 items-center justify-center rounded text-muted hover:text-secondary hover:bg-fill-ghost-hover"
      aria-label={t('Open folder')} onClick={event => { event.stopPropagation(); onOpenFolder?.(); }}><Icon name="Folder" size={16} /></button>
  </SourceTooltip> : null;
  return <Section title={t('Outputs')} isExpanded={isExpanded} onToggle={onToggle} maxContentHeight="24rem" headerLeftAction={folderButton}>
    <div data-cowork-outputs="">
      {any ? <>
        {groups.map((group, index) => {
          const open = coworkFolderExpanded(folders, group.folder, index);
          if (!group.activities.length) return null;
          return <div key={group.folder} role="group" aria-label={t('Working folder')}>
            <button type="button" className={row.button} aria-expanded={open} title={group.folder}
              onClick={() => setFolders(state => toggleCoworkFolder(state, group.folder, index))}>
              <span className={row.glyph}><Icon name="Folder" size={20} /></span>
              <span className={row.name}>{baseName(group.folder)}</span>
              <span className={row.kind}>{tn(group.activities.length, '{count} file', '{count} files', { count: group.activities.length })}</span>
            </button>
            {open && <div className="ps-4">{group.activities.map(event => <OutputRow key={event.id} event={event} onOpenFile={onOpenFile} />)}</div>}
          </div>;
        })}
        {ungrouped.length > 0 && <div role="group" aria-label={t('Outputs')}>
          {groups.length > 0 && <div className="text-caption text-muted pt-1 pb-0.5">{t('Outputs')}</div>}
          {ungrouped.map(event => <OutputRow key={event.id} event={event} onOpenFile={onOpenFile} />)}
        </div>}
      </> : <>
        {EmptyOutputs && <EmptyOutputs />}
        {cwd && <button className={row.button} onClick={onOpenFolder} title={cwd} aria-label={t('Working folder')}>
          <span className={row.glyph}><Icon name="Folder" size={20} /></span><span className={row.name}>{baseName(cwd)}</span>
        </button>}
      </>}
    </div>
  </Section>;
}

/** c21f11e6d pb: the tool counts as running while pending and for 2.5 s after (re-rendered once the window ends). */
export function useCoworkToolRunning(pending, isSessionActive, sessionId) {
  const last = useRef({ sessionId, at: undefined });
  const [, tick] = useState(0);
  if (last.current.sessionId !== sessionId) last.current = { sessionId, at: undefined };
  if (pending && isSessionActive) last.current.at = Date.now();
  useEffect(() => {
    if (pending || !isSessionActive || !Number.isFinite(last.current.at)) return undefined;
    const timer = setTimeout(() => tick(value => value + 1), Math.max(0, TOOL_RUNNING_LINGER_MS - (Date.now() - last.current.at)) + 20);
    return () => clearTimeout(timer);
  }, [pending, isSessionActive]);
  return coworkToolRunning({ pending, isSessionActive, lastPendingAt: last.current.at });
}

/**
 * c21f11e6d x_ (flat): the computer use live card. The title shimmers while a step runs; the newest screenshot, else the
 * official "working on your computer" line, and the latest step's own label as the caption.
 */
export function SourceCoworkComputerUseSection({ activity, isSessionActive, isToolRunning, isExpanded, onToggle, onReveal }) {
  if (!activity?.hasComputerUseActivity) return null;
  const who = getAssistantName();
  const title = <span data-cds="ShimmerText" className={isToolRunning ? 'source-shimmer' : undefined}>{t('Computer use')}</span>;
  const action = activity.latestAction;
  return <Section title={title} isExpanded={isExpanded} onToggle={onToggle} maxContentHeight="24rem">
    <div className="flex flex-col gap-2" data-cowork-computer-use="" data-running={isToolRunning ? '' : undefined}>
      {activity.computerUseScreenshotSrc
        ? <button type="button" className="block overflow-hidden rounded-lg border-0.5 border-border-300 bg-surface-0" disabled={!onReveal}
          aria-label={t('Open computer use activity')} onClick={() => onReveal?.(activity.newestComputerUseActivityId)}>
          <img src={activity.computerUseScreenshotSrc} alt="" className="block w-full h-auto" draggable={false} />
        </button>
        : <p className="text-muted font-small">{isSessionActive
          ? t('{who} is working on your computer. You’ll see updates here as {who} makes progress.', { who })
          : t('No screenshots yet.')}</p>}
      {action && <span className="block py-0.5 text-caption text-muted truncate" title={[action.label, action.meta].filter(Boolean).join(' ')}>
        {action.label}{action.meta ? ` ${action.meta}` : ''}
      </span>}
    </div>
  </Section>;
}

/** AT's Progress open state (cowork-live-model progressExpansion) with a manual toggle. */
export function useProgressExpansion(count, allDone) {
  const [state, setState] = useState(() => progressExpansion(null, { count, allDone }));
  const next = progressExpansion(state, { count, allDone });
  if (next !== state && (next.open !== state.open || next.seen !== state.seen || next.allDone !== state.allDone)) setState(next);
  return { open: next.open, setOpen: value => setState(current => ({ ...current, open: typeof value === 'function' ? value(current.open) : !!value })) };
}

/** Each section's own open state (the official panel keeps one per section). */
export function useSectionToggles(initial = {}) {
  const [open, setOpen] = useState(initial);
  return useMemo(() => ({
    isOpen: key => open[key] ?? true,
    toggle: key => () => setOpen(value => ({ ...value, [key]: !(value[key] ?? true) })),
  }), [open]);
}
