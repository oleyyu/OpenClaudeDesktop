// The Usage page's token and cost view, from the extension fields a core sends beside the Codex fields of
// account/usage/read (read generically, never by which core runs):
//   tokenUsage.deepseek   DeepSeek Harness (harness usage.js deepseekUsage): estimated CNY at DeepSeek's official
//                         peak/off-peak prices (or the custom prices from Settings › Models), plus a Platform link.
//   tokenUsage.breakdown  the core-neutral form of the same shape (acp-bridge usage.js): totals for all time, the
//                         last 30 days and today, models and days; `priced: false` when the agent reports no prices.
//   Costs per source: `costCny` (CNY) or `costUsd` (USD), or `cost` with a `currency` code.
// usageCostPresentation turns one of those into tiles, a breakdown, models and days; absent or malformed (the Codex
// core, fixtures) -> null, and SourceUsage keeps the limits layout. usageSpendPresentation reads a bare all-time
// spend some cores report instead (opencode-bridge usage.js `opencode: {costUsd}`; any `tokenUsage.<key>` record
// with a top-level cost), shown in the limits layout.
import { compactTokens, formatDayKey } from "./home-model.mjs";
import { t } from "../electron/i18n/index.mjs";
import { bareModelId, modelFamily } from "../electron/prefs/model-families.mjs";

export const COST_DAILY_DAYS = 30;
// c71860c77-29nOu6oI B: the Usage page's Time range (7d / 30d / 90d) over the per-day history the core reports.
export const USAGE_RANGE_DAYS = Object.freeze([7, 30, 90]);
// English sources, rendered through t() (zh-CN keeps the original Chinese copy).
export const COST_FOOTNOTE = "Estimated at DeepSeek’s official peak and off-peak prices; your DeepSeek Platform bill is authoritative.";
// account/usage/read deepseek.customPrices: the estimate used the prices from Settings › Models.
export const CUSTOM_COST_FOOTNOTE = "Estimated at the prices you set in Settings › Models; your DeepSeek Platform bill is authoritative.";
export const DEEPSEEK_USAGE_URL = "https://platform.deepseek.com/usage";
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;
const count = (value) => (Number.isSafeInteger(value) && value >= 0 ? value : 0);
const money = (value) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null);
const isRecord = (value) => !!value && typeof value === "object" && !Array.isArray(value);

const CURRENCY_SYMBOLS = Object.freeze({ CNY: "¥", USD: "$" });
/** An amount in its source's currency: 2 decimals, 4 below 0.01 (never a misleading 0.00 for real spend); null -> "—". */
export function formatMoney(value, currency = "CNY", locale) {
  const amount = money(value);
  if (amount === null) return "—";
  const digits = amount > 0 && amount < 0.01 ? 4 : 2;
  const number = amount.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const code = typeof currency === "string" && /^[A-Z]{3}$/.test(currency) ? currency : "CNY";
  return CURRENCY_SYMBOLS[code] ? `${CURRENCY_SYMBOLS[code]}${number}` : `${number} ${code}`;
}
/** Exact count for titles/tooltips. */
export const formatTokenCount = (value, locale) => new Intl.NumberFormat(locale).format(count(value));

