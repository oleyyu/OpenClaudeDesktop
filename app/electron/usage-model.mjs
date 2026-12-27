// Codex 0.155.1 account/rateLimits/read: absent values are unavailable, never zero.
import { coreName, coreSupports } from './core-registry.mjs';
import { t, tn } from './i18n/index.mjs';
// Labels are display text, translated here (main's tray and the renderer's Usage page both read them).
const finite = value => typeof value === 'number' && Number.isFinite(value);
const text = value => typeof value === 'string' && value.trim() ? value.trim() : null;
const clamp = value => Math.max(0, Math.min(100, value));
export function usageVariant(used) { return used >= 90 ? 'danger' : used >= 75 ? 'warning' : 'accent'; }
export function usageWindowLabel(minutes, slot) {
 if (minutes === 300) return t('Current session');
 if (minutes === 10080) return t('This week');
 // A monthly quota (ZCode's MCP and web tool calls: 30 days, reset at its nextResetTime).
 if (minutes === 43200) return t('This month');
 if (finite(minutes) && minutes > 0) {
  if (minutes % 1440 === 0) return t('{count}-day limit', {count: minutes / 1440});
  if (minutes % 60 === 0) return t('{count}-hour limit', {count: minutes / 60});
  return t('{count}-minute limit', {count: minutes});
 }
 return slot === 'primary' ? t('Primary limit') : t('Secondary limit');
}
// Reset copy, from Claude 3.6556.2's own formatters (shared-156-BLTosN8U qH/cU/fU/lU, the plan usage meters, and
// c227f4d5e-B-FYKrwT VI, the Code usage-limit band). qH: the reset rounded to the minute and the whole minutes
// left; null once it has passed (or for a missing/out-of-range date).
// zh-CN's Intl runs a weekday straight into the time ('星期六18:25'); a space goes between them, as English has.
const formatDate = (date, locale, options) => new Intl.DateTimeFormat(locale, options).formatToParts(date)
 .map((part, index, parts) => part.type === 'weekday' && parts[index + 1]?.type === 'hour' ? `${part.value} ` : part.value).join('');
