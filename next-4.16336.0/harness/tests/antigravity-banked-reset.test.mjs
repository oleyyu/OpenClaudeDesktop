import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import antigravity, {
  clearAntigravityRateLimitCache,
  findAntigravityServerEndpoints,
  normalizeBankedResetIneligibleReason,
  parseAntigravityBankedResets,
  parseAntigravityQuotaSummary,
  parseAntigravityUsageOutput,
} from '../packages/acp-bridge/src/agents/antigravity.js'
import { serve } from '../packages/acp-bridge/src/server.js'
import { LineTransport } from '../packages/acp-bridge/src/transport.js'

function seedOAuthHome(tmp, name = 'home') {
  const home = path.join(tmp, name)
  const credDir = path.join(home, 'Library', 'Application Support', 'antigravity')
  fs.mkdirSync(credDir, { recursive: true })
  fs.writeFileSync(path.join(credDir, 'credential-user-scope'), 'user\n')
  return home
}

test('parseAntigravityQuotaSummary maps groups, exhausted state, and banked resets (claimable + ineligible reasons)', () => {
  assert.equal(normalizeBankedResetIneligibleReason('QUOTA_SUMMARY_BANKED_RESET_INELIGIBLE_REASON_USAGE_BELOW_THRESHOLD'), 'usage_below_threshold')
  assert.equal(normalizeBankedResetIneligibleReason('QUOTA_SUMMARY_BANKED_RESET_INELIGIBLE_REASON_PLAN_MANAGER_ONLY'), 'plan_manager_only')
  assert.equal(normalizeBankedResetIneligibleReason('BANKED_QUOTA_RESET_INELIGIBLE_REASON_UNSPECIFIED'), null)
  assert.equal(normalizeBankedResetIneligibleReason(1), 'usage_below_threshold')
  assert.equal(normalizeBankedResetIneligibleReason(2), 'plan_manager_only')

  const payload = {
    response: {
      groups: [
        {
          displayName: 'Gemini Models',
          buckets: [
            { bucketId: 'gemini-weekly', displayName: 'Weekly Limit Remaining', window: 'weekly', remainingFraction: 0.12, resetTime: '2026-12-20T00:43:43Z' },
            { bucketId: 'gemini-5h', displayName: 'Five Hour Limit Remaining', window: '5h', remainingFraction: 0, resetTime: '2026-12-18T05:29:25Z' },
          ],
        },
        {
          displayName: 'Claude and GPT models',
          buckets: [
            { bucketId: '3p-weekly', displayName: 'Weekly Limit Remaining', window: 'weekly', remainingFraction: 0.85, resetTime: '2026-12-20T05:08:59Z' },
            { bucketId: '3p-5h', displayName: 'Five Hour Limit Remaining', window: '5h', remainingFraction: 1 },
          ],
        },
      ],
      bankedResets: [
        {
          resetId: 'reset-gemini-1',
          displayLabel: 'Gemini Models',
          expireTime: '2026-12-31T23:59:59Z',
          claimable: true,
          ineligibleReason: 'QUOTA_SUMMARY_BANKED_RESET_INELIGIBLE_REASON_UNSPECIFIED',
          remainingCount: 2,
          bucketIds: ['gemini-weekly', 'gemini-5h'],
        },
        {
          resetId: 'reset-3p-1',
          displayLabel: 'Claude and GPT models',
          claimable: false,
          ineligibleReason: 'QUOTA_SUMMARY_BANKED_RESET_INELIGIBLE_REASON_USAGE_BELOW_THRESHOLD',
          remainingCount: 1,
          bucketIds: ['3p-weekly', '3p-5h'],
        },
      ],
    },
  }

  const snap = parseAntigravityQuotaSummary(payload)
  assert.equal(snap.limitId, 'antigravity')
  assert.equal(snap.limitName, 'Gemini Models')
  assert.equal(snap.primary.usedPercent, 100)
  assert.equal(snap.secondary.usedPercent, 88)
  assert.equal(snap.rateLimitReachedType, 'rate_limit_reached')
  assert.equal(snap.extra.length, 1)
  assert.equal(snap.extra[0].limitId, 'antigravity-claude-and-gpt-models')
  assert.equal(snap.extra[0].rateLimitReachedType, undefined)
  assert.equal(snap.hasBankedResetInfo, true)

  assert.equal(snap.rateLimitResetCredits.availableCount, 3)
  assert.equal(snap.rateLimitResetCredits.credits.length, 2)
  assert.deepEqual(snap.rateLimitResetCredits.credits[0], {
    id: 'reset-gemini-1',
    resetType: 'antigravityBankedReset',
    status: 'available',
    expiresAt: Math.floor(Date.parse('2026-12-31T23:59:59Z') / 1000),
    title: 'Gemini Models',
    description: 'Refills this group; weekly schedule unchanged.',
    count: 2,
    bucketIds: ['gemini-weekly', 'gemini-5h'],
  })
  assert.deepEqual(snap.rateLimitResetCredits.credits[1], {
    id: 'reset-3p-1',
    resetType: 'antigravityBankedReset',
    status: 'available',
    expiresAt: null,
    title: 'Claude and GPT models',
    description: 'Refills this group; weekly schedule unchanged.',
    claimable: false,
    ineligibleReason: 'usage_below_threshold',
    bucketIds: ['3p-weekly', '3p-5h'],
  })

  assert.equal(parseAntigravityBankedResets([]), null)
  assert.deepEqual(parseAntigravityBankedResets([], { includeEmpty: true }), { availableCount: 0, credits: [] })
})