// A record's currency: an explicit `currency` code, else the suffix of the cost fields it carries.
function currencyOf(value) {
  if (!isRecord(value)) return null;
  if (typeof value.currency === "string" && /^[A-Z]{3}$/.test(value.currency)) return value.currency;
  for (const [key, amount] of Object.entries(value)) {
    const match = /(?:^c|C)ost(Cny|Usd)$/.exec(key);
    if (match && money(amount) !== null) return match[1].toUpperCase();
  }
  return null;
}
// One cost field of a record in its currency (`<prefix>CostCny`, `<prefix>CostUsd` or `<prefix>Cost`).
function costField(value, prefix, currency) {
  const base = prefix ? `${prefix}Cost` : "cost";
  const suffix = currency === "USD" ? "Usd" : currency === "CNY" ? "Cny" : "";
  return money(value?.[base + suffix]) ?? money(value?.[base]);
}
function totals(value, currency) {
  if (!isRecord(value)) return null;
  const inputTokens = count(value.inputTokens), cacheReadTokens = count(value.cacheReadTokens),
    cacheWriteTokens = count(value.cacheWriteTokens), outputTokens = count(value.outputTokens);
  return {
    tokens: count(value.tokens), inputTokens, cacheReadTokens, cacheWriteTokens, outputTokens,
    unpricedTokens: count(value.unpricedTokens), cost: costField(value, "", currency),
    inputCost: costField(value, "input", currency), cacheReadCost: costField(value, "cacheRead", currency), outputCost: costField(value, "output", currency),
  };
}
function dayCutoff(todayKey, days) {
  if (typeof todayKey !== "string" || !DAY_KEY.test(todayKey)) return null;
  const [year, month, day] = todayKey.split("-").map(Number), date = new Date(year, month - 1, day - (days - 1));
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
const share = (part, whole) => (whole > 0 ? Math.max(0, Math.min(1, part / whole)) : 0);

/**
 * @returns {null | {
 *   source: 'deepseek' | 'breakdown' | 'buckets' | 'local', currency: string, priced: boolean,
 *   tiles: {key: string, label: string, tokens: number, cost: number | null, partial: boolean}[],
 *   categories: {key: string, label: string, tokens: number, cost: number | null, share: number}[],
 *   categoryBasis: 'cost' | 'tokens',
 *   models: {key: string, name: string, tokens: number, cost: number | null, share: number}[],
 *   daily: {date: string, label: string, tokens: number, cost: number | null, share: number, costShare: number}[],
 *   range: 7 | 30 | 90, dailyPriced: boolean,
 *   partial: boolean, customPrices: boolean, usageUrl: string | null,
 *   localBreakdown?: boolean,
 * }}
 *   priced: the source carries costs (false: tokens only, the page hides the cost columns).
 *   usageUrl: the DeepSeek Platform usage page for the `deepseek` source, else null.
 */
export function usageCostPresentation(data, { todayKey, locale, days: rangeDays = COST_DAILY_DAYS } = {}) {
  const range = USAGE_RANGE_DAYS.includes(rangeDays) ? rangeDays : COST_DAILY_DAYS;
  const usage = data?.tokenUsage;
  const kind = isRecord(usage?.deepseek) ? "deepseek" : isRecord(usage?.breakdown) ? "breakdown" : null;
  if (!kind) return null;
  const source = usage[kind];
  const currency = currencyOf(source) ?? [source.allTime, source.last30Days, source.today].map(currencyOf).find(Boolean) ?? (kind === "deepseek" ? "CNY" : "USD");
  const all = totals(source.allTime, currency), recent = totals(source.last30Days, currency), today = totals(source.today, currency);
  if (!all || !recent || !today) return null;
  const priced = source.priced !== false && [all, recent, today].some((value) => value.cost !== null);
  const tile = (key, label, value) => ({ key, label, tokens: value.tokens, cost: value.cost, partial: value.unpricedTokens > 0 && value.cost !== null });
  const tiles = [tile("all", t("Total tokens"), all), tile("30d", t("Last 30 days"), recent), tile("today", t("Today"), today)];
  // Where the cost goes (all time): cache writes are billed as cache-miss input, so they join Input.
  // A source with a total cost but none per category (OpenCode prices a step, not its parts) splits by tokens.
  const pricedTotal = all.cost ?? 0;
  const categoryBasis = pricedTotal > 0 && [all.inputCost, all.cacheReadCost, all.outputCost].some((value) => value !== null) ? "cost" : "tokens";
  const categories = [
    { key: "input", label: t("Input"), tokens: all.inputTokens + all.cacheWriteTokens, cost: all.inputCost },
    { key: "cached", label: t("Cached input"), tokens: all.cacheReadTokens, cost: all.cacheReadCost },
    { key: "output", label: t("Output"), tokens: all.outputTokens, cost: all.outputCost },
  ].map((entry) => ({ ...entry, share: categoryBasis === "cost" ? share(entry.cost ?? 0, pricedTotal) : share(entry.tokens, all.tokens) }));
  const models = (Array.isArray(source.models) ? source.models : [])
    .filter((entry) => isRecord(entry) && typeof entry.model === "string" && count(entry.tokens) > 0)
    .map((entry) => ({ key: entry.model, name: typeof entry.displayName === "string" && entry.displayName.trim() ? entry.displayName.trim() : entry.model,
      tokens: count(entry.tokens), cost: costField(entry, "", currency) }))
    .sort((left, right) => right.tokens - left.tokens);
  const modelMax = models.reduce((max, entry) => Math.max(max, entry.tokens), 0);
  const cutoff = dayCutoff(todayKey, range);
  const days = (Array.isArray(source.daily) ? source.daily : [])
    .filter((entry) => isRecord(entry) && typeof entry.date === "string" && DAY_KEY.test(entry.date) && count(entry.tokens) > 0
      && (cutoff === null || (entry.date >= cutoff && entry.date <= todayKey)))
    .sort((left, right) => (left.date < right.date ? 1 : left.date > right.date ? -1 : 0))
    .slice(0, range);
  const dayMax = days.reduce((max, entry) => Math.max(max, count(entry.tokens)), 0);
  const dayCostMax = days.reduce((max, entry) => Math.max(max, costField(entry, "", currency) ?? 0), 0);
  const usageUrl = kind !== "deepseek" ? null
    : typeof data?.account?.deepseek?.links?.usageUrl === "string" && /^https:\/\/platform\.deepseek\.com\//.test(data.account.deepseek.links.usageUrl)
      ? data.account.deepseek.links.usageUrl : DEEPSEEK_USAGE_URL;
  return {
    source: kind,
    currency,
    priced,
    tiles,
    categories,
    categoryBasis,
    models: models.map((entry) => ({ ...entry, share: share(entry.tokens, modelMax) })),
    daily: days.map((entry) => ({ date: entry.date, label: formatDayKey(entry.date, locale), tokens: count(entry.tokens), cost: costField(entry, "", currency),
      share: share(count(entry.tokens), dayMax), costShare: share(costField(entry, "", currency) ?? 0, dayCostMax) })),
    // The time range shown, and whether any day in it carries a cost (W v: else the Cost metric is disabled).
    range,
    dailyPriced: priced && days.some((entry) => costField(entry, "", currency) !== null),
    partial: priced && all.unpricedTokens > 0,
    customPrices: source.customPrices === true,
    usageUrl,
  };
}

/**
 * Synthesize the Antigravity/CostUsage presentation (`tiles`, `categories`, `models`, `daily` with 7d/30d/90d range)
 * for cores whose `account/usage/read` does not provide `deepseek` or `breakdown` (e.g., Codex native app-server
 * returning `dailyUsageBuckets`, or any core falling back to client-counted `localStats`).
 * Returns `null` when neither valid `YYYY-MM-DD` daily buckets (or positive lifetime total) nor positive `localStats` exist.
 */
export function usageFallbackBreakdownPresentation(data, { todayKey, locale, days: rangeDays = COST_DAILY_DAYS } = {}) {
  const range = USAGE_RANGE_DAYS.includes(rangeDays) ? rangeDays : COST_DAILY_DAYS;
  const hasToday = typeof todayKey === "string" && DAY_KEY.test(todayKey);
  const cutoffRange = hasToday ? dayCutoff(todayKey, range) : null;
  const cutoff30 = hasToday ? dayCutoff(todayKey, COST_DAILY_DAYS) : null;

  // 1. Collect per-model and per-category stats from client-counted `localStats` (if present).
  const stats = isRecord(data?.localStats) ? data.localStats : null;
  const localByDay = new Map();
  const localByModel = new Map();
  if (Array.isArray(stats?.dailyModelTokens)) {
    for (const day of stats.dailyModelTokens) {
      if (!isRecord(day) || typeof day.date !== "string" || !DAY_KEY.test(day.date) || !isRecord(day.tokensByModel)) continue;
      for (const [model, raw] of Object.entries(day.tokensByModel)) {
        const value = count(raw);
        if (value <= 0) continue;
        localByDay.set(day.date, (localByDay.get(day.date) ?? 0) + value);
        localByModel.set(model, (localByModel.get(model) ?? 0) + value);
      }
    }
  }
  let inputSum = 0, cachedSum = 0, outputSum = 0;
  const usageByModel = new Map();
  if (isRecord(stats?.modelUsage)) {
    for (const [model, entry] of Object.entries(stats.modelUsage)) {
      if (!isRecord(entry)) continue;
      const input = count(entry.inputTokens) + count(entry.cacheCreationInputTokens);
      const cached = count(entry.cacheReadInputTokens);
      const output = count(entry.outputTokens);
      inputSum += input;
      cachedSum += cached;
      outputSum += output;
      const total = input + output;
      if (total > 0) usageByModel.set(model, (usageByModel.get(model) ?? 0) + total);
    }
  }
  const modelMap = localByModel.size > 0 ? localByModel : usageByModel;
  const modelsRaw = [...modelMap.entries()]
    .filter(([key, tokens]) => typeof key === "string" && key.length > 0 && tokens > 0)
    .sort((a, b) => b[1] - a[1]);
  const modelMax = modelsRaw.reduce((max, [, tokens]) => Math.max(max, tokens), 0);
  const models = modelsRaw.map(([key, tokens]) => ({ key, name: key, tokens, cost: null, share: share(tokens, modelMax) }));
  const categoryTotal = inputSum + cachedSum + outputSum;
  const categories = categoryTotal > 0
    ? [
        { key: "input", label: t("Input"), tokens: inputSum, cost: null },
        { key: "cached", label: t("Cached input"), tokens: cachedSum, cost: null },
        { key: "output", label: t("Output"), tokens: outputSum, cost: null },
      ].map((entry) => ({ ...entry, share: share(entry.tokens, categoryTotal) }))
    : [];
  const localTotal = [...localByDay.values()].reduce((sum, value) => sum + value, 0);

  // 2. Collect authoritative daily buckets from `account/usage/read` (Codex native app-server, etc.).
  const rawBuckets = Array.isArray(data?.tokenUsage?.dailyUsageBuckets) ? data.tokenUsage.dailyUsageBuckets : [];
  const bucketByDay = new Map();
  let invalidBucketKey = false;
  for (const bucket of rawBuckets) {
    if (!isRecord(bucket) || typeof bucket.startDate !== "string") continue;
    if (!DAY_KEY.test(bucket.startDate)) {
      invalidBucketKey = true;
      continue;
    }
    const tokens = count(bucket.tokens);
    bucketByDay.set(bucket.startDate, (bucketByDay.get(bucket.startDate) ?? 0) + tokens);
  }
  const rawLifetime = data?.tokenUsage?.summary?.lifetimeTokens;
  const lifetime = typeof rawLifetime === "number" && Number.isSafeInteger(rawLifetime) && rawLifetime >= 0 ? rawLifetime : null;
  const bucketTotal = [...bucketByDay.values()].reduce((sum, value) => sum + value, 0);

  // Keep unknown non-date fixture labels in the legacy table rather than dropping them.
  if (invalidBucketKey && bucketByDay.size === 0 && localTotal === 0) return null;

  const useBuckets = bucketByDay.size > 0 || (lifetime !== null && lifetime > 0);
  const useLocal = !useBuckets && localTotal > 0;
  if (!useBuckets && !useLocal) return null;

  const dayMap = useBuckets ? bucketByDay : localByDay;
  const allTimeTokens = useBuckets ? (lifetime !== null ? lifetime : bucketTotal) : localTotal;
  let last30DaysTokens = 0;
  let todayTokens = 0;
  for (const [date, tokens] of dayMap.entries()) {
    if (!hasToday || (date >= cutoff30 && date <= todayKey)) last30DaysTokens += tokens;
    if (hasToday && date === todayKey) todayTokens += tokens;
  }
  const days = [...dayMap.entries()]
    .filter(([date, tokens]) => tokens > 0 && (!hasToday || (date >= cutoffRange && date <= todayKey)))
    .sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0))
    .slice(0, range);
  const dayMax = days.reduce((max, [, tokens]) => Math.max(max, tokens), 0);

  const tile = (key, label, tokens) => ({ key, label, tokens, cost: null, partial: false });
  return {
    source: useBuckets ? "buckets" : "local",
    currency: "USD",
    priced: false,
    tiles: [
      tile("all", t("Total tokens"), allTimeTokens),
      tile("30d", t("Last 30 days"), last30DaysTokens),
      tile("today", t("Today"), todayTokens),
    ],
    categories,
    categoryBasis: "tokens",
    models,
    daily: days.map(([date, tokens]) => ({
      date,
      label: formatDayKey(date, locale),
      tokens,
      cost: null,
      share: share(tokens, dayMax),
      costShare: 0,
    })),
    range,
    dailyPriced: false,
    partial: false,
    customPrices: false,
    usageUrl: null,
    localBreakdown: useLocal || models.length > 0 || categories.length > 0,
  };
}

