// Cowork approvals that outlast one card (Cowork port of 0.3 w13-coworkfn-approvals; 3.6556.2 index.chunk-Dl8NPgw7.js
// respondToToolPermission / persistAlwaysAllowDecision, muI2IV6k addApprovedPermissions / shouldAutoApprovePermission).
// Pure: plain node imports it in tests; session-service.mjs applies it to the Cowork engine's tool approvals.
//
//   "Allow for this task"            an ordinary Cowork task: the tool runs without asking for the rest of that task
//                                    (session-service keeps it on the task's own record, row.allowedTools).
//   "Allow for all scheduled runs"   a run a scheduled task started: the rule is kept on the scheduled task
//                                    (electron/local-routines.mjs approvedPermissions), so later runs of that task do not
//                                    ask again. The official keeps the CLI's permission suggestions (addRules / allow,
//                                    {toolName, ruleContent?}); a request that suggests none keeps its bare tool name, as
//                                    0.3's Cowork engine does for a task grant (row.approvedToolNames).
// Rules are { toolName, ruleContent?, source: 'suggestion' | 'tool' }; the Scheduled task page lists and removes them by
// the official key `${toolName}\0${ruleContent ?? ''}`.

export const RULE_CONTENT_LIMIT = 4000;
export const APPROVAL_LIMIT = 100;
export const SUGGESTION_RULE = 'suggestion';
export const TOOL_RULE = 'tool';
// AskUserQuestion is answered on its own card; it is never an approval to remember.
const NEVER_REMEMBERED = new Set(['AskUserQuestion']);
const TOOL_NAME = /^[A-Za-z0-9_.:*-][A-Za-z0-9_.:*() -]{0,199}$/;
const plain = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

/** The official key of a rule (muI2IV6k l4): what the page lists and removes by. */
export const ruleKey = (rule) => `${rule.toolName}\0${rule.ruleContent ?? ''}`;

/** A tool name this module would remember (a plain CLI tool or mcp__server__tool name). */
export function rememberableTool(name) {
  return typeof name === 'string' && TOOL_NAME.test(name) && !name.includes('\0') && !NEVER_REMEMBERED.has(name);
}

/** A stored rule as the task keeps it, or null when it is not one this module makes. */
export function storedRule(rule) {
  if (!plain(rule) || !rememberableTool(rule.toolName)) return null;
  if (rule.source === TOOL_RULE) return rule.ruleContent == null ? { toolName: rule.toolName, source: TOOL_RULE } : null;
  if (rule.source !== SUGGESTION_RULE) return null;
  if (rule.ruleContent != null && (typeof rule.ruleContent !== 'string' || !rule.ruleContent || rule.ruleContent.length > RULE_CONTENT_LIMIT || rule.ruleContent.includes('\0'))) return null;
  return { toolName: rule.toolName, ...(rule.ruleContent != null && { ruleContent: rule.ruleContent }), source: SUGGESTION_RULE };
}

export const sameRule = (a, b) => !!a && !!b && a.toolName === b.toolName && (a.ruleContent ?? null) === (b.ruleContent ?? null) && a.source === b.source;

/** The allow rules a CLI permission_suggestions list adds (type addRules, behavior allow), as stored rules. */
export function suggestionRules(suggestions) {
  const out = [];
  for (const suggestion of Array.isArray(suggestions) ? suggestions : []) {
    if (suggestion?.type !== 'addRules' || suggestion.behavior !== 'allow' || !Array.isArray(suggestion.rules)) continue;
    for (const rule of suggestion.rules) {
      const stored = storedRule({ ...(plain(rule) ? rule : {}), source: SUGGESTION_RULE });
      if (stored && !out.some((value) => sameRule(value, stored))) out.push(stored);
    }
  }
  return out;
}

/** The rules "Allow for all scheduled runs" keeps for a Cowork engine request ({tool_name, input, permission_suggestions}). */
export function scheduledRules(request) {
  if (!plain(request) || !rememberableTool(request.tool_name)) return [];
  const suggested = suggestionRules(request.permission_suggestions);
  return suggested.length ? suggested : [{ toolName: request.tool_name, source: TOOL_RULE }];
}

/** Whether a task's kept rules answer a request without a card: its bare tool, or every allow rule it suggests. */
export function scheduledRunAllows(task, request) {
  if (!plain(request) || !rememberableTool(request.tool_name)) return false;
  const kept = (Array.isArray(task?.approvedPermissions) ? task.approvedPermissions : []).map(storedRule).filter(Boolean);
  if (!kept.length) return false;
  if (kept.some((rule) => rule.source === TOOL_RULE && rule.toolName === request.tool_name)) return true;
  const wanted = suggestionRules(request.permission_suggestions);
  return wanted.length > 0 && wanted.every((rule) => kept.some((value) => sameRule(value, rule)));
}

/** A task's rules after adding `rules` (deduplicated, oldest dropped past the limit). */
export function withApprovals(existing, rules) {
  const next = (Array.isArray(existing) ? existing : []).map(storedRule).filter(Boolean);
  for (const rule of Array.isArray(rules) ? rules : []) {
    const stored = storedRule(rule);
    if (stored && !next.some((value) => sameRule(value, stored))) next.push(stored);
  }
  return next.slice(-APPROVAL_LIMIT);
}

/** The rules the Scheduled task page lists: the official {toolName, ruleContent} shape, one per official key. */
export function listedApprovals(task) {
  const seen = new Set(), listed = [];
  for (const rule of Array.isArray(task?.approvedPermissions) ? task.approvedPermissions : []) {
    const stored = storedRule(rule);
    if (!stored || seen.has(ruleKey(stored))) continue;
    seen.add(ruleKey(stored));
    listed.push({ toolName: stored.toolName, ...(stored.ruleContent != null && { ruleContent: stored.ruleContent }) });
  }
  return listed;
}

/** A task's rules without the ones listed under `key` (local-routines 'remove-approval'). */
export function withoutApproval(existing, key) {
  return (Array.isArray(existing) ? existing : []).map(storedRule).filter((rule) => rule && ruleKey(rule) !== key);
}

/** "Allow for this task": the tools a task's own record allows (session-service row.allowedTools). */
export const taskAllows = (row, toolName) => rememberableTool(toolName) && Array.isArray(row?.allowedTools) && row.allowedTools.includes(toolName);
export const withTaskAllow = (row, toolName) => [...new Set([...(Array.isArray(row?.allowedTools) ? row.allowedTools : []), toolName])].slice(-200);