test('parseAntigravityUsageOutput parses JSON usage output with banked_resets as well as TSV', () => {
  const jsonText = JSON.stringify({
    command: {
      name: 'usage',
      data: {
        groups: [
          {
            name: 'Gemini Models',
            buckets: [
              { id: 'gemini-5h', window: '5h', remaining_fraction: 0.1, reset_time: '2026-12-18T05:29:25Z' },
            ],
          },
        ],
        banked_resets: [
          { reset_id: 'r-json', display_label: 'Gemini Models', claimable: true, remaining_count: 1 },
        ],
      },
    },
  })
  const parsed = parseAntigravityUsageOutput(jsonText)
  assert.equal(parsed.primary.usedPercent, 90)
  assert.equal(parsed.rateLimitResetCredits.availableCount, 1)
  assert.equal(parsed.rateLimitResetCredits.credits[0].id, 'r-json')
})

test('acp-bridge account/rateLimits/read + account/rateLimitResetCredit/consume talks to Antigravity LanguageServerService', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-banked-srv-'))
  const home = seedOAuthHome(tmp)
  const stateDir = path.join(tmp, 'state')
  const daemonDir = path.join(home, '.gemini', 'antigravity-cli', 'daemon')
  fs.mkdirSync(daemonDir, { recursive: true })

  let remainingCount = 2
  let gemini5hRemaining = 0.05
  let claimMode = 'ok'
  const seenCalls = []
  const expectedCsrf = 'test-csrf-token-12345'

  const mockServer = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (chunk) => { raw += chunk.toString('utf8') })
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : {}
      seenCalls.push({
        url: req.url,
        csrf: req.headers['x-codeium-csrf-token'],
        agyCsrf: req.headers['x-antigravity-csrf-token'],
        body,
      })
      if (req.headers['x-codeium-csrf-token'] !== expectedCsrf) {
        res.writeHead(403, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ code: 'permission_denied', message: 'invalid csrf' }))
        return
      }
      const makeSummary = () => ({
        groups: [
          {
            displayName: 'Gemini Models',
            buckets: [
              { bucketId: 'gemini-5h', displayName: 'Five Hour Limit Remaining', window: '5h', remainingFraction: gemini5hRemaining, resetTime: '2026-12-18T13:29:25Z' },
              { bucketId: 'gemini-weekly', displayName: 'Weekly Limit Remaining', window: 'weekly', remainingFraction: 0.15, resetTime: '2026-12-20T00:43:43Z' },
            ],
          },
        ],
        bankedResets: remainingCount > 0 ? [
          {
            resetId: 'banked-gemini-id',
            displayLabel: 'Gemini Models',
            expireTime: '2026-12-31T23:59:59Z',
            claimable: gemini5hRemaining < 0.2,
            ineligibleReason: gemini5hRemaining < 0.2 ? 'QUOTA_SUMMARY_BANKED_RESET_INELIGIBLE_REASON_UNSPECIFIED' : 'QUOTA_SUMMARY_BANKED_RESET_INELIGIBLE_REASON_USAGE_BELOW_THRESHOLD',
            remainingCount,
            bucketIds: ['gemini-weekly', 'gemini-5h'],
          },
        ] : [],
      })

      if (req.url === '/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary') {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ response: makeSummary() }))
        return
      }
      if (req.url === '/exa.language_server_pb.LanguageServerService/ClaimBankedQuotaReset') {
        if (claimMode === 'not_found') {
          res.writeHead(404, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ code: 'not_found', message: 'banked reset not found' }))
          return
        }
        if (claimMode === 'below_threshold') {
          res.writeHead(400, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ code: 'failed_precondition', message: 'banked reset is not claimable: usage below threshold' }))
          return
        }
        if (claimMode === 'plan_manager') {
          res.writeHead(403, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ code: 'permission_denied', message: 'Only your Google One family plan manager can redeem banked resets' }))
          return
        }
        remainingCount = Math.max(0, remainingCount - 1)
        gemini5hRemaining = 1.0
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ response: { quotaSummary: makeSummary() } }))
        return
      }
      res.writeHead(404)
      res.end()
    })
  })

  await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve))
  const { port } = mockServer.address()
  fs.writeFileSync(path.join(daemonDir, 'cli-server.json'), JSON.stringify({
    pid: process.pid,
    port,
    csrfToken: expectedCsrf,
  }))

  const fakeAgy = path.join(tmp, 'agy')
  fs.writeFileSync(fakeAgy, '#!/usr/bin/env node\nprocess.stdout.write("1.6.0\\n")\n', { mode: 0o755 })

  const c2s = new PassThrough()
  const s2c = new PassThrough()
  const notifications = []
  const bridge = serve({
    input: c2s,
    output: s2c,
    env: { ...process.env, HOME: home, CODE_DESKTOP_AGENT_BINARY: fakeAgy },
    stateDir,
    adapter: { ...antigravity, spareHost: false },
    log: () => {},
  })
  const client = new LineTransport(s2c, c2s, {
    onRequest: async () => ({}),
    onNotification: (method, params) => notifications.push({ method, params }),
  })
  client.start()

  try {
    const endpoints = findAntigravityServerEndpoints({ HOME: home })
    assert.equal(endpoints.length, 1)
    assert.equal(endpoints[0].address, `127.0.0.1:${port}`)

    // 1. Read rateLimits returns both buckets and banked resets.
    const read = await client.call('account/rateLimits/read', {})
    assert.equal(read.rateLimits.primary.usedPercent, 95)
    assert.equal(read.rateLimitResetCredits.availableCount, 2)
    assert.equal(read.rateLimitResetCredits.credits[0].id, 'banked-gemini-id')
    assert.equal(read.rateLimitResetCredits.credits[0].count, 2)
    assert.equal(read.rateLimitResetCredits.credits[0].claimable, undefined)

    // 2. Claim a banked reset sends resetId + requestId and pushes updated limits.
    notifications.length = 0
    const consumed = await client.call('account/rateLimitResetCredit/consume', {
      idempotencyKey: 'idem-key-12345',
      creditId: 'banked-gemini-id',
    })
    assert.deepEqual(consumed, { outcome: 'reset' })
    const claimCall = seenCalls.find((c) => c.url.endsWith('/ClaimBankedQuotaReset'))
    assert.deepEqual(claimCall.body, { resetId: 'banked-gemini-id', requestId: 'idem-key-12345' })
    assert.equal(claimCall.csrf, expectedCsrf)
    assert.equal(claimCall.agyCsrf, expectedCsrf)

    // Updated snapshot is pushed and cached (remainingCount=1, claimable=false now that quota is 100%).
    const updatedNotif = notifications.find((n) => n.method === 'account/rateLimits/updated')
    assert.ok(updatedNotif, 'expected account/rateLimits/updated notification after claim')
    assert.equal(updatedNotif.params.rateLimits.primary.usedPercent, 0)

    const after = await client.call('account/rateLimits/read', {})
    assert.equal(after.rateLimits.primary.usedPercent, 0)
    assert.equal(after.rateLimitResetCredits.availableCount, 1)
    assert.equal(after.rateLimitResetCredits.credits[0].claimable, false)
    assert.equal(after.rateLimitResetCredits.credits[0].ineligibleReason, 'usage_below_threshold')

    // 3. Error mapping: not_found -> noCredit, failed_precondition -> nothingToReset, family manager -> error.
    claimMode = 'not_found'
    assert.deepEqual(
      await client.call('account/rateLimitResetCredit/consume', { idempotencyKey: 'idem-key-22222', creditId: 'missing-id' }),
      { outcome: 'noCredit' },
    )
    claimMode = 'below_threshold'
    assert.deepEqual(
      await client.call('account/rateLimitResetCredit/consume', { idempotencyKey: 'idem-key-33333', creditId: 'banked-gemini-id' }),
      { outcome: 'nothingToReset' },
    )
    claimMode = 'plan_manager'
    await assert.rejects(
      () => client.call('account/rateLimitResetCredit/consume', { idempotencyKey: 'idem-key-44444', creditId: 'banked-gemini-id' }),
      /family plan manager/i,
    )
  } finally {
    await bridge.shutdown().catch(() => {})
    client.close()
    c2s.end()
    s2c.end()
    clearAntigravityRateLimitCache({ env: { HOME: home }, stateDir })
    await new Promise((resolve) => mockServer.close(resolve))
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('antigravity ephemeral `agy server run` boots on demand for includeResetCredits and shuts down cleanly', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-ephemeral-'))
  const home = seedOAuthHome(tmp)
  const stateDir = path.join(tmp, 'state')
  const pidFile = path.join(tmp, 'srv.pid')
  const fakeAgy = path.join(tmp, 'agy')

  fs.writeFileSync(fakeAgy, `#!/usr/bin/env node
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'

if (process.argv[2] === 'server' && process.argv[3] === 'run') {
  const daemonDir = path.join(process.env.HOME, '.gemini', 'antigravity-cli', 'daemon')
  fs.mkdirSync(daemonDir, { recursive: true })
  const infoFile = path.join(daemonDir, 'cli-server.json')
  const csrf = 'ephemeral-csrf'
  const srv = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({
      response: {
        groups: [{
          displayName: 'Gemini Models',
          buckets: [{ bucketId: 'gemini-5h', window: '5h', remainingFraction: 0.1, resetTime: '2026-12-18T13:29:25Z' }],
        }],
        bankedResets: [{ resetId: 'ephem-1', displayLabel: 'Gemini Models', claimable: true, remainingCount: 1 }],
      },
    }))
  })
  srv.listen(0, '127.0.0.1', () => {
    const { port } = srv.address()
    fs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid))
    fs.writeFileSync(infoFile, JSON.stringify({ pid: process.pid, port, csrfToken: csrf }))
  })
  const bye = () => {
    try { fs.rmSync(infoFile, { force: true }) } catch {}
    srv.close(() => process.exit(0))
  }
  process.on('SIGTERM', bye)
  process.on('SIGINT', bye)
}
`, { mode: 0o755 })

  const ctx = {
    env: { ...process.env, HOME: home },
    stateDir,
    commandLine: (args) => ({ command: fakeAgy, args }),
  }

  try {
    clearAntigravityRateLimitCache(ctx)
    const snap = await antigravity.rateLimits(ctx, { force: true, includeResetCredits: true })
    assert.equal(snap?.primary?.usedPercent, 90)
    assert.equal(snap?.rateLimitResetCredits?.availableCount, 1)
    assert.equal(snap?.rateLimitResetCredits?.credits?.[0]?.id, 'ephem-1')

    const pid = Number(fs.readFileSync(pidFile, 'utf8').trim())
    antigravity.shutdown(ctx)
    let alive = true
    for (let i = 0; i < 40; i++) {
      try { process.kill(pid, 0) } catch { alive = false; break }
      await new Promise((r) => setTimeout(r, 50))
    }
    assert.equal(alive, false, 'ephemeral agy server run child must exit on shutdown')
  } finally {
    clearAntigravityRateLimitCache(ctx)
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