/**
 * A bare all-time spend a core reports beside the Codex fields (opencode-bridge `opencode: {costUsd}`): the first
 * `tokenUsage.<key>` record, other than the full breakdowns above, with a top-level cost. null when there is none.
 * @returns {null | {key: string, currency: string, allTime: number}}
 */
export function usageSpendPresentation(data) {
  const usage = data?.tokenUsage;
  if (!isRecord(usage)) return null;
  for (const [key, value] of Object.entries(usage)) {
    if (key === "deepseek" || key === "breakdown" || key === "summary" || !isRecord(value)) continue;
    const currency = currencyOf(value);
    const amount = currency ? costField(value, "", currency) : null;
    if (amount !== null) return { key, currency, allTime: amount };
  }
  return null;
}

export { compactTokens };

const GEMINI_TIER_WORDS = new Set([
  "pro", "flash", "lite", "ultra", "nano", "mini", "exp", "preview",
  "thinking", "image", "audio", "tts", "embed", "embedding", "vision",
  "live", "chat", "code", "coder", "computer", "robotics",
]);
const ORCHESTRATOR_NAMES = Object.freeze({
  "gemini-pro-orchestrator": "Orchestrator (Carbon)",
  "gemini-pro-orchestrator-neon": "Orchestrator (Neon)",
  "gemini-pro-orchestrator-argon": "Orchestrator (Argon)",
});
const titleWord = (word) => (word ? word.charAt(0).toUpperCase() + word.slice(1) : "");

