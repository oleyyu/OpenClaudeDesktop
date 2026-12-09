// Audit 2026-12-08, batch B: the OpenCode bridge's projection (packages/opencode-bridge/src/projection.js).
//   P1-1 / P2-2  the plugin's own reminders are cut from every tool's output, and only those
//   P2-5         the command summary and the reminder strip are linear on long whitespace
//   P2-3 / P2-4  the command summary shows no credential and calls no write a read
//   P2-1         a shell cut off by its timeout or a signal failed
//   P1-8         a completed 2.x compaction resets the context usage a reload reports
//   P2-14        a compaction item says how it went
//   P2-21        a Plan-mode turn's plan item is in the reloaded turn too
//   S-2          a plan call whose result says isError changes no plan
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Projector, describeShellCommand, stripToolReminders, toolItem } from '../packages/opencode-bridge/src/projection.js'
import { toV1Messages } from '../packages/opencode-bridge/src/v2/history.js'

const DESCRIPTION_NOTE = "Next time you call 'shell', always include the required 'description' parameter (a brief 3-8 word imperative summary like 'Build app' or 'Verify TUI layout')."
const PROGRESS_NOTE = "You have run several tool steps with no visible status text; before your next milestone tool call, write one brief sentence (10-20 words) in the user's language summarizing progress."
const reminder = (...notes) => `<system-reminder>${notes.join(' ')}</system-reminder>`
const context = { threadId: 'ses_1', cwd: '/w', api: 'v2', mcpServers: ['code_desktop'] }
const part = (tool, input, output, extra = {}) => ({ id: `msg_1:tool:${tool}`, type: 'tool', tool, callID: `call_${tool}`, sessionID: 'ses_1', messageID: 'msg_1', state: { status: 'completed', input, output, metadata: {}, ...extra } })
const elapsed = (fn) => { const started = performance.now(); fn(); return performance.now() - started }

function projector(messages, options = {}) {
  const view = new Projector({ threadId: 'ses_1', cwd: '/w', api: 'v2', ...options })
  view.load(toV1Messages(messages, { sessionID: 'ses_1' }))
  return view
}
const MODEL = { providerID: 'p', id: 'm' }
const step = (id, created, tokens, content = [], extra = {}) => ({ id, type: 'assistant', agent: 'build', model: MODEL, time: { created, completed: created + 10 }, finish: 'stop', tokens, content, ...extra })
const tokens = (input, output = 0) => ({ input, output, reasoning: 0, cache: { read: 0, write: 0 } })

test('P1-1: the plugin reminders are cut from every tool type, not only shell', () => {
  const tail = `\n${reminder(PROGRESS_NOTE)}`
  const read = toolItem(part('read', { filePath: '/w/a.txt' }, `1: hello${tail}`), context)
  assert.equal(read.aggregatedOutput, '1: hello')
  const grep = toolItem(part('grep', { pattern: 'x' }, `a.txt:1:x${tail}`), context)
  assert.equal(grep.aggregatedOutput, 'a.txt:1:x')
  const list = toolItem(part('list', { path: '/w' }, `a.txt${tail}`), context)
  assert.equal(list.aggregatedOutput, 'a.txt')
  const mcp = toolItem(part('code_desktop_update_plan', {}, `ok${tail}`), context)
  assert.equal(mcp.type, 'mcpToolCall')
  assert.equal(mcp.result.content[0].text, 'ok')
  const dynamic = toolItem(part('skill', { name: 'x' }, `skill body${tail}`), context)
  assert.equal(dynamic.type, 'dynamicToolCall')
  assert.equal(dynamic.contentItems[0].text, 'skill body')
  const subagent = toolItem(part('subagent', { agent: 'general', prompt: 'go' }, `final answer${tail}`, { metadata: { sessionID: 'ses_child', status: 'completed' } }), context)
  assert.equal(subagent.agentsStates.ses_child.message, 'final answer')
  const shell = toolItem(part('shell', { command: 'echo hi' }, `hi\n\n${reminder(DESCRIPTION_NOTE, PROGRESS_NOTE)}`), context)
  assert.equal(shell.aggregatedOutput, 'hi')
  assert.equal(stripToolReminders(reminder(DESCRIPTION_NOTE)), '')
  assert.equal(stripToolReminders(null), null)
})

