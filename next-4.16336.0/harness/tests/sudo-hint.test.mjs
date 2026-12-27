// The run_sudo nudge (sudo-hint.js): a shell command that failed for lack of permissions tells the model, as a
// model-only context, that run_sudo can retry it — only while that tool is listed.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RUN_SUDO_TOOL, SUDO_HINT_SOURCE, SUDO_HINT_TEXT, failedShellText, installSudoHint, needsRoot } from '../packages/codex-app-server/src/sudo-hint.js'
import { workflowNoticeText } from '../packages/codex-app-server/src/projection.js'

const errorResult = (text) => ({ isError: true, error: { message: text, info: { code: 'BASH_COMMAND_EXIT' } }, content: [{ type: 'text', text }] })
const denied = errorResult('[stderr]\nmkdir: /usr/local/share/foo: Permission denied\n[exit code: 1]')

test('recognizes output that says the command needed root', () => {
  for (const text of [
    'mkdir: /usr/local/share/foo: Permission denied',
    "npm ERR! Error: EACCES: permission denied, mkdir '/usr/local/lib/node_modules/x'",
    'pmset: Must be run as root',
    'E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\nE: Unable to acquire the dpkg frontend lock, are you root?',
    'This operation requires root privileges.',
    'sudo: a terminal is required to read the password; either use the -S option to read from standard input or configure an askpass helper',
    'sudo: a password is required',
    'Error: insufficient privileges',
  ]) assert.equal(needsRoot(text), true, text)
})

test('leaves other failures alone', () => {
  for (const text of [
    'ls: /Users/me/Library/Mail: Operation not permitted',
    'git@github.com: Permission denied (publickey).',
    'npm ERR! missing script: build',
    'mkdir: /tmp/x: Permission denied\n[sandbox: file access limited under workspace-write mode]',
    '',
  ]) assert.equal(needsRoot(text), false, text)
  assert.equal(needsRoot(undefined), false)
})

test('reads the failed run of a foreground shell call only', () => {
  assert.match(failedShellText('bash', { command: 'mkdir /usr/local/share/foo' }, denied), /Permission denied/)
  // A nonzero exit the exit classifier kept as a completed run.
  assert.match(failedShellText('bash', {}, { value: { kind: 'foreground', exitCode: 1, stdout: '', stderr: 'Permission denied' } }), /Permission denied/)
  assert.equal(failedShellText('bash', {}, { value: { kind: 'foreground', exitCode: 0, stdout: 'Permission denied' } }), null)
  assert.equal(failedShellText('bash', {}, { value: { kind: 'foreground', exitCode: 1, stderr: 'Permission denied', sandbox: { denied: true } } }), null)
  assert.equal(failedShellText('bash', {}, { value: { kind: 'promoted', jobId: 'bash-1' } }), null)
  assert.equal(failedShellText('bash', { run_in_background: true }, denied), null)
  assert.equal(failedShellText('read', {}, denied), null)
  // The tool's own failure (no exit marker), e.g. a schema error.
  assert.equal(failedShellText('bash', {}, errorResult('Permission denied: invalid arguments')), null)
  assert.equal(failedShellText('bash', {}, errorResult('Permission denied\n[exit code: 0]')), null)
})

function harness(toolNames) {
  const handlers = []
  const ctx = { on: (event, handler) => { if (event === 'tools/execute') handlers.push(handler) }, get: () => null }
  installSudoHint(ctx, { toolNames: () => toolNames })
  assert.equal(handlers.length, 1)
  return (exec, result) => handlers[0](exec, async () => result)
}
const exec = (command, agent = undefined) => ({ name: 'bash', arguments: JSON.stringify({ command, description: 'x' }), agent })

test('adds the model-only note while run_sudo is listed', async () => {
  const run = harness(['bash', RUN_SUDO_TOOL])
  const out = await run(exec('mkdir /usr/local/share/foo'), denied)
  assert.deepEqual(out.content, denied.content, 'the command output the user sees is unchanged')
  assert.equal(out.isError, true)
  assert.equal(out.additionalContexts.length, 1)
  const [note] = out.additionalContexts
  assert.equal(note.role, 'user')
  assert.equal(note.source.kind, SUDO_HINT_SOURCE)
  assert.equal(note.content[0].text, SUDO_HINT_TEXT)
  assert.match(SUDO_HINT_TEXT, /run_sudo/)
  // The projection shows non-user contexts only when they carry a workflow notification.
  assert.equal(workflowNoticeText(SUDO_HINT_TEXT), null)
})

test('says nothing while the setting is off (run_sudo not listed)', async () => {
  const run = harness(['bash'])
  assert.equal(await run(exec('mkdir /usr/local/share/foo'), denied), denied)
})

test('keeps contexts already on the result and tells each agent once per command', async () => {
  const run = harness([RUN_SUDO_TOOL])
  const other = { role: 'user', content: [{ type: 'text', text: 'earlier' }], source: { kind: 'hooks-codex' } }
  const agent = {}
  const first = await run(exec('mkdir /usr/local/share/foo', agent), { ...denied, additionalContexts: [other] })
  assert.equal(first.additionalContexts.length, 2)
  assert.equal(first.additionalContexts[0], other)
  const again = await run(exec('mkdir /usr/local/share/foo', agent), denied)
  assert.equal(again.additionalContexts, undefined)
  const otherCommand = await run(exec('mkdir /usr/local/share/bar', agent), denied)
  assert.equal(otherCommand.additionalContexts.length, 1)
  const otherAgent = await run(exec('mkdir /usr/local/share/foo', {}), denied)
  assert.equal(otherAgent.additionalContexts.length, 1)
})

test('never breaks a result it cannot read', async () => {
  const run = harness([RUN_SUDO_TOOL])
  assert.equal(await run({ name: 'bash', arguments: '{not json' }, null), null)
  const ok = { value: { kind: 'foreground', exitCode: 0, stdout: 'fine' } }
  assert.equal(await run(exec('ls'), ok), ok)
})