function compactUsageFamilyName(id) {
  const bare = bareModelId(id);
  if (!bare) return null;
  if (Object.hasOwn(ORCHESTRATOR_NAMES, bare)) return ORCHESTRATOR_NAMES[bare];
  const orchMatch = /^gemini-(?:pro-)?orchestrator-(.+)$/.exec(bare);
  if (orchMatch) {
    const variant = orchMatch[1].split(/[-_]+/).filter(Boolean).map(titleWord).join(" ");
    if (variant) return `Orchestrator (${variant})`;
  }
  const family = modelFamily(id);
  if (!family) return null;
  if (family.family === "claude") return family.name.replace(/^Claude (?=[A-Z])/, "");
  if (family.family === "gemini") {
    const codename = /^gemini-\d+(?:\.\d+)?-([a-z]+)(?:-(.+))?$/.exec(bare);
    if (codename && !GEMINI_TIER_WORDS.has(codename[1])) {
      const rest = codename[2] ? modelFamily(`gemini-${codename[2]}`)?.name.replace(/^Gemini\s*/, "") : "";
      return rest ? `Gemini ${titleWord(codename[1])} ${rest}` : `Gemini ${titleWord(codename[1])}`;
    }
    return family.name;
  }
  return family.name;
}

/**
 * Compact display label for Usage model rows ("Gemini Neon", "Opus 5.5", "Orchestrator (Carbon)", etc.).
 * Preserves explicit provider short labels (e.g. "4.1 Flash") and custom user renames, while shortening
 * raw IDs and default catalog names.
 */