function resetLeft(seconds, now) {
 if (!finite(seconds)) return null;
 const at = seconds * 1000;
 if (!Number.isFinite(new Date(at).getTime()) || at <= now) return null;
 const reset = new Date(Math.round(at / 6e4) * 6e4);
 return {reset, totalMinutes: Math.floor(Math.max(0, reset.getTime() - now) / 6e4)};
}
// cU: 'Resets {time}', a date a week or more out, else the weekday.
function resetsOn(reset, totalMinutes, locale, weekday = 'short') {
 return t('Resets {time}', {time: formatDate(reset, locale, totalMinutes >= 10080
  ? {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'} : {weekday,hour:'numeric',minute:'2-digit'})});
}
// fU: 'Resets at {time}' on the same calendar day, else cU. The window length (minutes) no longer picks the copy;
// it stays in the signature for the Usage page's callers.
// weekday: 'long' on the Usage page's weekly rows ('Resets Sunday 6:00 PM'), 'short' elsewhere.
export function usageResetLabel(seconds, minutes, locale, now = Date.now(), weekday = 'short') {
 const left = resetLeft(seconds, now);
 if (!left) return null;
 const day = date => formatDate(date, locale, {year:'numeric',month:'numeric',day:'numeric'});
 return day(left.reset) === day(new Date(now))
  ? t('Resets at {time}', {time: formatDate(left.reset, locale, {hour:'numeric',minute:'2-digit'})})
  : resetsOn(left.reset, left.totalMinutes, locale, weekday);
}
// VI (todayIso is the local YYYY-MM-DD, shared-78 FD): 'Resets at {time}' today, else 'Resets {time}' with the
// weekday and date. No passed-reset check, like VI.
const localDay = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
function bandResetLabel(seconds, {now = Date.now(), locale} = {}) {
 if (!finite(seconds)) return null;
 const date = new Date(seconds * 1000);
 if (!Number.isFinite(date.getTime())) return null;
 return localDay(date) === localDay(new Date(now))
  ? t('Resets at {time}', {time: formatDate(date, locale, {hour:'numeric',minute:'numeric'})})
  : t('Resets {time}', {time: formatDate(date, locale, {weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})});
}
// The empty limits copy, translated. A core with capabilities.perTokenBilling (DeepSeek Harness, OpenCode, MiMo, a
// ZCode API key; core is boot.core — whose reported capabilities win — a core id or an engine name) is billed per
// token by its provider: there is no plan limit to meter, not an outage. The copy names the core, never DeepSeek.
export function usageEmptyText(core) {
 return coreSupports(core, 'perTokenBilling')
  ? t('Usage on {core} is billed per token by your provider; there are no plan usage limits.', {core: coreName(core)})
  : t('Usage limits are unavailable for this account or connection.');
}
// The daily token table: the harness buckets (accountTokenUsage, ascending local YYYY-MM-DD keys) newest
// first, at most USAGE_DAILY_DAYS rows. Given todayKey it keeps the calendar days ending today, like the
// home card's 30d range (code-home.js Pw / home-model.mjs rangeCutoff), so 'Last 30 days' stays true.
export const USAGE_DAILY_DAYS = 30;
export const USAGE_DAILY_LABEL = 'Last 30 days';
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;
function dayCutoff(todayKey, days) {
 if (typeof todayKey !== 'string' || !DAY_KEY.test(todayKey)) return null;
 const [year, month, day] = todayKey.split('-').map(Number), date = new Date(year, month - 1, day - (days - 1));
 return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
// Codex's own credit formatting (codex-rs tui status/rate_limits.rs format_credit_balance / format_credit_amount):
// a positive whole or decimal balance rounds to a whole count; zero, negative or non-numeric text is not a count.
export function creditCount(raw) {
 const value = typeof raw === 'string' ? Number(raw.trim()) : typeof raw === 'number' ? raw : NaN;
 if (typeof raw === 'string' && !raw.trim()) return null;
 return Number.isFinite(value) && value > 0 ? Math.round(value) : null;
}
// format_credit_amount: a non-negative amount (a spend limit's used/limit), rounded and grouped; else null.
export function creditAmount(raw, locale) {
 const value = typeof raw === 'string' && raw.trim() ? Number(raw.trim()) : typeof raw === 'number' ? raw : NaN;
 return Number.isFinite(value) && value >= 0 ? new Intl.NumberFormat(locale).format(Math.round(value)) : null;
}
// A CreditsSnapshot as Codex's /status shows it (credit_status_row): Unlimited, '{n} credits', 'Available' when the
// balance isn't a count, and here also 'No credits' (Codex hides the row; the Usage page says so instead). A legacy
// snapshot without hasCredits keeps its balance text as data. null when the snapshot carries nothing to show.
export function creditDisplay(credit, locale) {
 if (!credit || typeof credit !== 'object') return null;
 if (credit.unlimited === true) return {value: t('Unlimited'), state: 'unlimited', count: null};
 // A bridge's money balance (credits.currency: Kimi's Booster wallet, 'CNY' / 'USD'): shown as an amount, never rounded
 // to whole credits.
 const currency = text(credit.currency), amount = typeof credit.balance === 'string' && credit.balance.trim() ? Number(credit.balance) : typeof credit.balance === 'number' ? credit.balance : NaN;
 if (currency && /^[A-Z]{3}$/.test(currency) && Number.isFinite(amount)) {
  let value;
  try { value = new Intl.NumberFormat(locale, {style: 'currency', currency}).format(amount); } catch { value = `${amount.toFixed(2)} ${currency}`; }
  return {value, state: amount > 0 ? 'balance' : 'none', count: null};
 }
 const count = creditCount(credit.balance);
 const counted = count === null ? null : {value: tn(count, '{count} credit', '{count} credits', {count: new Intl.NumberFormat(locale).format(count)}), state: 'balance', count};
 if (credit.hasCredits === true) return counted ?? {value: t('Available'), state: 'available', count: null};
 if (credit.hasCredits === false) return {value: t('No credits'), state: 'none', count: 0};
 const balance = text(credit.balance);
 return counted ?? (balance === null ? null : {value: balance, state: 'balance', count: null});
}
const usableCredits = credit => !!credit && (credit.unlimited === true || credit.hasCredits === true);
// The limit snapshots in Codex's order (status compose_rate_limit_data_many: the `codex` bucket first), from
// rateLimitsByLimitId, else the single historical rateLimits view.
export function limitEntries(limits) {
 const map = limits?.rateLimitsByLimitId;
 const entries = map && typeof map === 'object' && !Array.isArray(map) && Object.keys(map).length
  ? Object.entries(map) : limits?.rateLimits && typeof limits.rateLimits === 'object' ? [['codex', limits.rateLimits]] : [];
 // A bridge with no `codex` bucket (Kimi's 'kimi-code') reports its main plan first: that one is the base, so its
 // windows read as the plan's own and reach the composer ring, never as a 'separate usage limit'.
 const base = entries.find(([id, value]) => id === 'codex' || value?.limitId === 'codex') ?? (map && entries.length ? entries[0] : undefined);
 return {entries: base ? [base, ...entries.filter(entry => entry !== base)] : entries, base};
}
// Earned usage-limit resets (account/rateLimits/read rateLimitResetCredits; codex-rs tui chatwidget/reset_credits.rs
// reset_credit_options): the available credits soonest-expiring first, at most availableCount of them, each with the
// backend's title and description or Codex's defaults; one generic 'Full reset' (the backend picks) when the count is
// known without details. null when the core reports no reset summary.
// ZCode & Antigravity reset titles and descriptions, sent in English and translated here.
const BRIDGE_RESET_TEXT = new Set([
 '5-hour reset', 'Weekly reset', 'Resets your 5-hour usage window now.', 'Resets your weekly usage window now.',
 'Banked quota reset', 'Gemini Models', 'Claude and GPT models', 'Gemini Models reset', 'Claude and GPT models reset',
 'Refills this group; weekly schedule unchanged.',
]);
export function resetIneligibleText(reason) {
 switch (reason) {
  case 'usage_below_threshold': return t('You still have at least 20% quota remaining. Unused quota won’t carry over.');
  case 'plan_manager_only': return t('Only your Google One family plan manager can redeem banked resets.');
  default: return t('This reset isn’t available to use right now.');
 }
}
export function resetCreditsPresentation(summary, locale) {
 if (!summary || typeof summary !== 'object' || !finite(Number(summary.availableCount))) return null;
 const available = Math.max(0, Math.trunc(Number(summary.availableCount)));
 const listed = Array.isArray(summary.credits) ? summary.credits.filter(credit => credit && credit.status === 'available' && text(credit.id)) : [];
 listed.sort((a, b) => (finite(a.expiresAt) ? a.expiresAt : Infinity) - (finite(b.expiresAt) ? b.expiresAt : Infinity));
 const options = [];
 let remaining = available;
 for (const credit of listed) {
  if (remaining <= 0) break;
  const rawCount = finite(Number(credit.count)) && Number(credit.count) > 0 ? Math.trunc(Number(credit.count)) : 1;
  const count = Math.min(rawCount, remaining);
  remaining -= count;
  let detail = t('Does not expire');
  if (finite(credit.expiresAt)) {
   // Same date form as the group's 'First expires {date}' line, so the expanded list and the confirm read alike.
   const date = resetDate(credit.expiresAt, locale);
   detail = date ? t('Expires {date}', {date}) : t('Expiration unavailable');
  }
  // A bridge's English title and description (ZCode's '5-hour reset', Antigravity's banked resets) go through t(); Codex's backend text shows as sent.
  const own = (value) => (BRIDGE_RESET_TEXT.has(text(value)) ? t(text(value)) : text(value));
  const ineligible = credit.claimable === false;
  const ineligibleReason = ineligible ? (text(credit.ineligibleReason) || 'ineligible') : null;
  options.push({
   creditId: credit.id,
   title: own(credit.title) || t('Full reset'),
   detail,
   description: own(credit.description) || t('Reset your current usage limits.'),
   expiresAt: finite(credit.expiresAt) ? credit.expiresAt : null,
   ...(count > 1 ? { count } : {}),
   ...(ineligible ? { claimable: false, ...(ineligibleReason ? { ineligibleReason } : {}) } : {}),
  });
 }
 if (available > 0 && !options.length) options.push({creditId: null, title: t('Full reset'), detail: null, description: t('Reset your current usage limits.'), expiresAt: null});
 return {available, options, groups: resetGroups(options, available, locale)};
}
// claude.ai Settings › Usage 'Limit resets' (2026-11-27 live page): one row per kind of reset ('Fable reset · 2',
// 'Weekly reset · 2') with its expiry ('All expire {date}' / 'First expires {date}'), the description under it, and a
// button that uses that kind's soonest-expiring reset. Options arrive soonest first, so each group's first is the one
// used. A generic 'Full reset' (count known, no details) stands for every available reset.
const resetDate = (seconds, locale, now = Date.now()) => {
 const date = new Date(seconds * 1000);
 if (!Number.isFinite(date.getTime())) return null;
 const sameYear = date.getFullYear() === new Date(now).getFullYear();
 // The zone follows the time in every locale ('Dec 10, 2:00 PM PST', '12月10日 14:00 GMT+8'; zh-CN's Intl alone
 // would set it between the day and the time).
 const zone = new Intl.DateTimeFormat(locale, {timeZoneName: 'short'}).formatToParts(date).find(part => part.type === 'timeZoneName')?.value;
 return [formatDate(date, locale, {month: 'short', day: 'numeric', ...(sameYear ? {} : {year: 'numeric'}), hour: 'numeric', minute: '2-digit'}), zone].filter(Boolean).join(' ');
};
function resetGroups(options, available, locale) {
 const groups = [];
 for (const option of options) {
  const key = `${option.title}\u0000${option.description}`;
  let group = groups.find(entry => entry.key === key);
  if (!group) groups.push(group = {key, title: option.title, description: option.description, options: []});
  group.options.push(option);
 }
 for (const group of groups) {
  group.options.sort((a, b) => (a.claimable === false ? 1 : 0) - (b.claimable === false ? 1 : 0));
  group.count = group.options.length === 1 && group.options[0].creditId === null
   ? available
   : group.options.reduce((sum, option) => sum + (finite(option.count) && option.count > 0 ? option.count : 1), 0);
  const dates = group.options.map(option => option.expiresAt), first = dates.find(finite);
  const date = finite(first) ? resetDate(first, locale) : null;
  group.expiry = !date ? (dates.every(value => value === null) ? t('Does not expire') : t('Expiration unavailable'))
   : group.count === 1 ? t('Expires {date}', {date})
   : dates.every(value => value === first) ? t('All expire {date}', {date}) : t('First expires {date}', {date});
  group.expiries = group.options.length > 1 ? group.options.map(option => option.detail).filter(Boolean) : [];
  if (group.options.length > 0 && group.options.every(option => option.claimable === false)) {
   group.claimable = false;
   group.ineligibleReason = group.options.find(option => option.ineligibleReason)?.ineligibleReason ?? 'ineligible';
  }
 }
 return groups;
}
// The account's limit state, as Codex tells the user (tui chatwidget/turn_runtime.rs on_rate_limit_error,
// chatwidget/rate_limits.rs workspace credits, backend_banners.rs ordinaryUsageAllowed): the base bucket's
// rateLimitReachedType and spendControlReached, else ordinaryUsageAllowed false. nudge: the
// account/sendAddCreditsNudgeEmail creditType a workspace member can send to the owner. reset: an earned reset helps.
export function usageLimitNotice(limits, core = 'Codex') {
 const {base} = limitEntries(limits), snapshot = base?.[1] ?? null, type = snapshot?.rateLimitReachedType;
 const resetInfo = resetCreditsPresentation(limits?.rateLimitResetCredits);
 const resets = resetInfo && resetInfo.available > 0 && resetInfo.groups.some(group => group.claimable !== false) ? resetInfo.available : 0;
 switch (type) {
  case 'workspace_owner_credits_depleted': return {kind: type, tone: 'danger', title: t('You’re out of credits'), body: t('Your workspace is out of credits. Add credits to continue using {core}.', {core}), nudge: null, reset: false};
  case 'workspace_member_credits_depleted': return {kind: type, tone: 'danger', title: t('You’ve reached your workspace credit limit'), body: t('Your workspace is out of credits. Ask your workspace owner to add more.'), nudge: 'credits', reset: false};
  case 'workspace_owner_usage_limit_reached': return {kind: type, tone: 'danger', title: t('Usage limit reached'), body: t('You’ve reached your usage limit. Increase your limits to continue using {core}.', {core}), nudge: null, reset: false};
  case 'workspace_member_usage_limit_reached': return {kind: type, tone: 'danger', title: t('Usage limit reached'), body: t('Request a limit increase from your workspace owner to continue using {core}.', {core}), nudge: 'usage_limit', reset: false};
  case 'rate_limit_reached': return {kind: type, tone: 'danger', title: t('Usage limit reached'), body: resets > 0 ? t('You’ve reached your usage limit. Use an earned reset, or try again after your limit resets.') : t('You’ve reached your usage limit. Try again after your limit resets.'), nudge: null, reset: resets > 0};
 }
 if (snapshot?.spendControlReached === true) return {kind: 'spend_control_reached', tone: 'danger', title: t('Monthly credit limit reached'), body: t('You’ve used the credits your workspace allows each month. Ask your workspace owner to raise the limit.'), nudge: null, reset: false};
 if (limits?.ordinaryUsageAllowed === false) return usableCredits(snapshot?.credits)
  ? {kind: 'credits_in_use', tone: 'info', title: t('Using credits'), body: t('Your plan’s included usage is used up. New messages use your credits.'), nudge: null, reset: resets > 0}
  : {kind: 'ordinary_usage_blocked', tone: 'danger', title: t('Usage limit reached'), body: resets > 0 ? t('You’ve reached your usage limit. Use an earned reset, or try again after your limit resets.') : t('You’ve reached your usage limit. Try again after your limit resets.'), nudge: null, reset: resets > 0};
 return null;
}
// The backend-owned banner from the same usage read (GetAccountRateLimitsResponse.rateLimitUpsell; codex-rs tui
// backend_banners.rs BackendBanner::parse and actions.rs resolve_action). The backend owns the copy, the actions and
// the ordered fallback models; this keeps Codex's bounds and maps each CTA to what the app can do: open a ChatGPT
// page, ask the workspace owner (account/sendAddCreditsNudgeEmail), or the earned-reset picker on the Usage page.
// A CTA Codex has no client action for (desktop-only dialogs) is left out. null when the payload isn't valid.
const WORKSPACE_PLANS = new Set(['team', 'business', 'self_serve_business_prolite', 'self_serve_business_usage_based', 'enterprise', 'ent26', 'enterprise_cbp_automation', 'enterprise_cbp_usage_based', 'edu', 'edu_plus', 'edu_pro']);
const CODEX_USAGE_URL = 'https://chatgpt.com/codex/settings/usage', CODEX_WORKSPACE_USAGE_URL = 'https://chatgpt.com/admin/usage-limits/workspace';
const validSlug = slug => typeof slug === 'string' && !!slug.trim() && slug.length <= 256 && !/[\u0000-\u001f\u007f]/.test(slug);
const lineCount = value => value.split(/\r\n|\r|\n/).length;
function bannerAction(action, {requestUrl, accountId, planType}) {
 if (action === 'notify_owner' || action === 'contact_owner') return {kind: 'nudge', creditType: 'credits'};
 if (action === 'request_increase') {
  if (typeof requestUrl !== 'string' || !requestUrl) return {kind: 'nudge', creditType: 'usage_limit'};
  try {
   const url = new URL(requestUrl);
   if (!['https:', 'http:'].includes(url.protocol) || !url.hostname || url.username || url.password) return null;
   return {kind: 'url', url: url.toString()};
  } catch { return null; }
 }
 if (action === 'reset_usage') return {kind: 'reset'};
 const workspace = WORKSPACE_PLANS.has(planType);
 let destination;
 switch (action) {
  case 'add_credits': case 'buy_credits': destination = workspace ? 'https://chatgpt.com/admin/billing?codex_credit_action=add_credits' : `${CODEX_USAGE_URL}?credits_modal=true`; break;
  case 'buy_reset': destination = 'https://chatgpt.com/codex/purchase/reset'; break;
  case 'view_usage': case 'request_increase_usage_settings': destination = CODEX_USAGE_URL; break;
  case 'view_workspace_usage': case 'increase_spend_cap': destination = CODEX_WORKSPACE_USAGE_URL; break;
  case 'open_plus_pricing_web': destination = 'https://chatgpt.com/explore/plus'; break;
  case 'open_pro_pricing_web': destination = 'https://chatgpt.com/explore/pro'; break;
  case 'open_pricing_dialog': {
   const url = new URL('https://chatgpt.com/');
   url.searchParams.set('cta_tab', 'personal');
   url.searchParams.set('highlight_plan', planType === 'plus' || planType === 'prolite' ? 'pro' : 'plus');
   if (planType === 'prolite') url.searchParams.set('pro_variant', '2x');
   url.hash = 'pricing';
   destination = url.toString(); break;
  }
  default: return null;
 }
 const url = new URL(destination);
 if (url.pathname.startsWith('/admin/')) {
  if (!accountId) return null;
  url.searchParams.set('account_id', accountId);
 }
 return {kind: 'url', url: url.toString()};
}
export function backendBanner(raw, {accountId = null, planType = null} = {}) {
 if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
 const {banner_type: type, title, description, ctas, reset_at: resetAt, model_slug: modelSlug, blocked_model_slug: blocked, fallback_model_slugs: fallbacks = [], presentation = 'inline', request_url: requestUrl} = raw;
 if (typeof type !== 'string' || typeof title !== 'string' || typeof description !== 'string' || !Array.isArray(ctas)) return null;
 if (!title.trim() || title.length > 1024 || description.length > 4096 || ctas.length > 8 || lineCount(title) > 3 || lineCount(description) > 12) return null;
 if (blocked != null && !validSlug(blocked)) return null;
 if (!Array.isArray(fallbacks) || fallbacks.length > 16 || !fallbacks.every(validSlug)) return null;
 if (!['inline', 'dismissible'].includes(presentation)) return null;
 const plan = text(planType);
 const actions = ctas.flatMap(cta => {
  if (!cta || typeof cta.action !== 'string' || typeof cta.label !== 'string' || !cta.label.trim()) return [];
  const action = bannerAction(cta.action, {requestUrl, accountId: text(accountId), planType: plan});
  return action ? [{...action, label: cta.label.trim(), action: cta.action}] : [];
 });
 return {type, title: title.trim(), description: description.trim(), actions, resetAt: finite(resetAt) ? resetAt : null,
  modelSlug: validSlug(modelSlug) ? modelSlug : null, blockedModel: blocked ?? null, fallbackModels: [...fallbacks], dismissible: presentation === 'dismissible'};
}
// Codex's fallback for a blocked model (chatwidget/backend_banners.rs): when the banner blocks the session's model, the
// first fallback slug model/list lists (and not hidden from the picker) that isn't the current model. null otherwise.
export function bannerFallbackModel(banner, currentModel, models = []) {
 if (!banner || !currentModel || banner.blockedModel !== currentModel) return null;
 for (const slug of banner.fallbackModels) {
  const found = (Array.isArray(models) ? models : []).find(model => model && model.model === slug && model.hidden !== true && model.model !== currentModel);
  if (found) return found;
 }
 return null;
}
const BRIDGE_LIMIT_NAMES = new Set(['MCP & web tools', 'Claude and GPT models']);
export function usagePresentation(data, {todayKey, locale, core} = {}) {
 const limits = data?.limits;
 const {entries, base} = limitEntries(limits);
 const rows = [], credits = [], spending = [];
 for (const [id, value] of entries) {
  if (!value || typeof value !== 'object') continue;
  const isBase = id === base?.[0];
  // A bucket name a bridge sends in English (ZCode's 'MCP & web tools', Antigravity's 'Claude and GPT models') goes through t(); a backend's shows as sent.
  const name = (BRIDGE_LIMIT_NAMES.has(text(value.limitName)) ? t(text(value.limitName)) : text(value.limitName)) || text(value.normalModelSlug) || id;
  for (const slot of ['primary', 'secondary']) {
   const window = value[slot];
   if (!finite(window?.usedPercent)) continue;
   const used = clamp(window.usedPercent), label = usageWindowLabel(window.windowDurationMins, slot);
   rows.push({key:`${id}:${slot}`, label:isBase ? label : `${name} · ${label}`, windowLabel: label, used,
    minutes:window.windowDurationMins, resetsAt:window.resetsAt, variant:usageVariant(used),
    description:isBase ? null : t('Separate usage limit for {name}', {name}), name:isBase ? null : name, parent:null});
  }
  const credit = creditDisplay(value.credits, locale);
  if (credit) credits.push({key:id, name:isBase ? null : name, balance:credit.value, state:credit.state, count:credit.count});
  // SpendControlLimitSnapshot: Codex's 'Monthly credit limit' row (used = 100 - remainingPercent, '{used} of {limit}
  // credits used'); amounts that aren't numbers keep their text.
  const spend = value.individualLimit;
  if (spend && text(String(spend.limit ?? '')) && text(String(spend.used ?? ''))) {
   const usedText = creditAmount(spend.used, locale) ?? String(spend.used).trim(), limitText = creditAmount(spend.limit, locale) ?? String(spend.limit).trim();
   const percent = finite(spend.remainingPercent) ? clamp(100 - clamp(spend.remainingPercent)) : null;
   spending.push({key:id, name:isBase ? null : name, limit:spend.limit, used:spend.used, usedText, limitText, percent, variant:percent === null ? 'accent' : usageVariant(percent),
    detail:t('{used} of {limit} credits used', {used:usedText, limit:limitText}), resetsAt:spend.resetsAt, reached:value.spendControlReached === true});
  }
 }
 // claude.ai lists a model's own limit under the plan window it shares ('This week ⌄' › 'Fable'): a separate bucket's
 // row folds under the base row with the same window length; one with no such base row stays a row of its own.
 for (const row of rows) if (row.name !== null) row.parent = rows.find(base => base.name === null && finite(base.minutes) && base.minutes === row.minutes)?.key ?? null;
 const resetCredits = resetCreditsPresentation(limits?.rateLimitResetCredits, locale);
 const notice = usageLimitNotice(limits, core || 'Codex');
 const rawPlan = text(data?.account?.account?.planType) || text(base?.[1]?.planType);
 const plan = planLabel(rawPlan);
 const buckets = Array.isArray(data?.tokenUsage?.dailyUsageBuckets) ? data.tokenUsage.dailyUsageBuckets : [];
 const cutoff = dayCutoff(todayKey, USAGE_DAILY_DAYS);
 const daily = buckets.filter(b => text(b?.startDate) && finite(b.tokens) && b.tokens >= 0 && (cutoff === null || (DAY_KEY.test(b.startDate) && b.startDate >= cutoff)))
  .sort((a, b) => a.startDate < b.startDate ? 1 : a.startDate > b.startDate ? -1 : 0).slice(0, USAGE_DAILY_DAYS);
 const lifetime = data?.tokenUsage?.summary?.lifetimeTokens;
 const lifetimeTokens = finite(lifetime) && lifetime >= 0 ? lifetime : null;
 return {rows,credits,spending,resetCredits,notice,plan,daily,dailyLabel:USAGE_DAILY_LABEL,lifetimeTokens};
}

/**
 * The tokens OpenClaude Desktop counted itself (the Home stats card's object: main.cjs readCodeStats — the core's
 * codeDesktop/stats/read or this app's own ledger), for a Usage page whose core reports no daily buckets (a Codex API key
 * or custom endpoint): per day over the last 30 days, newest first, per model, and the total. Null when there is nothing.
 * @param {object | null | undefined} stats - {dailyModelTokens: [{date, tokensByModel}], modelUsage: {model: {inputTokens,…}}}
 */
export function localUsagePresentation(stats, {todayKey} = {}) {
 const days = Array.isArray(stats?.dailyModelTokens) ? stats.dailyModelTokens : [];
 const cutoff = dayCutoff(todayKey, USAGE_DAILY_DAYS);
 const byDay = new Map(), byModel = new Map();
 for (const day of days) {
  if (!DAY_KEY.test(text(day?.date)) || !day.tokensByModel || typeof day.tokensByModel !== 'object') continue;
  for (const [model, value] of Object.entries(day.tokensByModel)) {
   if (!finite(value) || value <= 0) continue;
   byModel.set(model, (byModel.get(model) ?? 0) + value);
   if (cutoff === null || day.date >= cutoff) byDay.set(day.date, (byDay.get(day.date) ?? 0) + value);
  }
 }
 const total = [...byModel.values()].reduce((sum, value) => sum + value, 0);
 if (!total) return null;
 const daily = [...byDay.entries()].map(([startDate, tokens]) => ({startDate, tokens})).sort((a, b) => a.startDate < b.startDate ? 1 : -1).slice(0, USAGE_DAILY_DAYS);
 const models = [...byModel.entries()].map(([model, tokens]) => ({model, tokens, share: tokens / total})).sort((a, b) => b.tokens - a.tokens);
 return {daily, models, total, dailyLabel: USAGE_DAILY_LABEL};
}
// Codex 0.155.1 PlanType names (product names, not translated); an unknown value keeps its text.
const PLAN_LABELS = {free:'Free',go:'Go',plus:'Plus',pro:'Pro',prolite:'Pro Lite',team:'Team',self_serve_business_prolite:'Business',self_serve_business_usage_based:'Business',business:'Business',ent26:'Enterprise',enterprise_cbp_automation:'Enterprise',enterprise_cbp_usage_based:'Enterprise',enterprise:'Enterprise',edu:'Edu',edu_plus:'Edu Plus',edu_pro:'Edu Pro'};
export function planLabel(raw) {
 const value = text(raw);
 return value && value !== 'unknown' ? PLAN_LABELS[value] || value.replaceAll('_',' ') : null;
}
// Whether a planType is a Codex PlanType id (pro, plus, business_plus…), so '{plan} plan' reads right. The bridges
// put their own sign-in names there ('Z.ai Coding Plan', 'ChatGPT Pro/Plus', OpenCode's 'OpenAI, GitHub Copilot'),
// which are shown as they are.
export function isPlanId(raw) {
 const value = text(raw);
 return !!value && value !== 'unknown' && (Object.hasOwn(PLAN_LABELS, value) || /^[a-z0-9_]+$/.test(value));
}
// Composer usage popover (c2d611398 A/N/M) and the context ring tooltip (c360a9e1c hd fe/T): the base bucket's windows
// as plan-usage rows, the credit balance, and the window to name on the ring (the fullest one, hd md planWindow).
export function planUsageSummary(limits, {locale, core, account} = {}) {
 const {rows, credits, spending, resetCredits, notice, plan} = usagePresentation({limits, account}, {locale, core});
 const top = rows.filter(row => !row.description).reduce((best, row) => best === null || row.used > best.used ? row : best, null);
 return {windows: rows, credit: credits.find(entry => entry.name === null) ?? credits[0] ?? null, spend: spending.find(entry => entry.name === null) ?? null, resetCredits, notice, top, plan};
}
// 3.6556.2 c227f4d5e F3 (2.42304.0 hd fe): '{pct}% of session limit' (R/GumoF8us) for the session window, else '{limit}:
// {pct}%' (HEmVVR1ITN). W14-code r8 r8c-03: 3.6556.2 dropped 2.42304.0's '{pct}% of 5-hour limit'.
export function planWindowSummary(row) {
 if (!row) return null;
 const percent = Math.round(row.used);
 return row.minutes === 300 ? t('{percent}% of session limit', {percent}) : t('{limit}: {percent}%', {limit: row.label, percent});
}
// shared-156 lU (2.42304.0 shared-5 sA): 'Resets in {minutes} min' within the hour, 'Resets in {hours} hr {minutes} min'
// within the day, else cU; null once the reset has passed (3.6556.2 has no 'Resets soon').
// weekday: 'long' on the Usage page's meter rows (claude.ai 'Resets Saturday 6:00 AM'), 'short' elsewhere.
export function usageResetCountdown(seconds, minutes, {now = Date.now(), locale, weekday = 'short'} = {}) {
 const left = resetLeft(seconds, now);
 if (!left) return null;
 const total = left.totalMinutes;
 if (total < 60) return t('Resets in {minutes} min', {minutes: total});
 if (total < 1440) return t('Resets in {hours} hr {minutes} min', {hours: Math.floor(total / 60), minutes: total % 60});
 return resetsOn(left.reset, total, locale, weekday);
}
// claude.ai Settings › Usage 'Heads up. At this pace you’ll run out {runOut}, before {reset}.' (19.39161.7 c54f6d7ff o+a4iwHzMh).
// The site gets runsOutAtMs from its server, paced on past weeks; a core here reports only the window's percent and reset,
// so the pace is the window's own so far: used / elapsed, projected to 100%. Only the base bucket's longest window of a
// day or more, after its first day, and only when that lands before the reset.
const DAY_MS = 864e5, DATE_RESET_MS = 6 * DAY_MS, HALF_DAY_MS = 432e5;
const calendarDay = date => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const daysFrom = (date, now) => Math.round((calendarDay(date) - calendarDay(new Date(now))) / DAY_MS);
// 19.39161.7 c54f6d7ff Y6: before 5 AM is night; morning to noon, afternoon to 5 PM, evening to 9 PM, then night.
function dayPart(date) {
 const hour = date.getHours();
 return hour < 5 ? 'night' : hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : hour < 21 ? 'evening' : 'night';
}
// 19.39161.7 c54f6d7ff a9: pull 00:00–04:59 back to the previous calendar day unless that lands before today.
function shiftEarlyNight(at, now) {
 const date = new Date(at);
 if (date.getHours() >= 5) return date;
 const shifted = new Date(at - HALF_DAY_MS);
 return calendarDay(shifted) < calendarDay(new Date(now)) ? date : shifted;
}
// 19.39161.7 c54f6d7ff kG / DF: month is 'short' for English, 'long' otherwise; >= 6 days out formats as a date.
function resetContext(resetAtMs, now, locale, runsOutAtMs) {
 if (!finite(resetAtMs)) return {kind: 'other'};
 const resetAt = new Date(resetAtMs);
 if (finite(runsOutAtMs) && calendarDay(shiftEarlyNight(runsOutAtMs, now)).getTime() === calendarDay(resetAt).getTime()) {
  return {kind: 'time', time: formatDate(resetAt, locale, {hour: 'numeric', minute: '2-digit'})};
 }
 if (resetAtMs - now >= DATE_RESET_MS) {
  const resolved = typeof locale === 'string' && locale ? locale : new Intl.DateTimeFormat().resolvedOptions().locale;
  const month = resolved === 'en' || resolved.startsWith('en-') ? 'short' : 'long';
  return {kind: 'date', date: formatDate(resetAt, locale, {month, day: 'numeric'})};
 }
 const ahead = daysFrom(resetAt, now);
 if (ahead === 0) return {kind: 'today'};
 if (ahead === 1) return {kind: 'tomorrow'};
 return {kind: 'weekday', day: formatDate(resetAt, locale, {weekday: 'long'})};
}
// 19.39161.7 c54f6d7ff JZ: reset timestamp for limit_hit copy.
function limitHitResetText(reset, now, locale) {
 return formatDate(reset, locale, {
  ...(reset.getTime() - now >= DATE_RESET_MS ? {month: 'short', day: 'numeric'} : {weekday: 'long'}),
  hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
 });
}
// ui14nP6Izz / Hot+a1Wxje / T9vK2zKTIJ: 'this afternoon', 'tomorrow night', 'Saturday morning'.
const TODAY_PART = {morning: 'this morning', afternoon: 'this afternoon', evening: 'this evening', night: 'tonight'};
const TOMORROW_PART = {morning: 'tomorrow morning', afternoon: 'tomorrow afternoon', evening: 'tomorrow evening', night: 'tomorrow night'};
const WEEKDAY_PART = {morning: '{day} morning', afternoon: '{day} afternoon', evening: '{day} evening', night: '{day} night'};
function runOutText(at, now, locale) {
 const part = dayPart(new Date(at)), day = shiftEarlyNight(at, now);
 const ahead = daysFrom(day, now);
 if (ahead <= 0) return t(TODAY_PART[part]);
 if (ahead === 1) return t(TOMORROW_PART[part]);
 if (ahead < 7) return t(WEEKDAY_PART[part], {day: formatDate(day, locale, {weekday: 'long'})});
 return formatDate(day, locale, {month: 'short', day: 'numeric'});
}
function headsUpText(runOut, resetCtx) {
 switch (resetCtx.kind) {
  case 'today': return t('Heads up. At this pace you’ll run out {runOut}, before today’s reset.', {runOut});
  case 'tomorrow': return t('Heads up. At this pace you’ll run out {runOut}, before tomorrow’s reset.', {runOut});
  case 'weekday': return t('Heads up. At this pace you’ll run out {runOut}, before {day}’s reset.', {runOut, day: resetCtx.day});
  case 'date': return t('Heads up. At this pace you’ll run out {runOut}, before the {date} reset.', {runOut, date: resetCtx.date});
  case 'time': return t('Heads up. At this pace you’ll run out {runOut}, before the {time} reset.', {runOut, time: resetCtx.time});
  default: return t('Heads up. At this pace you’ll run out {runOut}.', {runOut});
 }
}
export function usageHeadsUp(limits, {now = Date.now(), locale} = {}) {
 const snapshot = limitEntries(limits).base?.[1];
 if (!snapshot || typeof snapshot !== 'object') return null;
 const window = ['primary', 'secondary'].map(slot => snapshot[slot])
  .filter(entry => finite(entry?.usedPercent) && finite(entry?.windowDurationMins) && entry.windowDurationMins >= 1440 && finite(entry?.resetsAt))
  .sort((a, b) => b.windowDurationMins - a.windowDurationMins)[0];
 if (!window) return null;
 // The reset rounded to the minute, as the meter rows show it (resetLeft).
 const used = clamp(window.usedPercent), reset = Math.round(window.resetsAt * 1000 / 6e4) * 6e4, span = window.windowDurationMins * 6e4, elapsed = now - (reset - span);
 if (!(used > 0) || used >= 100 || reset <= now || elapsed < DAY_MS || elapsed > span) return null;
 const runsOutAt = now + elapsed * (100 - used) / used;
 if (runsOutAt >= reset) return null;
 const runOut = runOutText(runsOutAt, now, locale);
 const text = headsUpText(runOut, resetContext(reset, now, locale, runsOutAt));
 return {runsOutAt, resetsAt: reset, text};
}
// claude.ai Settings › Usage headline (19.39161.7 c54f6d7ff aZ): one line on the week, whatever its state. The site's
// server names the state (zero, fresh, early, on_track, heads_up, limit_hit); a core here reports only the weekly
// window's percent and reset, so the state is read from those. Fresh is under a tenth used; on track needs a day of
// the window behind it and a linear projection that leaves a tenth over; anything between states the percent alone.
const WEEK_MINUTES = 10080, FRESH_PERCENT = 10, ON_TRACK_PERCENT = 90;
function onTrackText(resetCtx) {
 switch (resetCtx.kind) {
  case 'today': return t('On track. You should reach today’s reset with room to spare.');
  case 'tomorrow': return t('On track. You should reach tomorrow’s reset with room to spare.');
  case 'weekday': return t('On track. You should reach {day}’s reset with room to spare.', {day: resetCtx.day});
  case 'date': return t('On track. You should reach the {date} reset with room to spare.', {date: resetCtx.date});
  default: return t('On track. You have room to spare this week.');
 }
}
function limitHitText(reset, now, locale, creditsActive) {
 if (reset === null) {
  if (creditsActive === true) return t('Limit hit. You’re now using usage credits until your week resets.');
  if (creditsActive === false) return t('Limit hit. You can send new messages when your week resets.');
  return t('Limit hit.');
 }
 const resetText = limitHitResetText(reset, now, locale);
 if (creditsActive === true) return t('Limit hit. You’re now using usage credits until your week resets {reset}.', {reset: resetText});
 if (creditsActive === false) return t('Limit hit. You can send new messages when your week resets {reset}.', {reset: resetText});
 return t('Limit hit. Your week resets {reset}.', {reset: resetText});
}
export function usageWeekLine(limits, {now = Date.now(), locale, creditsActive = null} = {}) {
 const headsUp = usageHeadsUp(limits, {now, locale});
 if (headsUp) return {state: 'heads_up', text: headsUp.text};
 const snapshot = limitEntries(limits).base?.[1];
 const window = [snapshot?.primary, snapshot?.secondary].find(entry => entry?.windowDurationMins === WEEK_MINUTES && finite(entry.usedPercent));
 if (!window) return null;
 const used = clamp(window.usedPercent), percent = Math.round(used), reset = resetLeft(window.resetsAt, now)?.reset ?? null;
 if (used >= 100) return {state: 'limit_hit', text: limitHitText(reset, now, locale, creditsActive)};
 if (used === 0) return {state: 'zero', text: t('No usage yet. 100% of your weekly limit is available.')};
 if (used < FRESH_PERCENT) return {state: 'fresh', text: t('Fresh week. {percent}% of your weekly limit used.', {percent})};
 const span = WEEK_MINUTES * 6e4, elapsed = reset === null ? 0 : now - (reset - span);
 if (elapsed < DAY_MS || elapsed > span || used * span / elapsed > ON_TRACK_PERCENT) return {state: 'early', text: t('{percent}% of your weekly limit used.', {percent})};
 return {state: 'on_track', text: onTrackText(resetContext(reset.getTime(), now, locale))};
}
// The 'now' mark on a plan meter (19.39161.7 c71860c77 rT, c54f6d7ff nJ): how far the 5-hour or weekly window has run,
// as a percent of the bar and in words. null for any other window, an unknown reset, or the window's first percent.
export function usageTimePassed(row, now = Date.now()) {
 if (row?.minutes !== 300 && row?.minutes !== WEEK_MINUTES) return null;
 const left = resetLeft(row.resetsAt, now);
 if (!left) return null;
 const minutes = row.minutes - left.totalMinutes, percent = minutes / row.minutes * 100;
 if (percent < 1) return null;
 return {percent, text: row.minutes === WEEK_MINUTES ? t('Now: day {day} of 7', {day: Math.min(7, Math.floor(minutes / 1440) + 1)})
  : minutes < 60 ? t('Now: {minutes} min of 5 hr', {minutes})
  : t('Now: {hours} hr {minutes} min of 5 hr', {hours: Math.floor(minutes / 60), minutes: minutes % 60})};
}
// A snapshot with no bound limitId and no meter/credit/limit fields (such as an empty read from formatRateLimits(null))
// is an empty shell rather than a bound 'codex' bucket, so the first rolling update for any core replaces it.
const hasRateLimitBucket = value => !!value && typeof value === 'object' && (
 !!text(value.limitId) || value.primary != null || value.secondary != null ||
 value.credits != null || value.individualLimit != null ||
 value.spendControlReached != null || !!text(value.rateLimitReachedType)
);
// account/rateLimits/updated is a sparse rolling update (AccountRateLimitsUpdatedNotification): its snapshot merges
// into the last read, keyed by limitId (codex when absent); a null field never clears a value seen before.
export function mergeRateLimits(previous, snapshot) {
 if (!snapshot || typeof snapshot !== 'object') return previous ?? null;
 if (!Object.values(snapshot).some(value => value !== null && value !== undefined && (typeof value !== 'string' || !!value.trim()))) return previous ?? null;
 const explicitId = text(snapshot.limitId), id = explicitId || 'codex';
 const prior = previous && typeof previous === 'object' ? previous : {};
 const merge = old => {const next = {...(old && typeof old === 'object' ? old : {})};for (const [key, value] of Object.entries(snapshot)) if (value !== null && value !== undefined) next[key] = value;return next;};
 const rawMap = prior.rateLimitsByLimitId && typeof prior.rateLimitsByLimitId === 'object' && !Array.isArray(prior.rateLimitsByLimitId) ? prior.rateLimitsByLimitId : null;
 const hasMapEntries = !!rawMap && Object.keys(rawMap).length > 0;
 const hasPriorBase = hasRateLimitBucket(prior.rateLimits);
 const legacyId = hasPriorBase ? (text(prior.rateLimits?.limitId) || 'codex') : null;
 const nextRateLimits = !hasPriorBase || id === legacyId ? merge(prior.rateLimits) : prior.rateLimits;
 let nextMap = prior.rateLimitsByLimitId ?? null;
 if (rawMap || explicitId || (hasPriorBase && id !== legacyId)) {
  const seed = hasMapEntries ? rawMap : (hasPriorBase ? {[legacyId]: prior.rateLimits} : {});
  nextMap = {...seed, [id]: merge(seed[id] ?? (!hasMapEntries && !hasPriorBase ? prior.rateLimits : null))};
 }
 return {...prior, rateLimits: nextRateLimits, rateLimitsByLimitId: nextMap};
}
// The notice above the composer, in the copy of Claude 3.6556.2's Code usage-limit band (c227f4d5e-B-FYKrwT $I/tL:
// 'Approaching session usage limit' / 'Approaching weekly usage limit' / 'Approaching usage limit' while approaching,
// zs (shared-3 t4) 'Session limit reached' / 'Weekly limit reached' / 'Usage limit reached' once reached, the reset
// from VI; Codex's TUI warns from 50/75/90/95%): a limit state from usageLimitNotice first, else the base bucket's
// fullest window once it passes 80%. 3.6556.2 dropped the old shared-4 '{pct} of your session limit' and the five
// 'Reached your … limit' strings. The shared-3 dE rewrite 'Resets at {time} · Session limit reached' / 'Resets {day}
// at {time} · Weekly limit reached' is GrowthBook experiment __gb__1608543032 arm "a" on the chat surface only
// ($T: Lp()==="chat"; UT: en locales), so it never shows here (E13/E49). dismissKey stays the same while the window
// and its reset do, so a dismissed notice comes back only for the next window (or a reached limit). null below it.
export const COMPOSER_USAGE_THRESHOLD = 80;
export function composerUsageNotice(limits, {core = 'Codex', locale, now = Date.now()} = {}) {
 if (!limits) return null;
 const {base} = limitEntries(limits), snapshot = base?.[1] ?? null;
 const windows = ['primary', 'secondary'].map(slot => ({slot, window: snapshot?.[slot]})).filter(entry => finite(entry.window?.usedPercent));
 const fullest = windows.reduce((best, entry) => !best || entry.window.usedPercent > best.window.usedPercent ? entry : best, null);
 const reset = fullest ? bandResetLabel(fullest.window.resetsAt, {now, locale}) : null;
 const minutes = fullest?.window.windowDurationMins;
 const limit = usageLimitNotice(limits, core);
 if (limit) {
  // zs.session / zs.weekly for the plan window that is full (Ue = W.kind), else the notice's own title.
  const planLimit = (limit.kind === 'rate_limit_reached' || limit.kind === 'ordinary_usage_blocked') && fullest?.window.usedPercent >= 100;
  const summary = planLimit && minutes === 300 ? t('Session limit reached') : planLimit && minutes === 10080 ? t('Weekly limit reached') : limit.title;
  const shown = limit.kind === 'credits_in_use' ? null : reset;
  // W12b: the band's reached detail is the reset alone (tL `J === "exceeded" && !Qe ? HI($e, et)`); remedies are its CTA
  // group (NI). A plan limit with no remedy here (no earned reset: Codex's 'Try again after your limit resets.') has no
  // CTA there either (NI variant "none"), so its body goes; a body naming a remedy (an earned reset, the workspace
  // owner, credits) stays until the host wires that remedy as a CTA (W12b report: main.jsx owns the notice actions).
  // w12c-wiring: a workspace member's request to the owner (Codex account/sendAddCreditsNudgeEmail, `nudge`) is now the
  // band's CTA (NI case "request-extra-usage": "Request usage credits", then "Request sent to admin"; main.jsx), so its
  // body goes too. An earned reset, an owner's own credits / limit and spend control have no NI counterpart; they stay.
  const lead = (limit.kind === 'rate_limit_reached' || limit.kind === 'ordinary_usage_blocked') && limit.reset !== true || limit.nudge ? null : limit.body || null;
  // A reached limit's reset is the band's live countdown (c227f4d5e tL `et = y(QF, {resetsAtSeconds: _e, absolute:
  // VI(_e, u)})`, rendered by source-session-notices.jsx through generated/usage-countdown): `lead` is the text before
  // it, `absolute` the VI text it falls back to (an hour or more out, before the first tick). `details` keeps the
  // plain-text form.
  return {kind: 'usage', level: limit.tone === 'info' ? 'info' : 'danger', summary, details: [lead, shown].filter(Boolean).join(' '),
   ...(shown ? {countdown: {resetsAtSeconds: fullest.window.resetsAt, absolute: shown, lead}} : {}),
   dismissKey: `usage:${limit.kind}:${fullest?.window.resetsAt ?? ''}`, reset: limit.reset === true, nudge: limit.nudge ?? null,
   // W14-code r8 r8c-01: credits in use is tL's active overage (`b = v.isActive && !v.isApproachingLimit`).
   ...(limit.kind === 'credits_in_use' ? {activeOverage: true} : {})};
 }
 if (!fullest || fullest.window.usedPercent < COMPOSER_USAGE_THRESHOLD) return null;
 const percent = Math.min(100, Math.round(fullest.window.usedPercent));
 const summary = minutes === 300 ? t('Approaching session usage limit')
  : minutes === 10080 ? t('Approaching weekly usage limit')
  : t('Approaching usage limit');
 // W14-code r8 r8c-02: the dismissal's window slot (tL `k` = the approaching window's name, "5h" / "7d"), the threshold
 // it passed (tL `I` = Is(C), the window's surpassed threshold: here the band's own steps, 80 and the 90 where it turns
 // danger) and how long a dismissal holds (tL `L` = the window's resets_at, seconds).
 return {kind: 'usage', level: percent >= 90 ? 'danger' : 'warning', summary, details: reset, dismissKey: `usage:${fullest.slot}:${fullest.window.resetsAt ?? ''}`, reset: false,
  window: minutes === 300 ? '5h' : minutes === 10080 ? '7d' : fullest.slot, threshold: percent >= 90 ? 90 : COMPOSER_USAGE_THRESHOLD, validUntil: finite(fullest.window.resetsAt) ? fullest.window.resetsAt : 0};
}
// When the plan limits next need reading again: the soonest window reset still ahead (ms), or null. The composer band
// counts down to it and then shows the official "Resetting…" (usage-countdown CQ), which waits for the host to read the
// limits again; nothing else re-reads them without a turn.
export function nextUsageResetAt(limits, now = Date.now()) {
 const resets = limitEntries(limits).entries.flatMap(([, snapshot]) => ['primary', 'secondary'].map(slot => snapshot?.[slot]?.resetsAt))
  .filter(value => finite(value) && value * 1000 > now).map(value => value * 1000);
 return resets.length ? Math.min(...resets) : null;
}
// W14-code r8 r8c-01 / r8c-02: where the Code usage band's dismissals persist. An approaching window's goes to
// localStorage under c2ad44bb9 r's key (`epitaxy-usage-limit-approaching-dismissed-v3:${org ?? ""}`; no account here, so
// the bare ":" suffix) as a map {[window]: {validUntil, threshold}} (tL `z((e) => ({...e, [k ?? ""]: {validUntil: L,
// threshold: I}}))`); the active overage's ("Now using usage credits") is one sessionStorage flag (tL `Ze("epitaxy-usage-
// limit-active-overage-dismissed", !1, …)`, shared-25 UG).
export const USAGE_APPROACHING_DISMISSED_KEY = (org) => `epitaxy-usage-limit-approaching-dismissed-v3:${org ?? ''}`;
export const USAGE_ACTIVE_OVERAGE_DISMISSED_KEY = 'epitaxy-usage-limit-active-overage-dismissed';
// shared-3 m_ (tL `ws(R[k ?? ""], I, L)`): a dismissal holds while the threshold has not risen past the dismissed one and
// the window has not moved past the dismissed reset.
export function usageDismissalHolds(entry, threshold, validUntil) {
 return entry !== undefined && entry !== null && threshold <= entry.threshold && validUntil <= entry.validUntil;
}
// A failed turn's usage-limit card (turn-error-model rate_limit): when the plan limit resets, from the base bucket's
// full window (or the one Codex says it reached), and whether it is still in force (then 'Try again' can't help).
export function usageLimitReset(limits, {now = Date.now(), locale} = {}) {
 const {base} = limitEntries(limits), snapshot = base?.[1] ?? null;
 if (!snapshot) return null;
 const windows = ['primary', 'secondary'].map(slot => snapshot[slot]).filter(window => finite(window?.usedPercent));
 const full = windows.filter(window => window.usedPercent >= 100);
 const reached = !!snapshot.rateLimitReachedType || limits?.ordinaryUsageAllowed === false;
 const pick = (full.length ? full : reached ? windows : []).reduce((best, window) => !best || (finite(window.resetsAt) && (!finite(best.resetsAt) || window.resetsAt > best.resetsAt)) ? window : best, null);
 if (!pick) return null;
 const future = finite(pick.resetsAt) && pick.resetsAt * 1000 > now;
 return {label: future ? usageResetCountdown(pick.resetsAt, pick.windowDurationMins, {now, locale}) : null, active: future || (reached && !finite(pick.resetsAt)),
  // When it resets (ms), for the card's 'Auto-continue when limits reset'.
  resetsAtMs: future ? pick.resetsAt * 1000 : null};
}
