// Native 0.1 inline Task Proposals host & card (zero 0.2 generated slice imports).
// Connects spawn_task proposals in the transcript to the `task-proposals` IPC, worktree launch,
// "Do it here", and dismiss/backlog filing using 0.1 native components and CSS tokens.
import React, { createContext, useContext, useMemo, useState } from 'react';
import { Icon } from './icons';
import { SourceSettingsButton } from './source-settings-button.jsx';
import { proposalTaskId, proposalOutcomes } from './proposal-group-model.mjs';
import { TASK_PROPOSALS_CHANNEL, proposalOutcomeRequest, launchProposal } from './proposal-launch.mjs';
import { t, tn } from '../electron/i18n/index.mjs';

export const ProposalHostContext = createContext(null);

export function useProposalHost() {
  return useContext(ProposalHostContext);
}

/**
 * Provides proposal actions (start locally / with worktree, do it here, dismiss) to inline
 * SourceProposalGroupCard rows inside a session transcript.
 */
export function SourceProposalHost({
  sessionId,
  cwd,
  call,
  rpc,
  model,
  effort,
  permission,
  metadata = {},
  connected = false,
  archived = false,
  onSendHere,
  onOpenSession,
  onInsertSession,
  onDiscardThread,
  threadStartParams,
  turnStartParams,
  onError,
  children,
}) {
  const [busyIds, setBusyIds] = useState(() => new Set());
  const [localOutcomes, setLocalOutcomes] = useState(() => ({}));
  const [startedSessions, setStartedSessions] = useState(() => ({}));

  const savedOutcomes = useMemo(() => proposalOutcomes(metadata?.[sessionId]?.proposalOutcomes), [metadata, sessionId]);
  const outcomes = useMemo(() => ({ ...savedOutcomes, ...localOutcomes }), [savedOutcomes, localOutcomes]);

  const setBusy = (taskId, value) => setBusyIds(prev => {
    const next = new Set(prev);
    if (value) next.add(taskId); else next.delete(taskId);
    return next;
  });

  const value = useMemo(() => ({
    sessionId,
    available: connected && !archived && !!sessionId,
    busyIds,
    outcomes,
    startedSessions,
    async startTask(record, { useWorktree = false } = {}) {
      const taskId = record.id;
      if (!taskId || busyIds.has(taskId) || !call || !rpc) return;
      setBusy(taskId, true);
      try {
        const res = await launchProposal({
          parentId: sessionId,
          cwd: record.cwd || cwd,
          title: record.title,
          prompt: record.prompt,
          spawnedFrom: { sessionId, taskId, title: record.title },
          useWorktree,
          model,
          effort,
          permissionMode: permission,
        }, {
          call,
          rpc,
          toHostPermission: mode => mode || permission || 'ask',
          threadStartParams,
          turnStartParams,
          insertSession: onInsertSession,
          discardThread: onDiscardThread,
        });
        setStartedSessions(prev => ({ ...prev, [taskId]: res.sessionId }));
      } catch (error) {
        setLocalOutcomes(prev => ({ ...prev, [taskId]: 'start_failed' }));
        void Promise.resolve(call(TASK_PROPOSALS_CHANNEL, proposalOutcomeRequest({ parentId: sessionId, taskId, outcome: 'start_failed' }))).catch(() => {});
        onError?.(error?.message || t('Couldn’t start the suggested task.'));
      } finally {
        setBusy(taskId, false);
      }
    },
    async doHere(record) {
      const taskId = record.id;
      if (!taskId || busyIds.has(taskId) || !onSendHere) return;
      setBusy(taskId, true);
      try {
        await onSendHere(record.prompt);
        setLocalOutcomes(prev => ({ ...prev, [taskId]: 'sent_here' }));
        if (call) void Promise.resolve(call(TASK_PROPOSALS_CHANNEL, proposalOutcomeRequest({ parentId: sessionId, taskId, outcome: 'sent_here' }))).catch(() => {});
      } catch (error) {
        onError?.(error?.message || String(error));
      } finally {
        setBusy(taskId, false);
      }
    },
    async dismiss(record) {
      const taskId = record.id;
      if (!taskId || busyIds.has(taskId)) return;
      setBusy(taskId, true);
      try {
        setLocalOutcomes(prev => ({ ...prev, [taskId]: 'dismissed' }));
        if (call) {
          await call(TASK_PROPOSALS_CHANNEL, proposalOutcomeRequest({ parentId: sessionId, taskId, outcome: 'dismissed' }));
          void Promise.resolve(call('task-backlog-file', {
            sessionId,
            source: 'dismissed',
            tasks: [{ taskId, title: record.title, tldr: record.tldr, prompt: record.prompt, cwd: record.cwd || undefined }],
          })).catch(() => {});
        }
      } catch (error) {
        onError?.(error?.message || String(error));
      } finally {
        setBusy(taskId, false);
      }
    },
    openSession: onOpenSession,
  }), [sessionId, cwd, call, rpc, model, effort, permission, connected, archived, busyIds, outcomes, startedSessions, onSendHere, onOpenSession, onInsertSession, onDiscardThread, threadStartParams, turnStartParams, onError]);

  return <ProposalHostContext.Provider value={value}>{children}</ProposalHostContext.Provider>;
}