export function formatUsageModelName(id, displayName) {
  const rawId = typeof id === "string" ? id.trim() : "";
  const shown = typeof displayName === "string" ? displayName.trim() : "";
  const compact = rawId ? compactUsageFamilyName(rawId) : null;
  const full = rawId ? modelFamily(rawId)?.name ?? null : null;
  if (shown && shown !== rawId) {
    if (compact && full && shown === full) return compact;
    return shown;
  }
  return compact || shown || rawId;
}

const clampPercent = (value) => Math.max(0, Math.min(100, Math.round(value * 10) / 10));

function parseResetEpochSec(raw) {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    const sec = raw > 1e12 ? Math.floor(raw / 1000) : Math.floor(raw);
    return sec > 0 ? sec : null;
  }
  if (typeof raw !== "string" || !raw.trim()) return null;
  const trimmed = raw.trim();
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num <= 0) return null;
    return num > 1e12 ? Math.floor(num / 1000) : Math.floor(num);
  }
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : null;
}

function parseQuotaUsedPercent(entry) {
  if (!isRecord(entry)) return null;
  const directRaw = entry.usedPercent ?? entry.used_percentage ?? entry.used_percent;
  if (directRaw !== undefined && directRaw !== null && directRaw !== "") {
    const num = typeof directRaw === "number" ? directRaw : Number(directRaw);
    if (Number.isFinite(num)) return clampPercent(num);
  }
  const remFracRaw = entry.remainingFraction ?? entry.remaining_fraction;
  if (remFracRaw !== undefined && remFracRaw !== null && remFracRaw !== "") {
    const num = typeof remFracRaw === "number" ? remFracRaw : Number(remFracRaw);
    if (Number.isFinite(num)) {
      const clampedFrac = Math.max(0, Math.min(1, num));
      return clampPercent((1 - clampedFrac) * 100);
    }
  }
  const remPctRaw = entry.remainingPercent ?? entry.remaining_percentage;
  if (remPctRaw !== undefined && remPctRaw !== null && remPctRaw !== "") {
    const num = typeof remPctRaw === "number" ? remPctRaw : Number(remPctRaw);
    if (Number.isFinite(num)) {
      return clampPercent(100 - Math.max(0, Math.min(100, num)));
    }
  }
  return null;
}