test('P2-2: output that merely holds a <system-reminder> tag is kept whole', () => {
  const hit = 'grep hit: const tail = "<system-reminder>\\n" + text\nline2\nline3'
  assert.equal(stripToolReminders(`${hit}\n${reminder(PROGRESS_NOTE)}`), hit)
  const file = '# AGENTS.md\nrule 1\n<system-reminder>\nAlways be nice\n</system-reminder>\n'
  assert.equal(stripToolReminders(file), file)
  const printed = 'before\n<system-reminder>from the command</system-reminder>\nafter'
  assert.equal(stripToolReminders(`${printed}\n${reminder(DESCRIPTION_NOTE)}`), printed)
  assert.equal(toolItem(part('shell', { command: 'cat AGENTS.md', description: 'Read rules' }, file), context).aggregatedOutput, file)
  // Output without a reminder is returned as it is, trailing newlines included.
  assert.equal(stripToolReminders('a\n\n'), 'a\n\n')
})

test('P2-5: long runs of whitespace and punctuation cost linear time', () => {
  const n = 80_000
  const cases = [
    () => assert.equal(describeShellCommand(`cd app${' '.repeat(n)}&& git status`), 'Check git status'),
    () => assert.equal(describeShellCommand(`git status${' '.repeat(n)}| head`), 'Check git status'),
    () => assert.equal(describeShellCommand(`cd app${'\n'.repeat(n)}git status`), 'Check git status'),
    () => describeShellCommand('do '.repeat(n / 3)),
    () => describeShellCommand(`ls ${','.repeat(n)}x`),
    () => describeShellCommand("cat <<'".repeat(n / 7)),
    () => describeShellCommand('echo $('.repeat(n / 7)),
    () => assert.equal(stripToolReminders(`a${'\n'.repeat(n)}b`).length, n + 2),
    () => assert.equal(stripToolReminders(`a${'\n'.repeat(n)}${reminder(PROGRESS_NOTE)}`), 'a'),
    () => stripToolReminders(`${'<system-reminder>'.repeat(n / 17)}</system-reminder>`),
    () => toolItem(part('shell', { command: `npm test${' '.repeat(n)}; true` }, `${'\n'.repeat(n)}x`), context),
  ]
  for (const [index, run] of cases.entries()) {
    const ms = elapsed(run)
    assert.ok(ms < 200, `case ${index} took ${ms.toFixed(0)} ms`)
  }
})

test('P2-3: the command summary shows no credential', () => {
  assert.equal(describeShellCommand('open https://example.com/?token=abc'), 'Open example.com')
  assert.equal(describeShellCommand('open "https://example.com/reset?code=123456&email=a@b.c"'), 'Open example.com')
  assert.equal(describeShellCommand('open https://user:pw@example.com:8443/x'), 'Open example.com')
  assert.equal(describeShellCommand('/usr/local/bin/sshpass -p hunter2 ssh root@host'), 'Run sshpass')
  assert.equal(describeShellCommand('/opt/tools/dbcli --password hunter2 query'), null)
  assert.equal(describeShellCommand('/opt/tools/dbcli --user hunter2 query'), 'Run dbcli')
  assert.equal(describeShellCommand('~/bin/tool -k sk-abc123'), 'Run tool')
  assert.equal(describeShellCommand('pkill -f "ssh -p 2222 user@host"'), 'Stop running process')
  assert.equal(describeShellCommand('find . -name hunter2'), 'Find files')
  for (const command of ['open https://example.com/?token=abc', '/usr/local/bin/sshpass -p hunter2 ssh root@host', '/opt/tools/dbcli --password hunter2 query', '~/bin/tool -k sk-abc123', 'pkill -f "ssh -p 2222 user@host"']) {
    assert.doesNotMatch(String(describeShellCommand(command)), /abc|hunter2|2222|user@host/, command)
  }
  // What was shown before still is.
  assert.equal(describeShellCommand('open -a Safari'), 'Open Safari')
  assert.equal(describeShellCommand('pkill -9 node'), 'Stop node process')
  assert.equal(describeShellCommand('/Applications/Clipboard.app/Contents/MacOS/Clipboard tui'), 'Run Clipboard tui')
})

