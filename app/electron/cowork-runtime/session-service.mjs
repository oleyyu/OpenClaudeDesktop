import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { guestWorkdir } from './session-paths.mjs';
import { outputSnapshot, changedOutputs, removedOutputs } from './deliverables.mjs';
import { vmMountRefusal } from './mount-policy.mjs';
import { t } from '../i18n/index.mjs';

const clone = value => structuredClone(value);
const now = () => Math.floor(Date.now() / 1000);
export const COWORK_ENGINE = 'cowork-vm';

// Main-owned thread/turn facade. The renderer never chooses executable paths,
// mount sources, environment variables or native process IDs.
export class CoworkSessions {
  // mountRefusal(cwd, { userData }) (bugcheck #39): mount-policy.mjs vmMountRefusal — the folder the VM mounts read-write
  // is not, is not inside and does not hold a protected location (provision.mjs guestWorkspace checks it again).
  constructor({ dataDir, host, provider, approveFolder, approval, emit, onThread = () => {}, runtime = {}, mountRefusal = vmMountRefusal }) {
    Object.assign(this, { dataDir, host, provider, approveFolder, approval, emit, onThread, runtime, mountRefusal });
    this.root = path.join(dataDir, 'cowork-runtime', 'threads');
    this.rows = new Map(); this.live = new Map(); this.approvals = new Map();
    host.on('event', event => this.observe(event));
  }
  owns(id) { return typeof id === 'string' && /^cw-[a-f0-9-]{36}$/.test(id); }
  file(id) { if (!this.owns(id)) throw new Error('Invalid Cowork session.'); return path.join(this.root, `${id}.json`); }
  save(row) {
    fs.mkdirSync(this.root, { recursive: true, mode: 0o700 });
    const file = this.file(row.thread.id), temp = `${file}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(row), { mode: 0o600 }); fs.renameSync(temp, file);
    this.onThread(this.view(row, false));
  }
  load(id) {
    if (this.rows.has(id)) return this.rows.get(id);
    let row;
    try { row = JSON.parse(fs.readFileSync(this.file(id), 'utf8')); } catch { throw new Error('Cowork session could not be read.'); }
    if (row?.engine !== COWORK_ENGINE || row.thread?.id !== id || !Array.isArray(row.thread.turns)) throw new Error('Cowork session ownership does not match.');
    this.rows.set(id, row);
    for (const turn of row.thread.turns) if (turn.status === 'inProgress') {
      turn.status = 'interrupted'; turn.completedAt = now(); turn.error = { message: 'The app stopped before this task finished.' };
      for (const item of turn.items) if (item.status === 'inProgress') item.status = 'failed';
    }
    this.save(row); return row;
  }
  view(row, turns = true) { return clone({ ...row.thread, turns: turns ? row.thread.turns : [], status: { type: this.live.has(row.thread.id) ? 'active' : 'idle' } }); }
  async request(method, params = {}) {
    if (method === 'thread/start') {
      const cwd = await this.approveFolder(params.cwd);
      const refused = await this.mountRefusal(cwd, { userData: this.dataDir });
      if (refused) throw new Error(t(refused.text, refused.values));
      const chosen = await this.provider(params.model); // Validate config before creating an empty session.
      const id = `cw-${randomUUID()}`;
      const row = { engine: COWORK_ENGINE, sdkSessionId: randomUUID(), sdkStarted: false, archived: false,
        model: params.model || chosen.model, instructions: params.developerInstructions || '',
        thread: { id, name: '', preview: '', cwd, createdAt: now(), updatedAt: now(), cliVersion: 'cowork-vm 1',
          source: 'appServer', modelProvider: COWORK_ENGINE, historyMode: 'legacy', path: null, turns: [] } };
      this.rows.set(id, row); this.save(row);
      return { thread: this.view(row), model: row.model, modelProvider: COWORK_ENGINE, cwd, approvalPolicy: 'on-request', sandbox: { type: 'workspaceWrite', writableRoots: [cwd] } };
    }
    // Bugcheck #40: a delete needs only the session's id, not its thread file: one that is missing, unreadable or not
    // Cowork's still goes (the file, its cached row and the VM CLI's state folder provision.mjs made for it), instead of
    // leaving a row nobody can remove.
    if (method === 'thread/delete') {
      const id = params.threadId, file = this.file(id);
      if (this.live.has(id)) throw new Error('Stop the Cowork task before archiving or deleting it.');
      fs.rmSync(file, { force: true }); this.rows.delete(id);
      fs.rmSync(path.join(this.dataDir, 'cowork-runtime', 'sessions', id), { recursive: true, force: true });
      return {};
    }
    const row = this.load(params.threadId), id = row.thread.id;
    if (['thread/read', 'thread/resume'].includes(method)) return { thread: this.view(row, params.includeTurns !== false), model: row.model, modelProvider: COWORK_ENGINE, cwd: row.thread.cwd };
    if (method === 'thread/name/set') {
      if (typeof params.name !== 'string' || !params.name.trim()) throw new Error('Cowork session name cannot be empty.');
      row.thread.name = params.name.trim().slice(0, 200); this.save(row); return {};
    }
    if (method === 'thread/unsubscribe') return {};
    if (method === 'thread/queue/list' || method === 'thread/backgroundTerminals/list') return { data: [], nextCursor: null };
    if (method === 'thread/goal/get') return { goal: null };
    if (method === 'thread/archive' || method === 'thread/unarchive') {
      if (this.live.has(id)) throw new Error('Stop the Cowork task before archiving or deleting it.');
      row.archived = method === 'thread/archive'; this.save(row);
      return {};
    }
    if (method === 'turn/interrupt') {
      const live = this.live.get(id);
      if (!live) return {};
      if (params.turnId && params.turnId !== live.turn.id) throw new Error('The Cowork turn changed.');
      live.cancelled = true;
      try { await this.host.request('close', { sessionId: id, turnId: live.turn.id }, 5000); }
      finally { this.finish(id, 'interrupted'); }
      return {};
    }
    if (method !== 'turn/start') throw new Error(`Cowork does not support ${method}.`);
    if (this.live.has(id)) throw new Error('A Cowork task is already running in this session.');
    if (params.cwd && params.cwd !== row.thread.cwd) throw new Error('Open a new Cowork session to change its folder.');
    if (!Array.isArray(params.input) || !params.input.length || params.input.some(item => item.type !== 'text' || typeof item.text !== 'string'))
      throw new Error('Cowork currently accepts text and files in its selected folder. Put attachments in that folder and reference them in your message.');
    const text = params.input.map(item => item.text).join('\n');
    if (!text.trim()) throw new Error('Enter a Cowork task.');
    const chosen = await this.provider(params.model || row.model);
    const permission = params.codeDesktop?.permissionMode || params.codeDesktop?.workflowTurn?.permission;
    if (permission === 'bypass' || params.sandboxPolicy?.type === 'dangerFullAccess') throw new Error('Cowork VM requires tool approvals; bypass mode is not enabled.');
    const permissionMode = permission === 'plan' || params.collaborationMode?.mode === 'plan' || params.sandboxPolicy?.type === 'readOnly' ? 'plan' : permission === 'acceptEdits' ? 'acceptEdits' : 'default';
    const turn = { id: randomUUID(), items: [], status: 'inProgress', error: null, startedAt: now(), completedAt: null };
    row.thread.turns.push(turn); row.thread.updatedAt = now(); row.thread.preview ||= text.slice(0, 160); row.model = params.model || row.model;
    const live = { row, turn, streams: new Map(), cancelled: false, permissionMode, outputs: outputSnapshot(row.thread.cwd) };
    this.live.set(id, live); this.save(row);
    this.note('turn/started', id, { turn });
    this.item(live, { id: randomUUID(), type: 'userMessage', content: clone(params.input) }, true);
    setImmediate(() => void this.run(live, chosen, text).catch(error => { if (this.live.get(id) === live) this.finish(id, live.cancelled ? 'interrupted' : 'failed', error.message); }));
    return { turn: clone(turn) };
  }
  note(method, threadId, params) { this.emit({ kind: 'notification', method, params: clone({ threadId, ...params }) }); }
  item(live, item, completed = false) {
    const index = live.turn.items.findIndex(entry => entry.id === item.id);
    if (index < 0) live.turn.items.push(item); else live.turn.items[index] = item;
    this.note(index < 0 ? 'item/started' : completed ? 'item/completed' : 'item/started', live.row.thread.id, { turnId: live.turn.id, item });
    if (index < 0 && completed) this.note('item/completed', live.row.thread.id, { turnId: live.turn.id, item });
  }
  async run(live, provider, text) {
    const { row } = live, sessionId = row.thread.id;
    if (live.cancelled || this.live.get(sessionId) !== live) return;
    // #39: a session started before the check is refused here in the app's language (the worker's own check is English).
    const refused = await this.mountRefusal(row.thread.cwd, { userData: this.dataDir });
    if (refused) throw new Error(t(refused.text, refused.values));
    if (live.cancelled || this.live.get(sessionId) !== live) return;
    await this.host.request('open', { runtime: { dataDir: this.dataDir, ...this.runtime }, sessionId, turnId: live.turn.id, sdkSessionId: row.sdkSessionId,
      resume: row.sdkStarted, cwd: row.thread.cwd, provider, permissionMode: live.permissionMode,
      instructions: `${row.instructions}\nWork in the selected folder mounted as your current directory. Save deliverables in ./outputs. Use the available tools to complete the task. Do not claim to have created files unless you actually wrote them.` }, 180_000);
    if (live.cancelled || this.live.get(sessionId) !== live) { await this.host.request('close', { sessionId, turnId: live.turn.id }); return; }
    await this.host.request('send', { sessionId, turnId: live.turn.id, sdkSessionId: row.sdkSessionId, text, messageId: live.turn.items[0].id });
  }
  observe(event) {
    if (event.event === 'status') { this.emit({ kind: 'cowork-runtime', ...event }); return; }
    if (event.event === 'disconnected') { for (const id of [...this.live.keys()]) this.finish(id, 'failed', event.error); return; }
    if (event.event === 'approval-cancel') { this.approvals.get(event.id)?.abort(); return; }
    const live = this.live.get(event.sessionId);
    if (!live) return;
    if (event.turnId && event.turnId !== live.turn.id) return;
    if (event.event === 'approval') { void this.handleApproval(live, event); return; }
    if (event.event === 'failure' || event.event === 'exit') {
      this.finish(event.sessionId, live.cancelled ? 'interrupted' : 'failed', event.error || 'Cowork SDK exited before returning a result.'); return;
    }
    if (event.event !== 'message') return;
    try { this.message(live, event.record); }
    catch (error) { this.finish(event.sessionId, 'failed', error.message); }
  }
  message(live, record) {
    const { row, turn } = live, id = row.thread.id;
    const hostText = text => String(text).replaceAll(`${guestWorkdir(id)}/`, row.thread.cwd.replace(/\/$/, '') + '/').replaceAll(`/sessions/${id}/mnt/work/`, row.thread.cwd.replace(/\/$/, '') + '/');
    if (record.type === 'system' && record.subtype === 'init') {
      if (record.session_id !== row.sdkSessionId) throw new Error('Cowork SDK returned a different session identity.');
      row.sdkStarted = true; this.save(row);
    }
    // Nested agent output remains in its tool result, not the parent's reply.
    if (record.parent_tool_use_id) return;
    if (record.type === 'stream_event') {
      const event = record.event;
      if (event.type === 'message_start') { live.messageId = event.message.id; live.streams.clear(); }
      if (event.type === 'content_block_start') {
        const block = event.content_block, itemId = `${live.messageId}:${event.index}`;
        if (block.type === 'text') { const item = { id: itemId, type: 'agentMessage', text: block.text || '', phase: 'commentary' }; live.streams.set(event.index, item); this.item(live, item); }
      }
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        const item = live.streams.get(event.index);
        if (item) { item.text += event.delta.text; this.note('item/agentMessage/delta', id, { turnId: turn.id, itemId: item.id, delta: event.delta.text }); }
      }
    }
    if (record.type === 'assistant') {
      for (const [index, block] of (record.message?.content || []).entries()) {
        if (block.type === 'text') this.item(live, { id: `${record.message.id}:${index}`, type: 'agentMessage', text: hostText(block.text), phase: 'commentary' }, true);
        if (block.type === 'thinking') this.item(live, { id: `${record.message.id}:${index}`, type: 'reasoning', summary: [], content: [block.thinking] }, true);
        if (block.type === 'tool_use') {
          this.item(live, { id: block.id, type: 'dynamicToolCall', namespace: null, tool: block.name,
            arguments: block.input, status: 'inProgress', contentItems: null, success: null, durationMs: null });
          if (block.name === 'TodoWrite' && Array.isArray(block.input?.todos)) {
            this.note('turn/plan/updated', id, { turnId: turn.id, explanation: null,
              plan: block.input.todos.filter(todo => typeof todo.content === 'string').map(todo => ({ step: todo.content,
                status: todo.status === 'completed' ? 'completed' : todo.status === 'in_progress' ? 'inProgress' : 'pending' })) });
          }
        }
      }
      this.save(row);
    }
    if (record.type === 'user') for (const block of record.message?.content || []) {
      if (block.type !== 'tool_result') continue;
      const item = turn.items.find(item => item.id === block.tool_use_id);
      if (item) {
        const text = typeof block.content === 'string' ? block.content : (block.content || []).filter(part => part.type === 'text').map(part => part.text).join('\n');
        this.item(live, { ...item, status: block.is_error ? 'failed' : 'completed', success: !block.is_error, contentItems: [{ type: 'inputText', text }] }, true);
      }
    }
    if (record.type === 'result') {
      if (record.result && !turn.items.some(item => item.type === 'agentMessage')) this.item(live, { id: randomUUID(), type: 'agentMessage', text: hostText(record.result), phase: 'final_answer' }, true);
      const last = turn.items.findLast(item => item.type === 'agentMessage');
      if (last) this.item(live, { ...last, phase: 'final_answer' }, true);
      this.finish(id, record.is_error || record.subtype !== 'success' ? 'failed' : 'completed', record.is_error ? record.errors?.join('; ') || record.result || 'Cowork task failed.' : undefined);
    }
  }
  async handleApproval(live, event) {
    const controller = new AbortController(); this.approvals.set(event.id, controller);
    const { request } = event;
    let response = { behavior: 'deny', message: 'Permission declined.' };
    // Bugcheck #35: an approval dependency that fails (the core's client can't start, is shutting down or is gone) is a
    // decline, not silence: the runtime still gets its deny and the turn goes on instead of waiting forever.
    const ask = async (...args) => { try { return await this.approval(...args); } catch { return null; } };
    try {
      const questions = request.tool_name === 'AskUserQuestion' && Array.isArray(request.input?.questions) ? request.input.questions : null;
      if (questions?.length) {
        const result = await ask('item/tool/requestUserInput', { threadId: live.row.thread.id, turnId: live.turn.id, itemId: request.tool_use_id,
          questions: questions.map((question, index) => ({ id: String(index), header: question.header || 'Cowork', question: question.question,
            options: question.options || [], multiSelect: question.multiSelect === true, isOther: true, isSecret: false })) }, { signal: controller.signal });
        if (result?.answers && !controller.signal.aborted && questions.every((_question, index) => result.answers[String(index)]?.answers?.length)) {
          response = { behavior: 'allow', updatedInput: { ...request.input, answers: Object.fromEntries(questions.map((question, index) => [question.question, result.answers[String(index)].answers.join(', ')])) } };
        }
      } else {
        const result = await ask('item/commandExecution/requestApproval', {
        threadId: live.row.thread.id, turnId: live.turn.id, itemId: request.tool_use_id,
        command: `${request.tool_name}\n${JSON.stringify(request.input, null, 2)}`, cwd: live.row.thread.cwd,
        reason: request.description || request.decision_reason || 'Cowork requests permission to use this tool.',
        availableDecisions: ['accept', 'decline'],
      }, { signal: controller.signal });
      if (!controller.signal.aborted && result?.decision === 'accept') response = { behavior: 'allow', updatedInput: request.input };
      }
      if (this.live.get(live.row.thread.id) !== live) response = { behavior: 'deny', message: 'The Cowork turn ended.' };
      await this.host.request('approval', { id: event.id, response });
    } catch { /* A worker exit already fails the owning turn. */ }
    finally { this.approvals.delete(event.id); }
  }
  finish(id, status, message) {
    const live = this.live.get(id); if (!live) return;
    this.live.delete(id);
    for (const [key, controller] of this.approvals) if (key.startsWith(`${id}:`)) { controller.abort(); this.approvals.delete(key); }
    const { row, turn } = live;
    if (status === 'completed') {
      const deliverables = changedOutputs(row.thread.cwd, live.outputs);
      // Bugcheck #42: files of ./outputs that were there when the turn started and are gone now (renamed or deleted) leave
      // the Outputs list (cowork-outputs-model.mjs). They ride on the turn's `present` item, or, with nothing new to
      // present, on its last reply, which the transcript shows as before.
      const outputsRemoved = removedOutputs(row.thread.cwd, live.outputs);
      if (deliverables.length) this.item(live, { id: randomUUID(), type: 'dynamicToolCall', tool: 'present', namespace: null,
        arguments: {}, status: 'completed', success: true, contentItems: [], durationMs: null,
        codeDesktop: { deliverables, ...(outputsRemoved.length ? { outputsRemoved } : {}) } }, true);
      else if (outputsRemoved.length) {
        const reply = turn.items.findLast(item => item.type === 'agentMessage');
        if (reply) this.item(live, { ...reply, codeDesktop: { ...reply.codeDesktop, outputsRemoved } }, true);
      }
    }
    for (const item of turn.items) if (item.status === 'inProgress') this.item(live, { ...item, status: 'failed', success: false }, true);
    turn.status = status; turn.completedAt = now(); turn.error = message ? { message } : null;
    row.thread.updatedAt = now(); this.save(row); this.note('turn/completed', id, { turn });
    void this.host.request('close', { sessionId: id, turnId: turn.id }, 5000).catch(() => {});
  }
  async stop() { for (const id of [...this.live.keys()]) this.finish(id, 'interrupted'); await this.host.stop(); }
}