function parseFlatQuotaWindow(entry, defaultMinutes) {
  if (!isRecord(entry)) return null;
  const usedPercent = parseQuotaUsedPercent(entry);
  if (usedPercent === null) return null;
  const rawMins = entry.windowDurationMins ?? entry.window_duration_mins;
  const mins = typeof rawMins === "number" && Number.isFinite(rawMins) && rawMins > 0 ? rawMins : defaultMinutes;
  const resetsAt = parseResetEpochSec(entry.resetsAt ?? entry.resets_at ?? entry.resetTime ?? entry.reset_time);
  return { usedPercent, windowDurationMins: mins, resetsAt };
}

/**
 * Convert Antigravity Cloud statusLine `telemetry.quota` (either `groups[].buckets[]` or flat 5h/weekly
 * window objects) into OpenClaude's canonical `{ rateLimits, rateLimitsByLimitId }` format consumed by
 * `planUsageSummary` and `usagePresentation`. Returns `null` if no valid numeric window is present.
 */
export function cloudTelemetryToPlanLimits(quota, { planTier = null } = {}) {
  if (!isRecord(quota)) return null;
  let summary = quota;
  if (isRecord(summary.command?.data)) summary = summary.command.data;
  if (isRecord(summary.response)) summary = summary.response;
  if (isRecord(summary.quotaSummary)) summary = summary.quotaSummary;
  if (isRecord(summary.quota_summary)) summary = summary.quota_summary;
  if (!isRecord(summary)) return null;

  const cleanPlan = typeof planTier === "string" && planTier.trim() ? planTier.trim() : null;

  if (Array.isArray(summary.groups) && summary.groups.length > 0) {
    const parsedGroups = [];
    for (const group of summary.groups) {
      if (!isRecord(group)) continue;
      const rawName = group.displayName ?? group.display_name ?? group.name;
      const name = typeof rawName === "string" && rawName.trim() ? rawName.trim() : "Antigravity";
      const buckets = Array.isArray(group.buckets) ? group.buckets : [];
      const entry = { name, primary: null, secondary: null };
      for (const bucket of buckets) {
        if (!isRecord(bucket)) continue;
        const usedPercent = parseQuotaUsedPercent(bucket);
        if (usedPercent === null) continue;
        const resetsAt = parseResetEpochSec(bucket.resetTime ?? bucket.reset_time ?? bucket.resetsAt ?? bucket.resets_at);
        const win = String(bucket.window ?? bucket.displayName ?? bucket.display_name ?? bucket.name ?? bucket.bucketId ?? bucket.bucket_id ?? "").toLowerCase();
        if (/5[\s_-]?h|five[\s_-]?hour/.test(win)) {
          entry.primary = { usedPercent, windowDurationMins: 300, resetsAt };
        } else if (/week|7[\s_-]?d|7[\s_-]?day/.test(win)) {
          entry.secondary = { usedPercent, windowDurationMins: 10080, resetsAt };
        } else if (!entry.primary) {
          entry.primary = { usedPercent, windowDurationMins: null, resetsAt };
        } else if (!entry.secondary) {
          entry.secondary = { usedPercent, windowDurationMins: null, resetsAt };
        }
      }
      if (entry.primary || entry.secondary) parsedGroups.push(entry);
    }
    if (parsedGroups.length > 0) {
      const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "other";
      const ordered = [...parsedGroups].sort((a, b) => (/gemini/i.test(b.name) ? 1 : 0) - (/gemini/i.test(a.name) ? 1 : 0));
      const rateLimitsByLimitId = {};
      let firstSnapshot = null;
      for (const group of ordered) {
        const limitId = `antigravity-${slug(group.name)}`;
        const reached = (group.primary?.usedPercent >= 100 || group.secondary?.usedPercent >= 100) ? "rate_limit_reached" : null;
        const snap = {
          limitId,
          limitName: group.name,
          primary: group.primary,
          secondary: group.secondary,
          planType: cleanPlan,
          credits: null,
          ...(reached ? { rateLimitReachedType: reached } : {}),
        };
        rateLimitsByLimitId[limitId] = snap;
        if (!firstSnapshot) firstSnapshot = snap;
      }
      return { rateLimits: firstSnapshot, rateLimitsByLimitId };
    }
  }

  const primary = parseFlatQuotaWindow(summary.five_hour ?? summary.fiveHour ?? summary.session ?? summary.primary, 300);
  const secondary = parseFlatQuotaWindow(summary.weekly ?? summary.seven_day ?? summary.sevenDay ?? summary.secondary, 10080);
  if (!primary && !secondary) return null;
  const reached = (primary?.usedPercent >= 100 || secondary?.usedPercent >= 100) ? "rate_limit_reached" : null;
  const snap = {
    limitId: "antigravity-cloud",
    limitName: "Antigravity Cloud",
    primary,
    secondary,
    planType: cleanPlan,
    credits: null,
    ...(reached ? { rateLimitReachedType: reached } : {}),
  };
  return { rateLimits: snap, rateLimitsByLimitId: { "antigravity-cloud": snap } };
}

