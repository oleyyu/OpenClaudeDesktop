// Settings › Usage cost view on every core (audit 42/51): DeepSeek's CNY estimate with its Platform link, a priced
// USD breakdown with a neutral footnote, a tokens-only breakdown without cost columns, and a bare spend section.
import './support/official-dom-at-load.mjs'; // source-usage.jsx links cds-core (CdsIcon for the Limit resets caret), which reads document at load
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { formatUsageModelName, usageCostPresentation, usageFallbackBreakdownPresentation, usageSpendPresentation } from '../src/usage-cost-model.mjs';

const app = path.resolve(import.meta.dirname, '..');
let server, React, render, CostUsage, SpendSection, usageCore, usageModelNames;
before(async () => {
  React = (await import('react')).default;
  ({ renderToStaticMarkup: render } = await import('react-dom/server'));
  const { createServer } = await import('vite'), react = (await import('@vitejs/plugin-react')).default;
  server = await createServer({ configFile: false, root: app, plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  ({ CostUsage, SpendSection, usageCore, usageModelNames } = await server.ssrLoadModule('/src/source-usage.jsx'));
});
after(() => server?.close());

const day = '2026-09-30';
const totals = (tokens, cost, key) => ({ tokens, inputTokens: tokens, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, unpricedTokens: cost === null ? tokens : 0,
  ...(key ? { [key]: cost, [`input${key[0].toUpperCase()}${key.slice(1)}`]: cost } : {}) });
const breakdown = (key, cost, extra = {}) => ({ allTime: totals(100, cost, key), last30Days: totals(100, cost, key), today: totals(100, cost, key),
  models: [{ model: 'm1', tokens: 100, ...(key ? { [key]: cost } : {}) }], daily: [{ date: day, tokens: 100, ...(key ? { [key]: cost } : {}) }], ...extra });
const html = (tokenUsage) => render(React.createElement(CostUsage, { cost: usageCostPresentation({ tokenUsage }, { todayKey: day, locale: 'en-US' }), onOpenLink() {} }));

test('DeepSeek source: CNY estimates, DeepSeek footnote and Platform link', () => {
  const out = html({ deepseek: breakdown('costCny', 1.5) });
  assert.match(out, /≈ ¥1\.50/); assert.match(out, /Tokens · est\. cost/); assert.match(out, /DeepSeek Platform usage/); assert.match(out, /Estimated cost/);
});
test('a priced breakdown from another core: USD, neutral footnote, no DeepSeek anywhere', () => {
  const out = html({ breakdown: breakdown('costUsd', 0.25) });
  assert.match(out, /≈ \$0\.25/); assert.match(out, /Where the cost goes/); assert.match(out, /your provider’s bill is authoritative/);
  assert.doesNotMatch(out, /DeepSeek|¥/);
});
test('a tokens-only breakdown (ACP agents): no cost columns, tiles or footnote', () => {
  const out = html({ breakdown: breakdown('costCny', null, { priced: false }) });
  assert.doesNotMatch(out, /su-tile-cost|su-day-cost|su-legend-cost|Estimated cost|est\. cost|su-footnote|DeepSeek|—/);
  assert.match(out, /Where the tokens go/); assert.match(out, /<th scope="col">Tokens<\/th><\/tr>/);
  const empty = html({ breakdown: { ...breakdown('costCny', null, { priced: false }), daily: [] } });
  assert.match(empty, /No usage in the last 30 days\./); assert.doesNotMatch(empty, /DeepSeek/);
});
test('a bare all-time spend (OpenCode / MiMo) names the core and keeps USD', () => {
  const spend = usageSpendPresentation({ tokenUsage: { opencode: { costUsd: 1.2345 } } });
  for (const [engine, name] of [['opencode', 'OpenCode'], ['mimo', 'MiMo Code'], [{ engine: 'opencode' }, 'OpenCode']]) {
    const out = render(React.createElement(SpendSection, { spend, engine }));
    assert.match(out, /Estimated spend/); assert.match(out, /≈ \$1\.23/); assert.match(out, new RegExp(`prices ${name} records`)); assert.doesNotMatch(out, /DeepSeek/);
  }
});

// main marks a per-token account's refused limits with codeDesktop.perTokenBilling; the page reads it from the answer
// itself (boot.core learns it a render later), so the empty-limits copy explains per-token billing right away.
test('the Usage page honors codeDesktop.perTokenBilling from the answer it got', async () => {
  const { usageEmptyText } = await import('../src/usage-model.mjs');
  const marked = { limits: { rateLimits: null, codeDesktop: { perTokenBilling: true } } };
  for (const [engine, name] of [['codex', 'Codex'], [{ id: 'codex', engine: 'codex', capabilities: {} }, 'Codex'], [undefined, 'Codex'], [{ engine: 'kimi', capabilities: { deleteHistory: true } }, 'Kimi Code']])
    assert.equal(usageEmptyText(usageCore(engine, marked)), `Usage on ${name} is billed per token by your provider; there are no plan usage limits.`, JSON.stringify(engine));
  assert.equal(usageEmptyText(usageCore('codex', { tokenUsage: { codeDesktop: { perTokenBilling: true } } })), 'Usage on Codex is billed per token by your provider; there are no plan usage limits.');
  // Reported capabilities are kept; an unmarked answer leaves the core as it is.
  assert.deepEqual(usageCore({ engine: 'kimi', capabilities: { deleteHistory: true } }, marked).capabilities, { deleteHistory: true, perTokenBilling: true });
  const core = { engine: 'codex', capabilities: {} };
  for (const data of [null, {}, { limits: { codeDesktop: { perTokenBilling: false } } }]) assert.equal(usageCore(core, data), core);
  assert.equal(usageEmptyText(usageCore('codex', {})), 'Usage limits are unavailable for this account or connection.');
});

test('local usage rows use the model menu names, keeping the id for the tooltip', () => {
  const names = usageModelNames([{ id: 'fixture', model: 'fixture', displayName: 'Test model' }, { model: 'anthropic/claude', displayName: ' ' }, null]);
  assert.equal(names.get('fixture'), 'Test model');
  assert.equal(names.has('anthropic/claude'), false);
  assert.equal(usageModelNames(undefined).size, 0);
});

test('By model renders compact names for Gemini, Claude, Orchestrator and preserves custom labels', () => {
  const cases = [
    ['gemini-4-neon', 'gemini-4-neon', 'Gemini Neon'],
    ['gemini-4-carbon', 'gemini-4-carbon', 'Gemini Carbon'],
    ['gemini-4-hydrogen', 'gemini-4-hydrogen', 'Gemini Hydrogen'],
    ['gemini-helium', 'gemini-helium', 'Gemini Helium'],
    ['claude-opus-5-5', 'claude-opus-5-5', 'Opus 5.5'],
    ['claude-sonnet-5-5', 'claude-sonnet-5-5', 'Sonnet 5.5'],
    ['claude-haiku-4-5', 'claude-haiku-4-5', 'Haiku 4.5'],
    ['gemini-pro-orchestrator', 'gemini-pro-orchestrator', 'Orchestrator (Carbon)'],
    ['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite', 'Gemini 3.5 Flash Lite'],
    ['gemini-pro-orchestrator-argon', 'gemini-pro-orchestrator-argon', 'Orchestrator (Argon)'],
    ['gemini-pro-orchestrator-neon', 'gemini-pro-orchestrator-neon', 'Orchestrator (Neon)'],
    ['gemini-4-neon', 'Gemini 4 Neon', 'Gemini Neon'],
    ['claude-opus-5-5', 'Claude Opus 5.5', 'Opus 5.5'],
    ['gemini-4-neon', 'My Neon', 'My Neon'],
    ['deepseek-flash', '4.1 Flash', '4.1 Flash'],
    ['mystery', 'mystery', 'mystery'],
  ];
  for (const [id, displayName, expected] of cases) {
    assert.equal(formatUsageModelName(id, displayName), expected, `${id} (${displayName})`);
  }
  const models = [
    { model: 'gemini-4-neon', displayName: 'gemini-4-neon', tokens: 6200 },
    { model: 'gemini-4-carbon', displayName: 'gemini-4-carbon', tokens: 499 },
    { model: 'gemini-4-hydrogen', displayName: 'gemini-4-hydrogen', tokens: 254 },
    { model: 'gemini-helium', displayName: 'gemini-helium', tokens: 224 },
    { model: 'claude-opus-5-5', displayName: 'claude-opus-5-5', tokens: 22 },
    { model: 'claude-sonnet-5-5', displayName: 'claude-sonnet-5-5', tokens: 2 },
    { model: 'gemini-pro-orchestrator', displayName: 'gemini-pro-orchestrator', tokens: 1 },
    { model: 'gemini-3.5-flash-lite', displayName: 'gemini-3.5-flash-lite', tokens: 1 },
    { model: 'gemini-pro-orchestrator-argon', displayName: 'gemini-pro-orchestrator-argon', tokens: 1 },
  ];
  const out = html({ breakdown: { ...breakdown('costCny', null, { priced: false }), models } });
  const labels = [...out.matchAll(/<span class="su-legend-name" title="([^"]+)">([^<]+)<\/span>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(labels.slice(-models.length), [
    ['gemini-4-neon', 'Gemini Neon'],
    ['gemini-4-carbon', 'Gemini Carbon'],
    ['gemini-4-hydrogen', 'Gemini Hydrogen'],
    ['gemini-helium', 'Gemini Helium'],
    ['claude-opus-5-5', 'Opus 5.5'],
    ['claude-sonnet-5-5', 'Sonnet 5.5'],
    ['gemini-pro-orchestrator', 'Orchestrator (Carbon)'],
    ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash Lite'],
    ['gemini-pro-orchestrator-argon', 'Orchestrator (Argon)'],
  ]);
  const renamed = render(React.createElement(CostUsage, {
    cost: usageCostPresentation({ tokenUsage: { breakdown: { ...breakdown('costCny', null, { priced: false }), models: [{ model: 'gemini-4-neon', displayName: 'gemini-4-neon', tokens: 100 }] } } }, { todayKey: day, locale: 'en-US' }),
    modelNames: new Map([['gemini-4-neon', 'My Neon']]),
    onOpenLink() {},
  }));
  assert.match(renamed, /title="gemini-4-neon">My Neon<\/span>/);
});

