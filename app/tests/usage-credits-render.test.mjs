// Codex credits on the Usage page and in the composer usage popover (the user's "Codex Usage Credit" report): the
// balance group with its monthly credit limit meter, the Limit resets rows with an inline confirmation, the limit notice with
// its remedies, and the popover's plan section ('Plan usage limits · Plus', windows, Usage credits).
import './support/official-dom-at-load.mjs'; // U-ALL-FIX-1126 integration: cds-core (wave cc3) reads document at load
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { usagePresentation, planUsageSummary } from '../src/usage-model.mjs';

const app = path.resolve(import.meta.dirname, '..');
let server, React, render, Usage, Composer;
before(async () => {
  React = (await import('react')).default;
  ({ renderToStaticMarkup: render } = await import('react-dom/server'));
  const { createServer } = await import('vite'), react = (await import('@vitejs/plugin-react')).default;
  server = await createServer({ configFile: false, root: app, plugins: [react()], server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  Usage = await server.ssrLoadModule('/src/source-usage.jsx');
  Composer = await server.ssrLoadModule('/src/source-composer.jsx');
});
after(() => server?.close());

const window = (usedPercent, windowDurationMins = 300) => ({ usedPercent, windowDurationMins, resetsAt: 1790035200 });
const limits = { ordinaryUsageAllowed: false, rateLimitsByLimitId: { codex: { planType: 'plus', primary: window(100), secondary: window(62, 10080),
  credits: { hasCredits: true, unlimited: false, balance: '1250' }, individualLimit: { limit: '500', used: '125', remainingPercent: 75, resetsAt: 1790035200 }, rateLimitReachedType: 'rate_limit_reached' } },
  rateLimitResetCredits: { availableCount: 2, credits: [
    { id: 'a', resetType: 'codexRateLimits', status: 'available', grantedAt: 1, expiresAt: 1790035200, title: 'Weekly bonus', description: 'Clears your current limits.' },
    { id: 'b', resetType: 'codexRateLimits', status: 'available', grantedAt: 1, expiresAt: null, title: null, description: null }] } };
const el = (Component, props) => render(React.createElement(Component, props));

test('credits group: balance with Current balance, then the monthly credit limit meter', () => {
  const p = usagePresentation({ limits }, { locale: 'en-US' });
  const html = el(Usage.CreditsSection, { entry: { key: 'codex', credit: p.credits[0], spend: p.spending[0] } });
  assert.match(html, /aria-label="Usage credits"/); assert.match(html, /<strong data-state="balance">1,250 credits<\/strong>/); assert.match(html, /Current balance/);
  assert.match(html, /role="meter"/); assert.match(html, /aria-valuenow="25"/); assert.match(html, /Monthly credit limit/); assert.match(html, /125 of 500 credits used/);
  const none = el(Usage.CreditsSection, { entry: { key: 'codex', credit: { key: 'codex', name: null, balance: 'No credits', state: 'none' }, spend: null } });
  assert.match(none, /data-state="none">No credits/); assert.match(none, /No credits are available for this account\./); assert.doesNotMatch(none, /role="meter"/);
  const unlimited = el(Usage.CreditsSection, { entry: { key: 'm', credit: { key: 'm', name: 'Fast', balance: 'Unlimited', state: 'unlimited' }, spend: null } });
  assert.match(unlimited, /aria-label="Fast usage credits"/); assert.match(unlimited, /Your plan includes unlimited credits\./);
});

test('limit resets: one row per kind with its expiry and Reset for free; the open row confirms its soonest reset', () => {
  // claude.ai Settings › Usage 'Limit resets' (2026-11-27): '{title} · {count}', the kind's expiry and description, a
  // per-row 'Reset for free' button, and the footnote that each button uses the reset that expires first.
  const summary = usagePresentation({ limits }, { locale: 'en-US' }).resetCredits;
  const props = { summary, eligible: true, openKey: null, onOpen() {}, onClose() {}, onConsume: async () => ({}), onConsumed() {} };
  const closed = el(Usage.ResetCreditsSection, props);
  assert.match(closed, /aria-label="Limit resets"/); assert.match(closed, />Limit resets<\/h3><span>2 available<\/span>/);
  assert.deepEqual([...closed.matchAll(/su-reset-name">([^<]*)</g)].map(m => m[1]), ['Weekly bonus · 1', 'Full reset · 1'], 'soonest-expiring kind first');
  assert.deepEqual([...closed.matchAll(/su-reset-expiry">([^<]*)</g)].map(m => m[1].replace(/ .*/, '')), ['Expires', 'Does']);
  assert.match(closed, /Clears your current limits\./); assert.match(closed, /Reset your current usage limits\./);
  assert.equal((closed.match(/>Reset for free</g) || []).length, 2); assert.doesNotMatch(closed, /<button[^>]*disabled=""/);
  assert.doesNotMatch(closed, /su-reset-toggle/, 'a kind with one reset has no expiry list to open');
  assert.match(closed, /Each button uses the reset that expires first\./); assert.doesNotMatch(closed, /role="group"/);
  const ineligible = el(Usage.ResetCreditsSection, { ...props, eligible: false });
  assert.equal((ineligible.match(/<button[^>]*disabled=""/g) || []).length, 2); assert.match(ineligible, /Sign in with ChatGPT to use a reset\./);
  const open = el(Usage.ResetCreditsSection, { ...props, openKey: summary.groups[0].key });
  assert.match(open, /role="group"/); assert.match(open, /Use this reset\?/);
  assert.deepEqual([...open.matchAll(/su-reset-option-title">([^<]*)</g)].map(m => m[1]), ['Weekly bonus'], 'the open kind’s soonest reset only');
  assert.equal((open.match(/>Reset for free</g) || []).length, 1, 'the open row trades its button for the confirmation');
  assert.match(open, /This uses one earned reset and can’t be undone\./);
  assert.ok(open.indexOf('>Cancel<') < open.indexOf('>Use reset<'), 'Cancel before Use reset');
  const two = usagePresentation({ limits: { ...limits, rateLimitResetCredits: { availableCount: 2, credits: [
    { id: 'x', status: 'available', expiresAt: 1790035200, title: 'Weekly reset', description: 'd' }, { id: 'y', status: 'available', expiresAt: 1790640000, title: 'Weekly reset', description: 'd' }] } } }, { locale: 'en-US' }).resetCredits;
  const grouped = el(Usage.ResetCreditsSection, { ...props, summary: two });
  assert.match(grouped, /su-reset-name">Weekly reset · 2</); assert.match(grouped, /su-reset-expiry">First expires /);
  assert.match(grouped, /class="su-reset-toggle" aria-expanded="false" aria-label="Show expiry dates"/); assert.doesNotMatch(grouped, /su-reset-dates/, 'dates stay folded until asked');
  const empty = el(Usage.ResetCreditsSection, { ...props, summary: { available: 0, options: [], groups: [] } });
  assert.match(empty, /0 available/); assert.match(empty, /No usage limit resets available\./); assert.doesNotMatch(empty, /<button/);
});

test('plan rows: a folded model limit opens from its window’s caret; detail lines stack', () => {
  const p = usagePresentation({ limits: { rateLimitsByLimitId: { codex: { primary: window(10), secondary: window(83, 10080) }, spark: { limitName: 'Spark', secondary: window(100, 10080) }, other: { limitName: 'Other', primary: { usedPercent: 5, windowDurationMins: 60, resetsAt: Math.floor(Date.now() / 1000) + 2 * 3600 } } } } }, { locale: 'en-US' });
  const html = el(() => React.createElement(React.Fragment, null, ...p.rows.filter(r => !r.parent).map(row => React.createElement(Usage.UsageRow, { key: row.key, row, subRows: p.rows.filter(s => s.parent === row.key) }))));
  assert.match(html, /<button type="button" class="su-row-toggle" aria-expanded="false" aria-controls="[^"]+"><span id="[^"]+" class="su-row-label">This week<\/span>/);
  assert.match(html, /class="su-row-panel"><div class="su-row-panel-clip">/, 'the panel starts closed');
  assert.match(html, /class="su-row-label">Spark<\/span>/, 'the folded row is named for its model alone');
  assert.match(html, /class="su-percent" aria-hidden="true">\d+% of Spark limit</, 'and its value names the model');
  assert.match(html, /class="su-percent" aria-hidden="true">\d+%</, 'a plan row shows the bare percent');
  assert.doesNotMatch(html, /Separate usage limit for Spark/);
  assert.match(html, /class="su-row-detail"><span>Separate usage limit for Other<\/span><span>Resets /, 'a row of its own keeps its note, the reset on the next line');
  assert.equal((html.match(/class="su-row-toggle"/g) || []).length, 1);
});

test('limit notice: reached state with the reset remedy, and a workspace member nudge', () => {
  const notice = usagePresentation({ limits }).notice;
  const html = el(Usage.UsageNotice, { notice, canReset: true, onReset() {}, onNudge: async () => ({}) });
  assert.match(html, /class="su-notice" role="status" data-tone="danger" data-kind="rate_limit_reached"/); assert.match(html, /Usage limit reached/); assert.match(html, />Use a reset…</);
  assert.doesNotMatch(html, /Notify owner|Request increase/);
  const member = usagePresentation({ limits: { rateLimits: { rateLimitReachedType: 'workspace_member_credits_depleted' } } }).notice;
  const nudge = el(Usage.UsageNotice, { notice: member, canReset: false, onReset() {}, onNudge: async () => ({}) });
  assert.match(nudge, />Notify owner</); assert.match(nudge, /Ask your workspace owner to add more\./);
});

test('composer usage popover: Plan usage limits header, windows with countdowns, credits line and See all link', () => {
  const plan = planUsageSummary(limits, { locale: 'en-US' });
  const html = el(Composer.SourceUsagePanel, { usage: { last: { totalTokens: 64000 }, modelContextWindow: 128000 }, plan, onViewUsage() {}, onSeeDetails() {} });
  // W14-code r6 复核修复: c1564829c g's header span is [sU, ' · ', aU] (three text children) and its rows' labels are
  // y / v's 'text-footnote text-primary truncate'; the link is a CDS ghost xxs "See all" button with ArrowRight.
  assert.match(html, /<span class="text-footnote text-muted-as-secondary">Plan usage limits(?:<!-- -->)? · (?:<!-- -->)?Plus<\/span>/);
  assert.match(html, /aria-label="View usage in Settings"[^>]*>(?:(?!<\/button>).)*See all/);
  assert.deepEqual([...html.matchAll(/text-footnote text-primary truncate">([^<]*)</g)].map(m => m[1]), ['Current session', 'This week', 'Usage credits']);
  assert.match(html, /<span>100%<\/span>/); assert.match(html, /125 of 500 credits used/); assert.match(html, /1,250 credits/);
  assert.equal((html.match(/role="progressbar"/g) || []).length, 4, 'context bar, two windows, the credit limit');
  assert.ok(html.indexOf('Context window') < html.indexOf('Plan usage limits') && html.indexOf('Plan usage limits') < html.indexOf('See detailed breakdown'));
  const bare = el(Composer.SourceUsagePanel, { usage: { last: { totalTokens: 64000 }, modelContextWindow: 128000 }, plan: planUsageSummary({}), onSeeDetails() {} });
  assert.doesNotMatch(bare, /Plan usage limits/, 'a core without plan limits keeps the context-only popover');
});

test('composer usage popover: hides 0% separate-model rows while keeping base windows and non-zero separate-model rows', () => {
  const multi = {
    rateLimitsByLimitId: {
      antigravity: {
        limitId: 'antigravity',
        limitName: 'Gemini Models',
        primary: { usedPercent: 0, windowDurationMins: 300, resetsAt: null },
        secondary: { usedPercent: 41, windowDurationMins: 10080, resetsAt: null },
      },
      'antigravity-claude-and-gpt-models': {
        limitId: 'antigravity-claude-and-gpt-models',
        limitName: 'Claude and GPT models',
        primary: { usedPercent: 0, windowDurationMins: 300, resetsAt: null },
        secondary: { usedPercent: 0, windowDurationMins: 10080, resetsAt: null },
      },
    },
  };
  const zeroExtra = el(Composer.SourceUsagePanel, { usage: null, plan: planUsageSummary(multi, { locale: 'en-US' }), onViewUsage() {} });
  assert.deepEqual([...zeroExtra.matchAll(/text-footnote text-primary truncate">([^<]*)</g)].map(m => m[1]), ['Current session', 'This week']);
  assert.doesNotMatch(zeroExtra, /Claude and GPT models/);

  const activeExtra = structuredClone(multi);
  activeExtra.rateLimitsByLimitId['antigravity-claude-and-gpt-models'].secondary.usedPercent = 12;
  const shown = el(Composer.SourceUsagePanel, { usage: null, plan: planUsageSummary(activeExtra, { locale: 'en-US' }), onViewUsage() {} });
  const rowLabels = [...shown.matchAll(/<span id="[^"]*" title="([^"]+)" class="[^"]*text-footnote text-primary[^"]*">/g)].map(m => m[1]);
  assert.deepEqual(rowLabels, ['Current session', 'This week', 'Claude and GPT models · This week']);
  assert.match(shown, /<span class="truncate">Claude and GPT models<\/span><span class="shrink-0 whitespace-nowrap">\u00A0· This week<\/span>/);
});

test('antigravity banked resets: per-group eligibility, ineligible reasons, and Google sign-in hint', () => {
  const agyLimits = {
    rateLimitsByLimitId: {
      antigravity: {
        limitId: 'antigravity',
        limitName: 'Gemini Models',
        primary: window(92),
        secondary: window(60, 10080),
        rateLimitReachedType: 'rate_limit_reached',
      },
      'antigravity-claude-and-gpt-models': {
        limitId: 'antigravity-claude-and-gpt-models',
        limitName: 'Claude and GPT models',
        primary: window(10),
        secondary: window(15, 10080),
      },
    },
    rateLimitResetCredits: {
      availableCount: 3,
      credits: [
        {
          id: 'reset-gemini',
          resetType: 'antigravityBankedReset',
          status: 'available',
          expiresAt: 1790035200,
          title: 'Gemini Models',
          description: 'Refills this group; weekly schedule unchanged.',
          count: 2,
        },
        {
          id: 'reset-3p',
          resetType: 'antigravityBankedReset',
          status: 'available',
          expiresAt: null,
          title: 'Claude and GPT models',
          description: 'Refills this group; weekly schedule unchanged.',
          claimable: false,
          ineligibleReason: 'usage_below_threshold',
        },
      ],
    },
  };
  const p = usagePresentation({ limits: agyLimits }, { locale: 'en-US' });
  assert.equal(p.resetCredits.available, 3);
  assert.equal(p.resetCredits.groups.length, 2);
  assert.equal(p.resetCredits.groups[0].count, 2);
  assert.equal(p.resetCredits.groups[0].claimable, undefined);
  assert.equal(p.resetCredits.groups[1].claimable, false);
  assert.equal(p.resetCredits.groups[1].ineligibleReason, 'usage_below_threshold');
  assert.equal(p.notice.reset, true);

  const props = { summary: p.resetCredits, eligible: true, engine: 'antigravity', openKey: null, onOpen() {}, onClose() {}, onConsume: async () => ({}), onConsumed() {} };
  const html = el(Usage.ResetCreditsSection, props);
  assert.match(html, /su-reset-name">Gemini Models · 2</);
  assert.match(html, /su-reset-name">Claude and GPT models · 1</);
  assert.match(html, /You still have at least 20% quota remaining\. Unused quota won’t carry over\./);
  assert.equal((html.match(/<button[^>]*disabled=""/g) || []).length, 1, 'only the ineligible group button is disabled');

  const signedOut = el(Usage.ResetCreditsSection, { ...props, eligible: false });
  assert.match(signedOut, /Sign in with Google to use a reset\./);
  assert.doesNotMatch(signedOut, /Sign in with ChatGPT/);

  // When every banked reset is ineligible (e.g. family plan manager only), UsageNotice does not advertise a usable reset.
  const managerOnly = usagePresentation({
    limits: {
      rateLimitsByLimitId: { antigravity: { primary: window(100), rateLimitReachedType: 'rate_limit_reached' } },
      rateLimitResetCredits: {
        availableCount: 1,
        credits: [{ id: 'r-mgr', status: 'available', title: 'Gemini Models', claimable: false, ineligibleReason: 'plan_manager_only' }],
      },
    },
  }, { locale: 'en-US' });
  assert.equal(managerOnly.notice.reset, false);
  const mgrHtml = el(Usage.ResetCreditsSection, { ...props, summary: managerOnly.resetCredits });
  assert.match(mgrHtml, /Only your Google One family plan manager can redeem banked resets\./);

  // Composer usage popover displays Limit resets count when banked resets are available.
  const pop = el(Composer.SourceUsagePanel, {
    usage: { last: { totalTokens: 64000 }, modelContextWindow: 128000 },
    plan: planUsageSummary(agyLimits, { locale: 'en-US' }),
    onViewUsage() {},
    onSeeDetails() {},
  });
  assert.match(pop, /data-plan-resets=""/);
  assert.match(pop, /Limit resets/);
  assert.match(pop, /3 available/);
});