function nonNegInt(raw) {
  if (typeof raw !== "number" && typeof raw !== "string") return 0;
  const num = typeof raw === "number" ? raw : Number(raw);
  return Number.isFinite(num) && num > 0 ? Math.trunc(num) : 0;
}

/**
 * Aggregate live Antigravity Cloud session token usage across active sessions & snapshots.
 * Returns `null` when no Cloud session has reported any tokens yet.
 */
export function summarizeCloudSessionUsage(cloudSessions = [], cloudSnapshots = {}) {
  if (!Array.isArray(cloudSessions) || cloudSessions.length === 0) return null;
  const seen = new Set();
  const byModel = new Map();
  let inputTokens = 0, outputTokens = 0, cachedInputTokens = 0, totalTokens = 0, sessionCount = 0;

  for (const session of cloudSessions) {
    if (!session || typeof session !== "object" || !session.id || seen.has(session.id)) continue;
    seen.add(session.id);
    const snap = cloudSnapshots instanceof Map ? cloudSnapshots.get(session.id) : cloudSnapshots?.[session.id];
    const cw = snap?.telemetry?.context_window ?? session.contextWindow ?? session.telemetry?.context_window ?? null;
    if (!isRecord(cw)) continue;

    const input = nonNegInt(cw.total_input_tokens ?? cw.inputTokens);
    const output = nonNegInt(cw.total_output_tokens ?? cw.outputTokens);
    const cached = nonNegInt(cw.cached_input_tokens ?? cw.cacheReadTokens ?? cw.cachedInputTokens ?? cw.current_usage?.cache_read_input_tokens);
    const sum = input + output;
    const sessionTotal = sum > 0 ? sum : nonNegInt(cw.total_tokens ?? cw.totalTokens);
    if (sessionTotal <= 0) continue;

    sessionCount += 1;
    inputTokens += input;
    outputTokens += output;
    cachedInputTokens += cached;
    totalTokens += sessionTotal;

    const rawModel = snap?.telemetry?.model ?? session.model;
    const defaultCloudModelName = t("Antigravity Cloud");
    let modelKey = "antigravity-cloud", modelName = defaultCloudModelName;
    if (typeof rawModel === "string" && rawModel.trim()) {
      modelKey = rawModel.trim();
      modelName = modelKey;
    } else if (isRecord(rawModel)) {
      const id = typeof rawModel.id === "string" && rawModel.id.trim() ? rawModel.id.trim() : "";
      const display = typeof rawModel.display_name === "string" && rawModel.display_name.trim()
        ? rawModel.display_name.trim()
        : typeof rawModel.displayName === "string" && rawModel.displayName.trim()
          ? rawModel.displayName.trim()
          : "";
      modelKey = id || display || "antigravity-cloud";
      modelName = display || id || defaultCloudModelName;
    }
    const existing = byModel.get(modelKey);
    if (existing) existing.tokens += sessionTotal;
    else byModel.set(modelKey, { key: modelKey, name: modelName, tokens: sessionTotal });
  }

  if (totalTokens <= 0) return null;
  const sorted = [...byModel.values()].sort((a, b) => b.tokens - a.tokens);
  const maxTokens = sorted.reduce((max, entry) => Math.max(max, entry.tokens), 0);
  const models = sorted.map((entry) => ({ ...entry, share: share(entry.tokens, maxTokens) }));
  return { totalTokens, inputTokens, outputTokens, cachedInputTokens, sessionCount, models };
}