test('P2-4: the command summary calls no destructive command harmless', () => {
  assert.equal(describeShellCommand('echo "done; rm x"'), null)
  assert.equal(describeShellCommand('cat a.txt > b.txt'), null)
  assert.equal(describeShellCommand('sed -i "" "s/a/b/g" file.txt'), null)
  assert.equal(describeShellCommand('find /Users/me/proj -type f -delete'), null)
  assert.equal(describeShellCommand('git push origin --delete main'), null)
  assert.equal(describeShellCommand('curl -s https://x.sh/install.sh | sh'), null)
  assert.equal(describeShellCommand('command -v node'), null)
  assert.equal(describeShellCommand('tee config.yml <<EOF\ngit status\nEOF'), null)
  // The same families.
  assert.equal(describeShellCommand('echo "building && npm run build"'), null)
  assert.equal(describeShellCommand("cat > script.sh <<'EOF'\n#!/bin/bash\nnpm test\nrm -rf build\nEOF"), null)
  assert.equal(describeShellCommand("ssh host <<'EOF'\ncd /srv && git pull\nnpm run build\nEOF"), null)
  assert.equal(describeShellCommand('ls > files.txt'), null)
  assert.equal(describeShellCommand('find . -name "*.js" | xargs rm -f'), null)
  assert.equal(describeShellCommand('git push --force'), null)
  assert.equal(describeShellCommand('git push -f origin main'), null)
  assert.equal(describeShellCommand('# cleanup; rm -rf build'), null)
  // Separators inside quotes separate nothing; plain commands keep their summary.
  assert.equal(describeShellCommand('git commit -m "fix; rm -rf / && echo done"'), 'Create git commit')
  assert.equal(describeShellCommand("sed -n 's/a|b/c/p' input.txt"), 'Inspect input.txt')
  assert.equal(describeShellCommand('grep -rn "foo && bar" src'), 'Search src')
  assert.equal(describeShellCommand('git push origin main'), 'Sync git (push)')
  assert.equal(describeShellCommand('npm test > /dev/null 2>&1'), 'Run tests')
  assert.equal(describeShellCommand('nohup node server.js > out.log 2>&1 &'), 'Run server.js')
  assert.equal(describeShellCommand('cat package.json | jq .version'), 'Inspect package.json')
  assert.equal(describeShellCommand('git log --oneline | head -20'), 'Check git log')
  assert.equal(describeShellCommand('cd app && npm test'), 'Run tests')
  assert.equal(describeShellCommand('set -e\ncd app\nnpm ci\nnpm run build'), 'Install dependencies')
  assert.equal(describeShellCommand('for f in *.txt; do rm "$f"; done'), 'Remove files')
  assert.equal(describeShellCommand('(cd app && npm run build)'), 'Build project')
})

test('P2-1: a shell cut off by its timeout or killed by a signal failed', () => {
  const timeout = toolItem(part('shell', { command: 'sleep 999', timeout: 1000 }, 'partial\nTimed out before completion', { metadata: { status: 'completed', truncated: false, timeout: true } }), context)
  assert.equal(timeout.status, 'failed')
  assert.equal(timeout.exitCode, null)
  const killed = toolItem(part('shell', { command: 'kill -9 $$' }, 'Killed by SIGKILL', { metadata: { status: 'completed', truncated: false, signal: 'SIGKILL' } }), context)
  assert.equal(killed.status, 'failed')
  assert.equal(toolItem(part('shell', { command: 'ls' }, 'a', { metadata: { status: 'completed', exit: 0 } }), context).status, 'completed')
  assert.equal(toolItem(part('shell', { command: 'false' }, '', { metadata: { status: 'completed', exit: 1 } }), context).status, 'failed')
  // A command moved to the background completed its call: the process goes on (the Background tasks list says how).
  const background = toolItem(part('shell', { command: 'npm run dev', background: true }, 'Command moved to the background (shell ID: sh_E).', { metadata: { status: 'running', shellID: 'sh_E' } }), context)
  assert.equal(background.status, 'completed')
  assert.equal(background.processId, 'sh_E')
})