/** Native 0.1 inline card rendering a turn's suggested follow-up tasks. */
export function SourceProposalGroupCard({ proposalRow }) {
  const host = useProposalHost();
  const tasks = useMemo(() => {
    const tools = Array.isArray(proposalRow?.tools) ? proposalRow.tools : [];
    return tools.map(tool => {
      const id = proposalTaskId(tool);
      const input = tool.input && typeof tool.input === 'object' ? tool.input : {};
      const prompt = typeof input.prompt === 'string' ? input.prompt.trim() : '';
      const title = typeof input.title === 'string' && input.title.trim() ? input.title.trim() : prompt.slice(0, 60);
      const tldr = typeof input.tldr === 'string' ? input.tldr.trim() : '';
      const cwd = typeof input.cwd === 'string' ? input.cwd.trim() : '';
      return id && prompt ? { id, title, tldr, prompt, cwd } : null;
    }).filter(Boolean);
  }, [proposalRow]);

  const visible = tasks.filter(task => host?.outcomes?.[task.id] !== 'dismissed');
  if (!visible.length) return null;

  return (
    <section
      className="source-message"
      data-transcript-item-id={proposalRow.id}
      data-proposal-group=""
      aria-label={t('Suggested tasks')}
      style={{
        border: '1px solid var(--cds-border, var(--app-line))',
        borderRadius: 10,
        background: 'var(--cds-surface-0, var(--app-bg))',
        padding: '10px 12px',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 500, color: 'var(--cds-text-secondary, var(--app-muted))' }}>
        <Icon name="Sparkles" size={14} />
        <span>{tn(visible.length, 'Suggested task', '{count} suggested tasks', { count: visible.length })}</span>
      </div>
      {visible.map(task => {
        const busy = host?.busyIds?.has(task.id) === true;
        const outcome = host?.outcomes?.[task.id];
        const startedId = host?.startedSessions?.[task.id];
        return (
          <div
            key={task.id}
            data-proposal-task={task.id}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 10,
              padding: '8px 10px',
              borderRadius: 8,
              background: 'var(--cds-surface-1, var(--app-bg))',
              border: '1px solid var(--cds-border, var(--app-line))',
            }}
          >
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--cds-text-primary, var(--app-ink))' }}>{task.title}</div>
              {task.tldr && <div style={{ fontSize: 12, color: 'var(--cds-text-secondary, var(--app-muted))', marginTop: 2 }}>{task.tldr}</div>}
              {outcome === 'sent_here' && <div style={{ fontSize: 11, color: 'var(--cds-text-muted, var(--app-muted))', marginTop: 4 }}>{t('Sent to this session')}</div>}
              {outcome === 'start_failed' && <div style={{ fontSize: 11, color: 'var(--cds-text-danger, #c43e3e)', marginTop: 4 }}>{t('Couldn’t start the suggested task.')}</div>}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              {startedId ? (
                <SourceSettingsButton size="sm" variant="secondary" onClick={() => host?.openSession?.(startedId)}>
                  {t('Open session')}
                </SourceSettingsButton>
              ) : outcome === 'sent_here' ? null : (
                <>
                  <SourceSettingsButton size="sm" variant="primary" disabled={!host?.available || busy} busy={busy} onClick={() => void host?.startTask(task, { useWorktree: true })}>
                    {t('Start')}
                  </SourceSettingsButton>
                  <SourceSettingsButton size="sm" variant="secondary" disabled={!host?.available || busy} onClick={() => void host?.doHere(task)}>
                    {t('Do it here')}
                  </SourceSettingsButton>
                  <SourceSettingsButton size="sm" variant="ghost" iconOnly icon="X" disabled={busy} aria-label={t('Dismiss')} onClick={() => void host?.dismiss(task)} />
                </>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}
