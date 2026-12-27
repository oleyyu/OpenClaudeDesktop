/** Manual workflow runs use the same engine and filesystem resolver as the model tool. */
import { posix, win32 } from 'node:path';
import { symbols } from '@deepseek-ai/cordis';
import { resolveWorkflowSource } from '@deepseek-ai/dsh-tool-workflow';
import { isWorkflowMemberScope, markWorkflowMemberScope } from './app-tools.js';
import { winPathKey } from './win-fs.js';

// dsh-workflow-ptc ends a member the user skipped as 'failed' with the
// 'skipped by user' diagnostic, and members still live when the run settles as
// 'cancelled' (its own output marks both 'skipped'); the app shows them as Skipped.
export const agentEndStatus = info => info.outcome === 'completed' ? 'completed' : info.outcome === 'cancelled' || info.error === 'skipped by user' ? 'skipped' : 'failed';

/**
 * Windows-safe `PtcWorkflowEngine.privateSourceFile()`: upstream dsh-workflow-ptc uses `posix.basename` and
 * `posix.resolve` on Windows backslash paths, causing `privateSourceFile()` to return `undefined` on win32 and
 * breaking `sessionMirror` workflow script backup and recovery on resume.
 */
export function resolvePrivateSourceFile(engine, parent, id, scriptPath, { platform = process.platform } = {}) {
  if (typeof scriptPath !== 'string' || !scriptPath) return undefined;
  const pApi = platform === 'win32' ? win32 : posix;
  const name = pApi.basename(scriptPath);
  const dirs = typeof engine?.sourceDirectories === 'function' ? engine.sourceDirectories(parent) : [];
  const sessionDir = dirs?.[0];
  if (typeof sessionDir !== 'string' || !sessionDir) return undefined;
  const host = pApi.join(sessionDir, id, name);
  const mapped = engine?.ctx?.get?.('fs')?.processPathFromHostPath?.(host);
  if (typeof mapped !== 'string') return undefined;
  const resolved = pApi.resolve(parent?.session?.header?.cwd ?? '.', scriptPath);
  if (platform === 'win32') return winPathKey(mapped, { platform }) === winPathKey(resolved, { platform }) ? name : undefined;
  return mapped === resolved ? name : undefined;
}

/**
 * Patch one `workflowEngine` service instance's `privateSourceFile` on Windows; returns idempotent undo.
 * No-op on non-Windows hosts.
 */
export function wrapWorkflowEngineForWindows(engine, { platform = process.platform } = {}) {
  if (platform !== 'win32') return () => {};
  const raw = engine?.[symbols.original] ?? engine;
  if (!raw || typeof raw.privateSourceFile !== 'function') return () => {};
  const original = raw.privateSourceFile;
  const hadOwn = Object.hasOwn(raw, 'privateSourceFile');
  let undone = false;
  raw.privateSourceFile = function (parent, id, scriptPath) {
    return resolvePrivateSourceFile(this, parent, id, scriptPath, { platform });
  };
  return () => {
    if (undone) return;
    undone = true;
    if (hadOwn) raw.privateSourceFile = original;
    else delete raw.privateSourceFile;
  };
}

