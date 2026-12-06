import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import antigravity, {
  cancelAntigravityRateLimits,
  clearAntigravityRateLimitCache,
} from '../packages/acp-bridge/src/agents/antigravity.js'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SERVER_MOD = path.resolve(HERE, '../packages/acp-bridge/src/server.js')
const ANTIGRAVITY_MOD = path.resolve(HERE, '../packages/acp-bridge/src/agents/antigravity.js')
const TRANSPORT_MOD = path.resolve(HERE, '../packages/acp-bridge/src/transport.js')

const mkTmp = (prefix) => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const waitFor = async (fn, ms = 5000, step = 20) => {
  const end = Date.now() + ms
  while (!fn()) {
    if (Date.now() > end) throw new Error('waitFor timed out')
    await sleep(step)
  }
}

const isPidAlive = (pid) => {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return err?.code === 'EPERM'
  }
}

const forceKillPid = (pid) => {
  if (!Number.isInteger(pid) || pid <= 0) return
  try { process.kill(-pid, 'SIGKILL') } catch {}
  try { process.kill(pid, 'SIGKILL') } catch {}
}

function seedOAuthHome(root, name = 'home') {
  const home = path.join(root, name)
  const onboardingDir = path.join(home, '.gemini', 'antigravity-cli', 'cache')
  fs.mkdirSync(onboardingDir, { recursive: true })
  fs.writeFileSync(path.join(onboardingDir, 'onboarding.json'), JSON.stringify({ onboardingComplete: true }))
  return home
}

