// Dynamic workflows the model starts itself: the DeepSeek core reports each run of its
// `workflow` tool on the tool item (item.workflowRun, harness workflows.js), already in
// this app's run shape (workflow-progress-model.mjs), so the transcript row and the
// Tasks card are the ones /workflow runs use. They live in the session's items, not in
// the local runner's store, and stop through the core (codeDesktop/workflow/stop).
import { connectionInterrupted, connectionInterruptedAt } from './item-observation.mjs';

export const isModelWorkflow = run => run?.source === 'model';

// Normalize a model-started workflow run's status for both transcript cards and Tasks/Rail views.
// Disconnect settles even background runs (unless explicitly marked survivesDisconnect), while
// parent item settlement only settles foreground runs (background runs outlive their root turn).
const resolvedRunCache = new WeakMap();

export function resolveModelWorkflowRun(item, { connected = true } = {}) {
  const run = item?.workflowRun;
  if (!run || typeof run.id !== 'string') return run;
  const connKey = connected ? 'online' : 'offline';
  const connInt = Boolean(item[connectionInterrupted]);
  const connIntAt = item[connectionInterruptedAt];
  const cachedByMode = resolvedRunCache.get(item);
  const cached = cachedByMode?.[connKey];
  if (
    cached &&
    cached.run === run &&
    cached.itemStatus === item.status &&
    cached.connInt === connInt &&
    cached.connIntAt === connIntAt &&
    cached.completedAtMs === item.completedAtMs
  ) {
    return cached.value;
  }
  let status = run.status;
  if (status === 'running') {
    const survivesDisconnect = run.survivesDisconnect === true;
    if (!survivesDisconnect && (connInt || !connected)) {
      status = 'stopped';
    } else if (!run.background && ['interrupted', 'failed', 'completed', 'declined'].includes(item.status)) {
      status = item.status === 'interrupted' ? 'stopped' : item.status === 'declined' ? 'failed' : item.status;
    }
  }
  const isActiveWorkflowAgent = entry => entry?.type === 'workflow_agent'
    && (entry.state === 'progress' || (entry.state === 'start' && (Number.isFinite(entry.startedAt) || (entry.tokens ?? 0) > 0)));
  const hasUnsettledAgent = status !== 'running' && Array.isArray(run.workflowProgress)
    && run.workflowProgress.some(isActiveWorkflowAgent);
  if (status === run.status && !hasUnsettledAgent) return run;
  const completedAt = Number.isFinite(run.completedAt)
    ? run.completedAt
    : Number.isFinite(item.completedAtMs)
      ? item.completedAtMs
      : Number.isFinite(connIntAt)
        ? connIntAt
        : undefined;
  const durationMs = Number.isFinite(run.durationMs)
    ? run.durationMs
    : Number.isFinite(completedAt) && Number.isFinite(run.startedAt)
      ? Math.max(0, completedAt - run.startedAt)
      : undefined;
  const workflowProgress = Array.isArray(run.workflowProgress)
    ? run.workflowProgress.map((entry) =>
        isActiveWorkflowAgent(entry)
          ? status === 'completed'
            ? { ...entry, state: 'done', ...(Number.isFinite(completedAt) && Number.isFinite(entry.startedAt) && !Number.isFinite(entry.durationMs) ? { durationMs: Math.max(0, completedAt - entry.startedAt) } : {}) }
            : { ...entry, state: 'error', error: status === 'stopped' ? 'Stopped before completion' : 'Workflow ended before completion', ...(Number.isFinite(completedAt) && Number.isFinite(entry.startedAt) && !Number.isFinite(entry.durationMs) ? { durationMs: Math.max(0, completedAt - entry.startedAt) } : {}) }
          : entry)
    : run.workflowProgress;
  const value = {
    ...run,
    status,
    ...(Number.isFinite(completedAt) ? { completedAt } : {}),
    ...(Number.isFinite(durationMs) ? { durationMs } : {}),
    ...(workflowProgress ? { workflowProgress } : {}),
  };
  const slot = cachedByMode || {};
  slot[connKey] = { run, itemStatus: item.status, connInt, connIntAt, completedAtMs: item.completedAtMs, value };
  if (!cachedByMode) resolvedRunCache.set(item, slot);
  return value;
}

// The session's model-started runs, as Tasks pane workflow tasks.
export function modelWorkflowRuns(items, threadId, options = {}) {
  return (items || []).filter(item => item?.workflowRun && typeof item.workflowRun.id === 'string')
    .map(item => ({ ...resolveModelWorkflowRun(item, options), threadId, itemId: item.id }));
}

// A workflow tool item renders as its run's row (WorkflowRow), outside tool groups.
export function withModelWorkflowRows(items, options = {}) {
  return (items || []).map(item => item?.workflowRun && typeof item.workflowRun.id === 'string'
    ? { id: item.id, turnId: item.turnId, workflowRun: resolveModelWorkflowRun(item, options) } : item);
}

// A model run is addressed by its call id until the core names it (call-… → run or
// attempt id); its tool item's id stays the same, so the task keeps one identity
// (React key, Tasks pane focus, dismissal) across the rename.
export const workflowKey = run => isModelWorkflow(run) && typeof run.itemId === 'string' ? 'item:' + run.itemId : run.id;

export const workflowTask = run => ({ id: 'workflow:' + workflowKey(run), kind: 'workflow', status: run.status, description: run.description || run.title || run.name || '',
  startedAt: run.startedAt, completedAt: run.completedAt, run });

// Retry/Skip of one agent: the local runner always supports it; a core's run only
// when it says so (run.memberControls: the bridge handles codeDesktop/workflow/member).
export const workflowMemberControls = run => !isModelWorkflow(run) || run.memberControls === true;