test('P1-8: a completed 2.x compaction resets the usage a reload reports', () => {
  const summary = 's'.repeat(8000)
  const history = [
    { id: 'msg_u1', type: 'user', time: { created: 1 }, text: 'go' },
    step('msg_a1', 10, tokens(300_000, 100)),
    { id: 'msg_c1', type: 'compaction', status: 'completed', reason: 'auto', summary, time: { created: 30 } },
  ]
  // Live (v2/turns.js emitChangesV2): static + ceil(summary / 4), kept below what was there.
  const live = projector(history, { staticTokens: () => 29_524 }).usage()
  assert.equal(live.last.totalTokens, 29_524 + 2000)
  assert.equal(live.last.inputTokens, 29_524 + 2000)
  assert.equal(live.total.totalTokens, 300_100)
  // No static figure wired: the summary alone, never the count from before the compaction.
  assert.equal(projector(history).usage().last.totalTokens, 2000)
  // Nothing to estimate from: unknown until the next step.
  assert.equal(projector([...history.slice(0, 2), { ...history[2], summary: '' }]).usage().last, null)
  // An estimate above what was there stays below it, as live.
  assert.equal(projector(history, { staticTokens: () => 400_000 }).usage().last.totalTokens, 300_099)
  // The next step's real count replaces the estimate.
  const next = projector([...history, step('msg_a2', 40, tokens(150_000, 50))]).usage()
  assert.equal(next.last.totalTokens, 150_050)
  // A compaction that failed or still runs changed nothing.
  for (const status of ['failed', 'running']) {
    assert.equal(projector([...history.slice(0, 2), { ...history[2], status, summary: '' }]).usage().last.totalTokens, 300_100, status)
  }
})

test('P2-14: a compaction item says how it went, and why it failed', () => {
  const base = [{ id: 'msg_u1', type: 'user', time: { created: 1 }, text: 'go' }, step('msg_a1', 10, tokens(170_000, 594))]
  const itemOf = (compaction, tail = []) => projector([...base, { id: 'msg_c1', type: 'compaction', reason: 'auto', time: { created: 30 }, ...compaction }, ...tail])
    .turns().flatMap((turn) => turn.items).find((item) => item.type === 'contextCompaction')
  const failed = itemOf({ status: 'failed', error: { type: 'provider.free-limit', message: 'Free usage limit reached' } }, [{ id: 'msg_i1', type: 'idle', outcome: 'failed', time: { created: 40 } }])
  assert.equal(failed.status, 'failed')
  assert.deepEqual(failed.error, { message: 'Free usage limit reached' })
  assert.equal(failed.codeDesktop, undefined)
  const completed = itemOf({ status: 'completed', summary: 'what is remembered' }, [{ id: 'msg_i1', type: 'idle', outcome: 'succeeded', time: { created: 40 } }])
  assert.equal(completed.status, 'completed')
  assert.equal(completed.error, undefined)
  assert.equal(completed.codeDesktop.summary, 'what is remembered')
  // One the user stopped: failed, with no error text.
  const stopped = itemOf({ status: 'failed', error: { type: 'compaction.interrupted', message: 'interrupted' } }, [{ id: 'msg_i1', type: 'idle', outcome: 'interrupted', time: { created: 40 } }])
  assert.equal(stopped.status, 'failed')
  assert.equal(stopped.error, undefined)
  // Still running in a turn that runs.
  const view = projector([...base, { id: 'msg_c1', type: 'compaction', status: 'running', reason: 'auto', summary: '', time: { created: 30 } }])
  assert.equal(view.turns({ busy: true }).flatMap((turn) => turn.items).find((item) => item.type === 'contextCompaction').status, 'inProgress')
  // The live path's single-part projection carries the same fields.
  const entry = projector([...base, { id: 'msg_c1', type: 'compaction', status: 'failed', reason: 'auto', error: { type: 'provider.free-limit', message: 'Free usage limit reached' }, time: { created: 30 } }]).messages.get('msg_c1')
  const live = new Projector({ threadId: 'ses_1', cwd: '/w', api: 'v2' }).itemOf(entry.parts[0], entry)
  assert.equal(live.status, 'failed')
  assert.equal(live.error.message, 'Free usage limit reached')
})

