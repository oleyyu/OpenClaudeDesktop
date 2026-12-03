// Round 5 cross-area fixes in the bridges (unit level; no real agent, temp folders only).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { preExecuteDecision, childDecision, SESSION_STATE_TOOLS } from '../packages/codex-app-server/src/approval.js'
import { capabilitiesFor, reviewArguments, reviewLabel } from '../packages/opencode-bridge/src/index.js'

const tempHome = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cd-cross-r5-'))

test('DeepSeek Ask mode: create_goal and update_goal are goal bookkeeping, never an approval card', async () => {
  const permission = { approvalPolicy: 'untrusted', sandbox: 'workspace-write', writableRoots: [] }
  for (const toolName of ['create_goal', 'update_goal', 'get_goal']) {
    assert.equal(await preExecuteDecision({ permission, toolName, args: {}, cwd: '/tmp' }), 'next', toolName)
    assert.equal(childDecision({ rootPolicy: 'untrusted', toolName }), 'next', toolName)
  }
  assert.ok(SESSION_STATE_TOOLS.has('update_goal'))
  assert.equal(await preExecuteDecision({ permission, toolName: 'bash', args: { command: 'rm -rf x' }, cwd: '/tmp' }), 'ask')
})

test('OpenCode review: a pull request number or URL is the review command’s argument', () => {
  assert.ok(capabilitiesFor({ id: 'opencode' }).reviewTargets.includes('pullRequest'))
  assert.equal(reviewArguments({ type: 'pullRequest', pullRequest: '42' }), '42')
  assert.equal(reviewLabel({ type: 'pullRequest', pullRequest: '42' }), 'Pull request #42')
  assert.equal(reviewLabel({ type: 'pullRequest', pullRequest: 'https://github.com/o/r/pull/7/files' }), 'Pull request #7')
  assert.equal(reviewArguments({ type: 'uncommittedChanges' }), '')
  assert.equal(reviewLabel({ type: 'commit', sha: 'abcdef1234567890' }), 'Commit abcdef123456')
})

test('OpenCode commands: the user’s own command file is theirs (or the repository’s), an MCP prompt its connector’s, built-ins the core’s', async () => {
  const { Bridge } = await import('../packages/opencode-bridge/src/index.js')
  const { FLAVORS } = await import('../packages/opencode-bridge/src/flavor.js')
  const home = tempHome()
  const project = path.join(home, 'work', 'app')
  fs.mkdirSync(path.join(project, '.git'), { recursive: true })
  fs.mkdirSync(path.join(project, '.opencode', 'command'), { recursive: true })
  fs.writeFileSync(path.join(project, '.opencode', 'command', 'ship.md'), '---\ndescription: ship\n---\nShip it')
  fs.mkdirSync(path.join(home, '.config', 'opencode', 'command'), { recursive: true })
  fs.writeFileSync(path.join(home, '.config', 'opencode', 'command', 'deploy.md'), '---\nagent: plan\nsubtask: true\n---\nDeploy $ARGUMENTS')
  const self = { flavor: FLAVORS.opencode, env: { HOME: home }, homeDir: () => home, pluginGlobalDirs: Bridge.prototype.pluginGlobalDirs }
  const origin = (command) => Bridge.prototype.commandOrigin.call(self, command, project)
  const deploy = origin({ name: 'deploy', source: 'command', agent: 'plan', subtask: true, template: 'Deploy $ARGUMENTS' })
  assert.deepEqual(deploy, { path: path.join(home, '.config', 'opencode', 'command', 'deploy.md'), scope: 'user', codeDesktop: { kind: 'command', agent: 'plan', subtask: true, template: 'Deploy $ARGUMENTS' } })
  assert.equal(origin({ name: 'ship', source: 'command', template: 'Ship it' }).scope, 'repo')
  assert.deepEqual(origin({ name: 'review', source: 'command', template: 'Review' }), { path: 'command:review', scope: 'system', codeDesktop: { kind: 'builtin', template: 'Review' } })
  assert.deepEqual(origin({ name: 'inline', source: 'command', template: 'From opencode.json' }), { path: 'command:inline', scope: 'user', codeDesktop: { kind: 'config', template: 'From opencode.json' } })
  assert.deepEqual(origin({ name: 'github:summarize', source: 'mcp' }), { path: 'command:github:summarize', scope: 'user', codeDesktop: { server: 'github', kind: 'mcpPrompt' } })
  fs.rmSync(home, { recursive: true, force: true })
})