test('FLAKE-ACP-08: adapter.shutdown(ctx) cancels in-flight rateLimits, kills child, preserves disk cache, and isolates homes', async () => {
  const tmp = mkTmp('r5-agy-rl-shutdown-')
  const homeA = seedOAuthHome(tmp, 'home-a')
  const homeB = seedOAuthHome(tmp, 'home-b')
  const stateA = path.join(tmp, 'state-a')
  const stateB = path.join(tmp, 'state-b')
  const pidFileA = path.join(tmp, 'child-a.pid')
  const fastFlagA = path.join(tmp, 'fast-a.flag')
  const pidsToReap = []

  const fakeAgyA = path.join(tmp, 'agy-a')
  fs.writeFileSync(fakeAgyA, `#!/usr/bin/env node
import fs from 'node:fs'
if (process.argv.includes('--version')) { process.stdout.write('agy 1.5.21\\n'); process.exit(0) }
if (process.argv.includes('/usage')) {
  fs.writeFileSync(${JSON.stringify(pidFileA)}, String(process.pid))
  if (fs.existsSync(${JSON.stringify(fastFlagA)})) {
    process.stdout.write('Gemini Models\\tFive Hour Limit Remaining\\t75%\\t2026-12-02T18:01:14Z\\n')
    setTimeout(() => process.exit(0), 50)
  } else {
    setTimeout(() => {
      process.stdout.write('Gemini Models\\tFive Hour Limit Remaining\\t90%\\t2026-12-02T18:01:14Z\\n')
      process.exit(0)
    }, 6000)
  }
}
`, { mode: 0o755 })

  const fakeAgyB = path.join(tmp, 'agy-b')
  fs.writeFileSync(fakeAgyB, `#!/usr/bin/env node
if (process.argv.includes('--version')) { process.stdout.write('agy 1.5.21\\n'); process.exit(0) }
if (process.argv.includes('/usage')) {
  setTimeout(() => {
    process.stdout.write('Gemini Models\\tFive Hour Limit Remaining\\t60%\\t2026-12-02T18:01:14Z\\n')
    process.exit(0)
  }, 250)
}
`, { mode: 0o755 })

  const refreshedA = []
  const ctxA = {
    env: { ...process.env, HOME: homeA },
    stateDir: stateA,
    commandLine: (args) => ({ command: fakeAgyA, args }),
    onRateLimitsRefreshed: (snap) => refreshedA.push(snap),
  }
  const ctxB = {
    env: { ...process.env, HOME: homeB },
    stateDir: stateB,
    commandLine: (args) => ({ command: fakeAgyB, args }),
  }

  try {
    clearAntigravityRateLimitCache(ctxA)
    clearAntigravityRateLimitCache(ctxB)

    // Pre-seed a disk cache for homeA to verify shutdown() preserves it (unlike clearAntigravityRateLimitCache).
    const cacheFileA = path.join(stateA, 'antigravity-rate-limits.json')
    fs.mkdirSync(stateA, { recursive: true })
    const agyHomeA = path.join(homeA, '.gemini', 'antigravity-cli')
    fs.writeFileSync(cacheFileA, JSON.stringify({
      home: agyHomeA,
      at: Date.now() - 120_000,
      value: { limitId: 'antigravity', primary: { usedPercent: 12, windowDurationMins: 300, resetsAt: 1796234474 } },
    }))

    const t0 = performance.now()
    const pA = antigravity.rateLimits(ctxA, { force: true })
    const pB = antigravity.rateLimits(ctxB)

    await waitFor(() => fs.existsSync(pidFileA))
    const pidA = Number(fs.readFileSync(pidFileA, 'utf8').trim())
    pidsToReap.push(pidA)
    assert.equal(isPidAlive(pidA), true, 'slow agy -p /usage child for homeA should be running before shutdown')

    // Shutdown only ctxA: must cancel homeA immediately without disturbing homeB or deleting homeA disk cache.
    antigravity.shutdown(ctxA)

    const resA = await pA
    const elapsedA = performance.now() - t0
    assert.equal(resA, null, 'cancelled rateLimits resolves to null')
    assert.ok(elapsedA < 2000, `shutdown should resolve pending rateLimits promptly, took ${Math.round(elapsedA)}ms`)
    assert.equal(refreshedA.length, 0, 'cancelled fetch must not emit onRateLimitsRefreshed')
    assert.equal(fs.existsSync(cacheFileA), true, 'shutdown must preserve disk cache for subsequent restarts')

    await waitFor(() => !isPidAlive(pidA), 2000)
    assert.equal(isPidAlive(pidA), false, 'agy -p /usage child for homeA must terminate after shutdown')

    // homeB must complete unaffected.
    const resB = await pB
    assert.equal(resB?.primary?.usedPercent, 40, 'homeB rateLimits should complete unaffected by ctxA shutdown')

    // Subsequent rateLimits on homeA after shutdown still works cleanly.
    fs.writeFileSync(fastFlagA, '1')
    const afterRestart = await antigravity.rateLimits(ctxA, { force: true })
    assert.equal(afterRestart?.primary?.usedPercent, 25, 'homeA can fetch fresh quota after prior shutdown')
  } finally {
    clearAntigravityRateLimitCache(ctxA)
    clearAntigravityRateLimitCache(ctxB)
    for (const pid of pidsToReap) forceKillPid(pid)
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('FLAKE-ACP-08: SIGTERM-ignoring agy -p /usage child is force-killed via unref SIGKILL fallback on shutdown and early settle', async () => {
  const tmp = mkTmp('r5-agy-rl-sigkill-')
  const home = seedOAuthHome(tmp)
  const stateDir = path.join(tmp, 'state')
  const pidFile = path.join(tmp, 'stubborn.pid')
  const sigtermFile = path.join(tmp, 'sigterm.txt')
  const emitModeFile = path.join(tmp, 'emit-mode.txt')
  const pidsToReap = []

  const fakeAgy = path.join(tmp, 'agy')
  fs.writeFileSync(fakeAgy, `#!/usr/bin/env node
import fs from 'node:fs'
if (process.argv.includes('--version')) { process.stdout.write('agy 1.5.21\\n'); process.exit(0) }
if (process.argv.includes('/usage')) {
  process.on('SIGTERM', () => {
    try { fs.writeFileSync(${JSON.stringify(sigtermFile)}, 'caught') } catch {}
  })
  fs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid))
  if (fs.existsSync(${JSON.stringify(emitModeFile)})) {
    process.stdout.write('Gemini Models\\tFive Hour Limit Remaining\\t80%\\t2026-12-02T18:01:14Z\\n')
  }
  setTimeout(() => process.exit(0), 10000)
}
`, { mode: 0o755 })

  const ctx = {
    env: { ...process.env, HOME: home },
    stateDir,
    commandLine: (args) => ({ command: fakeAgy, args }),
  }

  try {
    clearAntigravityRateLimitCache(ctx)

    // Subcase A: shutdown() cancels stubborn SIGTERM-ignoring child -> SIGKILL fallback kills it.
    const p1 = antigravity.rateLimits(ctx, { force: true })
    await waitFor(() => fs.existsSync(pidFile))
    const pid1 = Number(fs.readFileSync(pidFile, 'utf8').trim())
    pidsToReap.push(pid1)
    assert.equal(isPidAlive(pid1), true)

    const t0 = performance.now()
    antigravity.shutdown(ctx)
    assert.equal(await p1, null)
    assert.ok(performance.now() - t0 < 500, 'shutdown does not block waiting for SIGKILL grace timer')

    await waitFor(() => fs.existsSync(sigtermFile), 1500)
    await waitFor(() => !isPidAlive(pid1), 2000)
    assert.equal(isPidAlive(pid1), false, 'SIGTERM-ignoring child must be force-killed by SIGKILL fallback on shutdown')

    // Subcase B: early TSV resolution also kills stubborn SIGTERM-ignoring child via SIGKILL fallback.
    fs.rmSync(pidFile, { force: true })
    fs.rmSync(sigtermFile, { force: true })
    fs.writeFileSync(emitModeFile, '1')

    const t1 = performance.now()
    const snap = await antigravity.rateLimits(ctx, { force: true })
    assert.equal(snap?.primary?.usedPercent, 20)
    assert.ok(performance.now() - t1 < 1000, 'early stdout settle resolves well before child 10s lifetime')

    const pid2 = Number(fs.readFileSync(pidFile, 'utf8').trim())
    pidsToReap.push(pid2)
    await waitFor(() => !isPidAlive(pid2), 2000)
    assert.equal(isPidAlive(pid2), false, 'SIGTERM-ignoring child must be force-killed after early TSV settle')
  } finally {
    clearAntigravityRateLimitCache(ctx)
    for (const pid of pidsToReap) forceKillPid(pid)
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('FLAKE-ACP-08: detached process-group kill terminates grandchildren spawned by agy -p /usage wrapper', { skip: process.platform === 'win32' }, async () => {
  const tmp = mkTmp('r5-agy-rl-pgid-')
  const home = seedOAuthHome(tmp)
  const stateDir = path.join(tmp, 'state')
  const pidsFile = path.join(tmp, 'pids.txt')
  const pidsToReap = []

  const fakeAgy = path.join(tmp, 'agy')
  fs.writeFileSync(fakeAgy, `#!/bin/sh
sleep 30 &
CHILD_PID=$!
printf '%s %s\\n' "$$" "$CHILD_PID" > ${JSON.stringify(pidsFile)}
wait "$CHILD_PID"
`, { mode: 0o755 })

  const ctx = {
    env: { ...process.env, HOME: home },
    stateDir,
    commandLine: (args) => ({ command: fakeAgy, args }),
  }

  try {
    clearAntigravityRateLimitCache(ctx)
    const pending = antigravity.rateLimits(ctx, { force: true })
    await waitFor(() => fs.existsSync(pidsFile) && fs.readFileSync(pidsFile, 'utf8').trim().split(/\s+/).length === 2)
    const [wrapperPid, grandChildPid] = fs.readFileSync(pidsFile, 'utf8').trim().split(/\s+/).map(Number)
    pidsToReap.push(wrapperPid, grandChildPid)
    assert.equal(isPidAlive(wrapperPid), true)
    assert.equal(isPidAlive(grandChildPid), true)

    antigravity.shutdown(ctx)
    assert.equal(await pending, null)

    await waitFor(() => !isPidAlive(wrapperPid) && !isPidAlive(grandChildPid), 2000)
    assert.equal(isPidAlive(wrapperPid), false, 'wrapper process terminated')
    assert.equal(isPidAlive(grandChildPid), false, 'grandchild process terminated via process group')
  } finally {
    clearAntigravityRateLimitCache(ctx)
    for (const pid of pidsToReap) forceKillPid(pid)
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('FLAKE-ACP-08: adapter.shutdown() with no arguments cancels all pending rateLimits across homes and immediate re-fetch is race-free', async () => {
  const tmp = mkTmp('r5-agy-rl-all-')
  const home1 = seedOAuthHome(tmp, 'home-1')
  const home2 = seedOAuthHome(tmp, 'home-2')
  const pidFile1 = path.join(tmp, 'p1.pid')
  const pidFile2 = path.join(tmp, 'p2.pid')
  const fastFlag1 = path.join(tmp, 'fast-1.flag')
  const countFile1 = path.join(tmp, 'count-1.txt')
  const pidsToReap = []

  const mkFake = (name, pidFile, fastFlag, countFile) => {
    const file = path.join(tmp, name)
    fs.writeFileSync(file, `#!/usr/bin/env node
import fs from 'node:fs'
if (process.argv.includes('/usage')) {
  ${countFile ? `const n = (fs.existsSync(${JSON.stringify(countFile)}) ? Number(fs.readFileSync(${JSON.stringify(countFile)}, 'utf8')) : 0) + 1; fs.writeFileSync(${JSON.stringify(countFile)}, String(n));` : ''}
  fs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid))
  if (${fastFlag ? `fs.existsSync(${JSON.stringify(fastFlag)})` : 'false'}) {
    setTimeout(() => {
      process.stdout.write('Gemini Models\\tFive Hour Limit Remaining\\t55%\\t2026-12-02T18:01:14Z\\n')
      setTimeout(() => process.exit(0), 50)
    }, 60)
  } else {
    setTimeout(() => process.exit(0), 6000)
  }
}
`, { mode: 0o755 })
    return file
  }

  const fake1 = mkFake('agy-1', pidFile1, fastFlag1, countFile1)
  const fake2 = mkFake('agy-2', pidFile2, null, null)
  const ctx1 = { env: { ...process.env, HOME: home1 }, stateDir: path.join(tmp, 's1'), commandLine: (args) => ({ command: fake1, args }) }
  const ctx2 = { env: { ...process.env, HOME: home2 }, stateDir: path.join(tmp, 's2'), commandLine: (args) => ({ command: fake2, args }) }

  try {
    clearAntigravityRateLimitCache()
    const p1 = antigravity.rateLimits(ctx1, { force: true })
    const p2 = antigravity.rateLimits(ctx2, { force: true })

    await waitFor(() => fs.existsSync(pidFile1) && fs.existsSync(pidFile2))
    const pid1 = Number(fs.readFileSync(pidFile1, 'utf8').trim())
    const pid2 = Number(fs.readFileSync(pidFile2, 'utf8').trim())
    pidsToReap.push(pid1, pid2)

    // Cancel all without ctx, and in the very same tick re-fetch on home1 to verify p1.finally() cannot erase the new slot.
    fs.writeFileSync(fastFlag1, '1')
    antigravity.shutdown()
    const pNextA = antigravity.rateLimits(ctx1, { force: true })
    const pNextB = antigravity.rateLimits(ctx1, { force: true })

    assert.equal(await p1, null)
    assert.equal(await p2, null)

    const [resA, resB] = await Promise.all([pNextA, pNextB])
    assert.equal(resA?.primary?.usedPercent, 45)
    assert.equal(resB?.primary?.usedPercent, 45)
    assert.equal(Number(fs.readFileSync(countFile1, 'utf8')), 2, 'immediate re-fetch deduplicated into a single second spawn')

    await waitFor(() => !isPidAlive(pid1) && !isPidAlive(pid2), 2000)
    assert.equal(isPidAlive(pid1), false)
    assert.equal(isPidAlive(pid2), false)
  } finally {
    cancelAntigravityRateLimits()
    clearAntigravityRateLimitCache()
    for (const pid of pidsToReap) forceKillPid(pid)
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('FLAKE-ACP-08 e2e Probe E3_verified: bridge process exits promptly on shutdown without stdout Socket hang or orphan agy child', async () => {
  async function runBridgeSubprocess({ ignoreSigterm }) {
    const tmp = mkTmp(`r5-agy-e3-${ignoreSigterm ? 'stubborn-' : ''}`)
    const home = seedOAuthHome(tmp)
    const stateDir = path.join(tmp, 'state')
    const pidFile = path.join(tmp, 'usage-child.pid')
    const fakeAgy = path.join(tmp, 'agy')

    fs.writeFileSync(fakeAgy, `#!/usr/bin/env node
import fs from 'node:fs'
if (process.argv.includes('--version')) {
  process.stdout.write('agy 1.5.21\\n')
  process.exit(0)
}
if (process.argv.includes('/usage')) {
  ${ignoreSigterm ? "process.on('SIGTERM', () => {})" : ''}
  fs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid))
  setTimeout(() => {
    process.stdout.write('Gemini Models\\tFive Hour Limit Remaining\\t90%\\t2026-12-02T18:01:14Z\\n')
    process.exit(0)
  }, 6000)
}
`, { mode: 0o755 })

    const runner = path.join(tmp, 'runner.mjs')
    fs.writeFileSync(runner, `
import fs from 'node:fs'
import { PassThrough } from 'node:stream'
import { serve } from ${JSON.stringify(SERVER_MOD)}
import antigravity from ${JSON.stringify(ANTIGRAVITY_MOD)}
import { LineTransport } from ${JSON.stringify(TRANSPORT_MOD)}

const c2s = new PassThrough()
const s2c = new PassThrough()
const server = serve({
  input: c2s,
  output: s2c,
  env: { ...process.env, HOME: ${JSON.stringify(home)}, CODE_DESKTOP_AGENT_BINARY: ${JSON.stringify(fakeAgy)} },
  stateDir: ${JSON.stringify(stateDir)},
  adapter: antigravity,
})
const client = new LineTransport(s2c, c2s, { onRequest: async () => ({}) })
client.start()
client.call('account/rateLimits/read', {}, 30000).catch(() => {})

const poll = setInterval(async () => {
  if (!fs.existsSync(${JSON.stringify(pidFile)})) return
  clearInterval(poll)
  await server.shutdown()
  client.close()
  c2s.end()
  s2c.end()
  const handles = process._getActiveHandles().map((h) => h.constructor?.name)
  console.log('SHUTDOWN_DONE handles=' + JSON.stringify(handles))
}, 20)
`)

    const t0 = performance.now()
    let childPid = null
    try {
      const outcome = await new Promise((resolve) => {
        const proc = spawn(process.execPath, [runner], { stdio: ['ignore', 'pipe', 'pipe'] })
        let stdout = ''
        let stderr = ''
        proc.stdout.on('data', (chunk) => { stdout += chunk.toString('utf8') })
        proc.stderr.on('data', (chunk) => { stderr += chunk.toString('utf8') })
        const killGuard = setTimeout(() => {
          proc.kill('SIGKILL')
          resolve({ hung: true, code: null, signal: 'SIGKILL', elapsed: performance.now() - t0, stdout, stderr })
        }, 3000)
        proc.on('close', (code, signal) => {
          clearTimeout(killGuard)
          resolve({ hung: false, code, signal, elapsed: performance.now() - t0, stdout, stderr })
        })
      })

      assert.equal(outcome.hung, false, `bridge process hung after shutdown (ignoreSigterm=${ignoreSigterm}): stdout=${outcome.stdout} stderr=${outcome.stderr}`)
      assert.equal(outcome.code, 0, `expected clean exit 0, got code=${outcome.code} signal=${outcome.signal} stderr=${outcome.stderr}`)
      assert.ok(outcome.elapsed < 2500, `expected prompt exit (<2500ms), got ${Math.round(outcome.elapsed)}ms`)

      const match = /SHUTDOWN_DONE handles=(\[[^\n]+\])/.exec(outcome.stdout)
      assert.ok(match, `missing SHUTDOWN_DONE output: ${outcome.stdout}`)
      const handles = JSON.parse(match[1])
      const socketCount = handles.filter((name) => name === 'Socket').length
      assert.ok(socketCount <= 1, `expected no extra child.stdout Socket handle after shutdown, got handles=${JSON.stringify(handles)}`)

      assert.equal(fs.existsSync(pidFile), true, 'fake agy -p /usage should have started before shutdown')
      childPid = Number(fs.readFileSync(pidFile, 'utf8').trim())
      await waitFor(() => !isPidAlive(childPid), 1500)
      assert.equal(isPidAlive(childPid), false, `agy -p /usage child (PID=${childPid}) must not survive bridge exit (ignoreSigterm=${ignoreSigterm})`)
    } finally {
      if (childPid) forceKillPid(childPid)
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  }

  await runBridgeSubprocess({ ignoreSigterm: false })
  await runBridgeSubprocess({ ignoreSigterm: true })
})

test('FLAKE-ACP-08 e2e in-process: server.shutdown() invokes adapter.shutdown(ctx) and kills agy -p /usage child even when parent process stays alive', async () => {
  const { PassThrough } = await import('node:stream')
  const { serve } = await import(SERVER_MOD)
  const { LineTransport } = await import(TRANSPORT_MOD)
  const tmp = mkTmp('r5-agy-srv-shutdown-')
  const home = seedOAuthHome(tmp)
  const stateDir = path.join(tmp, 'state')
  const pidFile = path.join(tmp, 'usage.pid')
  const fakeAgy = path.join(tmp, 'agy')
  fs.writeFileSync(fakeAgy, `#!/usr/bin/env node
import fs from 'node:fs'
if (process.argv.includes('--version')) { process.stdout.write('agy 1.5.21\\n'); process.exit(0) }
if (process.argv.includes('/usage')) {
  fs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid))
  setTimeout(() => { process.exit(0) }, 15000)
}
`, { mode: 0o755 })

  const c2s = new PassThrough()
  const s2c = new PassThrough()
  const server = serve({
    input: c2s,
    output: s2c,
    env: { ...process.env, HOME: home, CODE_DESKTOP_AGENT_BINARY: fakeAgy },
    stateDir,
    adapter: { ...antigravity, spareHost: false },
    log: () => {},
  })
  const client = new LineTransport(s2c, c2s, { onRequest: async () => ({}), log: () => {} })
  client.start()
  let pid = null
  try {
    const req = client.call('account/rateLimits/read', {}, 30_000).catch(() => null)
    await waitFor(() => fs.existsSync(pidFile), 3000)
    pid = Number(fs.readFileSync(pidFile, 'utf8').trim())
    assert.equal(isPidAlive(pid), true, 'agy -p /usage child alive before server.shutdown()')

    await server.shutdown()
    await waitFor(() => !isPidAlive(pid), 2000)
    assert.equal(isPidAlive(pid), false, 'server.shutdown() alone must kill agy -p /usage child without process exit or manual adapter.shutdown()')
    client.close()
    c2s.end()
    s2c.end()
    await req
  } finally {
    await server.shutdown().catch(() => {})
    clearAntigravityRateLimitCache({ env: { HOME: home }, stateDir })
    if (pid) forceKillPid(pid)
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