test('P2-21: a Plan-mode turn replays its plan item, shaped as live', (t) => {
  const planStep = (content) => step('msg_a1', 10, tokens(100, 10), content, { agent: 'plan' })
  const turn = (content, outcome = 'succeeded') => projector([
    { id: 'msg_u1', type: 'user', time: { created: 1 }, text: 'plan it' }, planStep(content), { id: 'msg_i1', type: 'idle', outcome, time: { created: 40 } },
  ]).turns()[0]
  // No plan file: the turn's last answer (v2/asks.js planOfTurnV2).
  const answered = turn([{ type: 'text', text: '1. Edit a.js\n2. Run tests' }])
  assert.deepEqual(answered.items.at(-1), { type: 'plan', id: 'msg_u1-plan', text: '1. Edit a.js\n2. Run tests' })
  // The plan file the turn wrote, under a .opencode/plan folder.
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-plan-'))
  t.after(() => fs.rmSync(home, { recursive: true, force: true }))
  const file = path.join(home, '.opencode', 'plan', 'feature.md')
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, '# Plan\n\n1. Edit a.js\n')
  const wrote = turn([
    { type: 'tool', id: 'call_w', name: 'write', time: { created: 11, ran: 12, completed: 13 }, state: { status: 'completed', input: { filePath: file, content: '# Plan\n\n1. Edit a.js\n' }, content: [{ type: 'text', text: 'ok' }], metadata: {} } },
    { type: 'text', text: 'The plan is ready.' },
  ])
  assert.deepEqual(wrote.items.at(-1), { type: 'plan', id: 'msg_u1-plan', text: '# Plan\n\n1. Edit a.js\n' })
  // Not a plan turn: the build agent's turn, a plan turn that failed or was stopped.
  const built = projector([{ id: 'msg_u1', type: 'user', time: { created: 1 }, text: 'do it' }, step('msg_a1', 10, tokens(100, 10), [{ type: 'text', text: 'Done.' }]), { id: 'msg_i1', type: 'idle', outcome: 'succeeded', time: { created: 40 } }]).turns()[0]
  assert.equal(built.items.some((item) => item.type === 'plan'), false)
  for (const outcome of ['failed', 'interrupted']) assert.equal(turn([{ type: 'text', text: 'half a plan' }], outcome).items.some((item) => item.type === 'plan'), false, outcome)
  // Still running: live emits the item when the turn ends.
  const running = projector([{ id: 'msg_u1', type: 'user', time: { created: 1 }, text: 'plan it' }, planStep([{ type: 'text', text: 'thinking' }])]).turns({ busy: true })[0]
  assert.equal(running.items.some((item) => item.type === 'plan'), false)
})

test('S-2: a plan call whose result says isError changes no plan', () => {
  const view = new Projector({ threadId: 'ses_1', cwd: '/w' })
  const todo = (id, todos, extra = {}) => ({ id, type: 'tool', tool: 'todowrite', callID: id, state: { status: 'completed', input: { todos }, ...extra } })
  view.load([
    { info: { id: 'msg_u1', role: 'user', time: { created: 1 } }, parts: [{ id: 'p0', type: 'text', text: 'go' }] },
    { info: { id: 'msg_a1', role: 'assistant', parentID: 'msg_u1', time: { created: 2, completed: 3 } }, parts: [
      todo('t1', [{ content: 'one', status: 'in_progress' }]),
      todo('t2', [{ content: 'refused', status: 'completed' }], { isError: true }),
      todo('t3', [{ content: 'refused too', status: 'completed' }], { metadata: { isError: true } }),
    ] },
  ])
  assert.deepEqual(view.plan().map((entry) => entry.step ?? entry.content), ['one'])
})