export function createWorkflowExecutions(ctx, notify, { platform = process.platform } = {}) {
  const runs = new Map();
  const latest = new Map();
  const activeParents = new Map();
  const sourceConfig = { inputMode: 'claude-code', maxScriptBytes: 524288, workflowDirectories: [] };
  const enginePatchUndos = [];
  if (platform === 'win32') {
    if (typeof ctx?.inject === 'function') {
      ctx.inject(['workflowEngine'], (inner) => {
        const undo = wrapWorkflowEngineForWindows(inner.get('workflowEngine'), { platform });
        enginePatchUndos.push(undo);
        inner.effect?.(() => undo);
      });
    } else if (ctx?.get?.('workflowEngine')) {
      enginePatchUndos.push(wrapWorkflowEngineForWindows(ctx.get('workflowEngine'), { platform }));
    }
  }
  // Headless workflow member agents omit code_desktop / chrome-devtools MCP inheritance (matching workflow-service.cjs).
  const unlistenAgent = typeof ctx?.on === 'function' ? ctx.on('agent/created', ({ agent }) => {
    if (!agent?.ctx) return;
    if (isWorkflowMemberScope(agent.ctx)) {
      markWorkflowMemberScope(agent);
      return;
    }
    const parentId = agent.session?.header?.parentSession;
    if (typeof parentId !== 'string' || !parentId || activeParents.size === 0) return;
    for (const [parentAgent, count] of activeParents) {
      if (count > 0 && parentAgent?.session?.id === parentId && parentAgent.status !== 'running') {
        markWorkflowMemberScope(agent);
        return;
      }
    }
  }) : null;
  const releaseParent = (parentAgent) => {
    const next = (activeParents.get(parentAgent) ?? 0) - 1;
    if (next > 0) activeParents.set(parentAgent, next);
    else activeParents.delete(parentAgent);
  };
  const owned = (thread, id, attemptId) => {
    const entry = runs.get(attemptId ?? latest.get(id));
    if (!entry || entry.thread !== thread || entry.run.id !== id) throw new Error('Unknown workflow run for this session.');
    return entry;
  };
  return {
    async start(thread, params) {
      const controller = new AbortController();
      const engine = ctx.get('workflowEngine');
      if (!engine) throw new Error('Workflow execution is unavailable in this core.');
      if (params.resumeFromRunId !== undefined) engine.prepareResume(thread.agent, params.resumeFromRunId, params.scriptPath);
      const load = async (source, signal) => {
        const parsed = await resolveWorkflowSource(ctx.get('fs'), source, sourceConfig, signal, thread.agent.session.header.cwd);
        if (!parsed.meta) throw new Error('Workflow requires a literal metadata header.');
        return parsed;
      };
      const parsed = await load({ script: params.script, scriptPath: params.scriptPath, name: params.name }, controller.signal);
      activeParents.set(thread.agent, (activeParents.get(thread.agent) ?? 0) + 1);
      let run;
      try {
        run = engine.start({ ...parsed, parent: thread.agent, signal: controller.signal, args: params.args, budgetTotal: params.budgetTotal, resumeFromRunId: params.resumeFromRunId, resolveWorkflow: load, origin: { automatedTrigger: 'Workflow explicitly started by the user in Lab.' } });
      } catch (error) {
        releaseParent(thread.agent);
        throw error;
      }
      const disposers = [];
      const emit = event => notify('codeDesktop/workflow/event', { threadId: thread.id, runId: run.id, attemptId: run.attemptId, event });
      const listen = (name, project) => disposers.push(ctx.on(name, (info, ...data) => { if (info.id === run.id && info.attemptId === run.attemptId) emit(project(...data)); }));
      listen('workflow/phase', (title, phase) => ({ type: 'phase', title, ...phase }));
      listen('workflow/log', message => ({ type: 'log', message }));
      listen('workflow/agent-admission', info => ({ type: 'admission', ...info, id: String(info.seq) }));
      listen('workflow/agent-start', info => ({ type: info.cached ? 'cached' : 'start', ...info, id: String(info.seq) }));
      listen('workflow/agent-progress', info => ({ type: 'progress', ...info, id: String(info.seq) }));
      listen('workflow/agent-end', info => ({ type: 'end', ...info, id: String(info.seq), status: agentEndStatus(info), ms: info.durationMs }));
      // Manual runs can close their core immediately after this response. Persist
      // Session mirror entries before acknowledging completion, including cache hits.
      const result = run.result.then(async value => { await run.dispose(); await ctx.sessions.flush(thread.agent.session); return { ...value, ...run.outputFile ? { outputFile: run.outputFile } : {} }; }).finally(() => { releaseParent(thread.agent); for (const dispose of disposers) dispose(); });
      void result.catch(() => {});
      const key = run.attemptId ?? run.id;
      runs.set(key, { thread, run, result });
      latest.set(run.id, key);
      return { runId: run.id, attemptId: run.attemptId, scriptPath: run.scriptPath, meta: run.meta };
    },
    has(thread, id) { return runs.get(latest.get(id))?.thread === thread; },
    member(thread, id, seq, action, attemptId) { return owned(thread, id, attemptId).run.controlMember?.(seq, action) === true; },
    stop(thread, id, attemptId) { owned(thread, id, attemptId).run.cancel('Stopped from Lab'); return { status: 'stopping' }; },
    result(thread, id, attemptId) { return owned(thread, id, attemptId).result; },
    async release(thread, id, attemptId) {
      const entry = owned(thread, id, attemptId), key = entry.run.attemptId ?? id;
      try { await entry.run.dispose(); await entry.result; }
      finally { if (runs.get(key) === entry) runs.delete(key); if (latest.get(id) === key) latest.delete(id); }
      return {};
    },
    async dispose() { unlistenAgent?.(); for (const undo of enginePatchUndos.splice(0).reverse()) { try { undo(); } catch {} } activeParents.clear(); const entries = [...runs.values()]; runs.clear(); latest.clear(); await Promise.allSettled(entries.map(async entry => { await entry.run.dispose(); await entry.result; })); },
  };
}