test('DeepSeek goals: dsh-goal views as Codex goals; set creates, edits, pauses and resumes; errors read as sentences', async () => {
  const { threadGoal, setGoal, goalMutate } = await import('../packages/codex-app-server/src/goals.js')
  const view = (extra) => ({ id: 'g1', revision: 1, objective: 'Migrate tests', phase: 'active', maxGoalRounds: 256, roundsStarted: 3, createdAt: 1_000_000, updatedAt: 2_000_000, activation: 'armed', ...extra })
  assert.deepEqual(threadGoal('t', view()), { threadId: 't', objective: 'Migrate tests', status: 'active', tokenBudget: null, tokensUsed: 0, timeUsedSeconds: null, createdAt: 1000, updatedAt: 2000,
    codeDesktop: { goalId: 'g1', revision: 1, rounds: 3, maxRounds: 256 } })
  assert.deepEqual([threadGoal('t', view({ activation: 'disarmed' })).status, threadGoal('t', view({ activation: 'disarmed' })).codeDesktop.disarmed], ['paused', true], 'after a restart nothing runs until Resume')
  assert.deepEqual(threadGoal('t', view({ phase: 'blocked', blockedReason: { code: 'round-limit', message: 'Goal reached its configured limit of 256 rounds.' } })).codeDesktop.blockedCode, 'round-limit')
  assert.equal(threadGoal('t', null), null)
  const calls = []
  let current = null
  const goals = {
    get: () => current,
    create: (agent, request) => { calls.push(['create', request]); return (current = view({ objective: request.objective, revision: 1 })) },
    edit: (agent, ref, request) => { calls.push(['edit', ref, request]); return (current = { ...current, ...request, revision: ref.revision + 1 }) },
    clear: (agent, ref) => { calls.push(['clear', ref]); current = null; return { ...ref, revision: ref.revision + 1 } },
    pause: (agent, ref) => { calls.push(['pause', ref]); return (current = { ...current, phase: 'paused', activation: 'disarmed', revision: ref.revision + 1 }) },
    resume: (agent, ref) => { calls.push(['resume', ref]); return (current = { ...current, phase: 'active', activation: 'armed', revision: ref.revision + 1 }) },
  }
  setGoal(goals, {}, { objective: 'Migrate tests', status: 'active' })
  setGoal(goals, {}, { status: 'paused' })
  setGoal(goals, {}, { status: 'active' })
  setGoal(goals, {}, { objective: 'Migrate all tests', status: 'active' })
  setGoal(goals, {}, { objective: 'Migrate all tests', status: 'active' })
  assert.deepEqual(calls.map(([name]) => name), ['create', 'pause', 'resume', 'clear', 'create'], 'a new objective replaces the goal; the same one again changes nothing')
  // /goal edit <objective>: the objective changes in place (rounds and phase kept), never a fresh goal.
  calls.length = 0
  const edited = setGoal(goals, {}, { objective: 'Migrate every test', edit: true })
  assert.deepEqual(calls.map(([name]) => name), ['edit'])
  assert.equal(edited.objective, 'Migrate every test')
  assert.equal(edited.roundsStarted, 3)
  assert.throws(() => setGoal(goals, {}, { objective: '  ', edit: true }), /after \/goal edit/)
  assert.throws(() => setGoal({ get: () => null }, {}, { objective: 'x', edit: true }), /has no goal/)
  const exhausted = Object.assign(new Error('goal "g1" exhausted 256 goal rounds; increase maxGoalRounds before resuming'), { code: 'GOAL_INVALID_TRANSITION' })
  assert.throws(() => goalMutate(() => { throw exhausted }), /The goal used all its rounds\. Set a new goal with \/goal to keep going\./)
  assert.throws(() => setGoal({ get: () => null }, {}, { status: 'active' }), /has no goal/)
})

test('DeepSeek settings: listed fields only, read with their defaults, written one at a time with the revision; bounds checked', async () => {
  const { coreSettingsRead, coreSettingsWrite } = await import('../packages/codex-app-server/src/core-settings.js')
  const forms = [
    { ns: 'subagent', revision: 4, value: { maxDepth: 1, maxActiveSubagents: 3 }, user: { maxActiveSubagents: 3 }, base: { maxDepth: 1, maxActiveSubagents: 8 }, schema: {} },
    { ns: 'web-search-deepseek', revision: 0, value: { maxUses: 5, apiKey: { set: true } }, schema: { uid: 1, refs: { 1: { type: 'object', dict: { maxUses: 2 } }, 2: { type: 'number', meta: { default: 5 } } } } },
    { ns: 'llm-deepseek', revision: 0, value: { maxTokens: 1 }, schema: {} },
  ]
  const ops = []
  const settings = { writable: true, describe: () => forms, mutate: async (ns, list, revision) => { ops.push([ns, list, revision]) } }
  const read = coreSettingsRead(settings)
  assert.deepEqual(read.settings.map((entry) => [entry.ns, entry.key, entry.value, entry.default, entry.overridden]), [
    ['subagent', 'maxDepth', 1, 1, false], ['subagent', 'maxActiveSubagents', 3, 8, true], ['web-search-deepseek', 'maxUses', 5, 5, false], ['web-search-deepseek', 'baseURL', null, null, false]])
  assert.ok(!read.settings.some((entry) => entry.key === 'apiKey'), 'the key is never offered here')
  await coreSettingsWrite(settings, { ns: 'subagent', key: 'maxActiveSubagents', value: 2 })
  await coreSettingsWrite(settings, { ns: 'subagent', key: 'maxActiveSubagents', value: null })
  assert.deepEqual(ops, [['subagent', [{ op: 'set', path: ['maxActiveSubagents'], value: 2 }], 4], ['subagent', [{ op: 'unset', path: ['maxActiveSubagents'] }], 4]])
  await assert.rejects(coreSettingsWrite(settings, { ns: 'subagent', key: 'maxDepth', value: 99 }), /whole number from 0 to 8/)
  await assert.rejects(coreSettingsWrite(settings, { ns: 'llm-deepseek', key: 'maxTokens', value: 2 }), /Unknown setting/)
  await assert.rejects(coreSettingsWrite(settings, { ns: 'web-search-deepseek', key: 'baseURL', value: 'ftp://x' }), /http\(s\) URL/)
})