// B36 (c71860c77-29nOu6oI W): with the page's handlers, the per-day section carries the Chart metric (priced sources
// only; Cost disabled when no day has an estimate) and the Time range; the Cost metric measures the bars by cost.
test('time range and chart metric controls over the per-day rows', () => {
 const props = (tokenUsage, extra = {}) => ({ cost: usageCostPresentation({ tokenUsage }, { todayKey: day, locale: 'en-US', days: extra.days ?? 30 }), onOpenLink() {}, onRange() {}, onMetric() {}, ...extra });
 const priced = render(React.createElement(CostUsage, props({ breakdown: breakdown('costUsd', 0.25) })));
 assert.match(priced, /role="radiogroup" aria-label="Chart metric"/); assert.match(priced, /role="radiogroup" aria-label="Time range"/);
 assert.deepEqual([...priced.matchAll(/aria-label="(\d+d)"/g)].map(match => match[1]), ['7d', '30d', '90d']);
 assert.match(priced, /data-metric="tokens"/);
 const byCost = render(React.createElement(CostUsage, props({ breakdown: breakdown('costUsd', 0.25) }, { metric: 'cost' })));
 assert.match(byCost, /data-metric="cost"/);
 const tokensOnly = render(React.createElement(CostUsage, props({ breakdown: breakdown('costCny', null, { priced: false }) })));
 assert.doesNotMatch(tokensOnly, /Chart metric/); assert.match(tokensOnly, /aria-label="Time range"/);
 const week = render(React.createElement(CostUsage, props({ breakdown: { ...breakdown('costUsd', 0.25), daily: [] } }, { days: 7 })));
 assert.match(week, /Last 7 days/); assert.match(week, /No usage in the last 7 days\./);
 const plain = render(React.createElement(CostUsage, { cost: usageCostPresentation({ tokenUsage: { breakdown: breakdown('costUsd', 0.25) } }, { todayKey: day }), onOpenLink() {} }));
 assert.doesNotMatch(plain, /radiogroup/, 'without the page handlers, the table alone');
});

test('fallback breakdown view (Codex buckets / localStats) renders the unified Antigravity CostUsage layout', () => {
 const bucketsOnly = usageFallbackBreakdownPresentation({
  tokenUsage: { summary: { lifetimeTokens: 1200 }, dailyUsageBuckets: [{ startDate: day, tokens: 1200 }] },
 }, { todayKey: day, locale: 'en-US' });
 const outBuckets = render(React.createElement(CostUsage, { cost: bucketsOnly, onOpenLink() {}, onRange() {}, onMetric() {} }));
 assert.match(outBuckets, /su-tiles/);
 assert.match(outBuckets, /Total tokens/); assert.match(outBuckets, /Last 30 days/); assert.match(outBuckets, /Today/);
 assert.match(outBuckets, /aria-label="Time range"/);
 assert.doesNotMatch(outBuckets, /su-cost-panels|Chart metric|Estimated cost|su-footnote/);

 const singlePanel = usageFallbackBreakdownPresentation({
  localStats: { dailyModelTokens: [{ date: day, tokensByModel: { 'gpt-5.4': 500 } }], modelUsage: {} },
 }, { todayKey: day, locale: 'en-US' });
 const outSingle = render(React.createElement(CostUsage, { cost: singlePanel, modelNames: new Map([['gpt-5.4', 'GPT-5.4']]), onOpenLink() {}, onRange() {}, onMetric() {} }));
 assert.match(outSingle, /su-cost-panels" data-single="true"/);
 assert.match(outSingle, /By model/); assert.match(outSingle, /GPT-5\.4/);
 assert.doesNotMatch(outSingle, /Where the tokens go/);
 assert.match(outSingle, /Counted by OpenClaude Desktop from your sessions on this Mac\. Your provider’s bill may differ\./);
});
