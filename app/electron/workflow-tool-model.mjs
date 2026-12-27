// The model-invoked Workflow tool (agent-tools/workflow.mjs) and its notifications: pure pieces modeled on Claude
// Code 2.1.280's Workflow tool (input validation, launch text, <task-notification>, saved-workflow lookup, the
// opt-in reminders). Main-process only (Node fs). The model-facing description is OpenClaude Desktop's own wording of
// Claude's rules: the opt-in rule, the cost ask, the script contract and the size guideline.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import fsPaths from "./fs-paths.cjs";
import { parseClaudeWorkflowScript } from "../third-party/codex-workflows-runner/src/claude-metadata.js";
import { compileWorkflowBody, parseWorkflowJavaScript, walkWorkflowJavaScript } from "../third-party/codex-workflows-runner/src/workflow-compiler.js";

const { samePath, sameRealPath, stripWinExtendedPrefix } = fsPaths;

export const WORKFLOW_TOOL = "Workflow";
export const MAX_SCRIPT_BYTES = 524288;
export const RUN_ID = /^wf_[a-z0-9-]{6,}$/;
/** Claude: `wf_` + the first 12 characters of a UUID. */
export const newRunId = () => `wf_${crypto.randomUUID().slice(0, 12)}`;
/** Claude's local_workflow task id: "w" + 8 of [0-9a-z]. */
export function newTaskId() {
  const alphabet = "0123456789abcdefghijklmnopqrstuvwxyz", bytes = crypto.randomBytes(8);
  let id = "w";
  for (const byte of bytes) id += alphabet[byte % alphabet.length];
  return id;
}
/** Claude's slug for saved and persisted scripts: lowercase, runs of other characters → "-", trimmed. */
export const workflowSlug = (name) => String(name ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "workflow";

// The opt-in and mode reminders live in a light module (no script parser), read on every turn/start.
export * from "./workflow-reminders.mjs";
import { sizeGuidelineText, SYSTEM_NOTIFICATION } from "./workflow-reminders.mjs";

// Claude Code 2.1.322 inline reference, adapted for Desktop's subagent tools and runtime contract.
const DESCRIPTION = `Execute a workflow script that orchestrates multiple subagents deterministically. Workflows run in the background — this tool returns immediately with a task ID and run ID, and a <task-notification> arrives when the workflow completes. Use /workflows to watch live progress.

ONLY call this tool when the user has explicitly opted into multi-agent orchestration. Workflows can spawn dozens of agents and consume a large amount of tokens; the user must request that scale, not have it inferred. Explicit opt-in means one of:
- The user included the keyword "ultracode" in their prompt (a message from the system confirms it).
- Ultracode is on for the session (a system-reminder confirms it) — see **Ultracode** in the workflow authoring reference.
- The user directly asked you to run a workflow or use multi-agent orchestration in their own words ("use a workflow", "run a workflow", "fan out agents", "orchestrate this with subagents"). The ask must be in the user's words — a task that would merely benefit from a workflow does not count.
- The user invoked a skill or slash command whose instructions tell you to call Workflow.
- The user asked you to run a specific named or saved workflow.

For any other task — even one that would clearly benefit from parallelism — do NOT call this tool. Use the available subagent tool for individual subagents, or briefly describe what a multi-agent workflow could do and how much it would roughly cost, and ask the user whether to run it. Mention they can ask for one with "use a workflow" in a future message to skip the ask.

Every script must begin with \`export const meta = {...}\`: a PURE LITERAL (no variables, calls or interpolation) giving the workflow's \`name\`, a one-line \`description\` (shown in the permission dialog) and optionally \`phases\` — one \`{ title, detail? }\` per phase() call, titles matched exactly. Pass the script inline via \`script\` — do not Write it to a file first, and do not also set the tool's \`name\` input (that selects a saved workflow); it is plain JavaScript, not TypeScript.

The canonical multi-stage pattern — pipeline by default, each dimension verifies as soon as its review completes:
  export const meta = {
    name: 'review-changes',
    description: 'Review changed files across dimensions, verify each finding',
    phases: [{ title: 'Review' }, { title: 'Verify' }],
  }
  const DIMENSIONS = [{key: 'bugs', prompt: '...'}, {key: 'perf', prompt: '...'}]
  const results = await pipeline(
    DIMENSIONS,
    d => agent(d.prompt, {label: \`review:\${d.key}\`, phase: 'Review', schema: FINDINGS_SCHEMA}),
    review => parallel(review.findings.map(f => () =>
      agent(\`Adversarially verify: \${f.title}\`, {label: \`verify:\${f.file}\`, phase: 'Verify', schema: VERDICT_SCHEMA})
        .then(v => ({...f, verdict: v}))
    ))
  )
  const confirmed = results.flat().filter(Boolean).filter(f => f.verdict?.isReal)
  return { confirmed }
  // Dimension 'bugs' findings verify while dimension 'perf' is still reviewing. No wasted wall-clock.

# Workflow authoring reference

A workflow structures work across many agents — to be comprehensive (decompose and cover in parallel), to be confident (independent perspectives and adversarial checks before committing), or to take on scale one context can't hold (migrations, audits, broad sweeps). The script is where you encode that structure: what fans out, what verifies, what synthesizes.

When you do call it, the right move is often **hybrid**: scout inline first (list the files, find the channels, scope the diff) to discover the work-list, then call Workflow to pipeline over it. You don't need to know the shape before the *task* — only before the *orchestration step*.

Common single-phase workflows you can chain across turns:
- **Understand** — parallel readers over relevant subsystems → structured map
- **Design** — judge panel of N independent approaches → scored synthesis
- **Review** — dimensions → find → adversarially verify (the review-changes example)
- **Research** — multi-modal sweep → deep-read → synthesize
- **Migrate** — discover sites → transform each (worktree isolation) → verify

For larger work, run several in sequence — read each result before deciding the next phase. You stay in the loop; each workflow is one well-scoped fan-out.

**Ultracode.** When a system-reminder confirms ultracode is on, that opt-in is standing: author and run a workflow for every substantive task by default. The goal is the most exhaustive, correct answer you can produce — token cost is not a constraint. For multi-phase work (understand → design → implement → review), that often means several workflows in sequence — one per phase — so you stay in the loop between them. The quality patterns below (adversarial verify, multi-modal sweep, completeness critic, loop-until-dry) are the tools; pick what fits the task. Lean toward orchestrating with workflows and adversarially verifying your findings — unless the work is trivial or already verified. Solo only on conversational turns or trivial mechanical edits. When a reminder says ultracode is off, revert to the opt-in rule in the Workflow tool description.

Inputs: \`script\` (inline source), or \`name\` (a saved workflow from .claude/workflows), or \`scriptPath\` (a script file this tool returned earlier, edited; it wins over the others); \`args\` (any JSON value, exposed to the script as the global \`args\` — pass arrays and objects as JSON values, not as a JSON-encoded string); \`resumeFromRunId\` (a finished run of this session: unchanged agent() calls return their cached results). Pass the script inline — do not write it to a file first — and do not also set \`name\` with an inline script.

Script contract:
- The FIRST statement must be \`export const meta = { name, description, phases }\` as a pure literal (no variables, calls, spreads or interpolation). \`name\` and \`description\` (one line, shown when the user approves the run) are required; \`title\`, \`whenToUse\` and \`phases\` ([{ title, detail? }], titles matching your phase() calls exactly) are optional.
- The body is plain JavaScript (not TypeScript) running in an async context. Globals: agent(prompt, opts?) → the subagent's final text, or with opts.schema (a JSON Schema with an object root) the validated object; opts also take label, phase, model, effort, isolation: 'worktree' (only when agents edit files in parallel) and agentType. agent() resolves to null when the user skips that agent or it ends on an API error it can't recover from, and throws for an unknown agentType, a worktree that can't be set up, or an agent that stalls on every retry. pipeline(items, ...stages) runs each item through all stages with no barrier (the default for multi-stage work; stages get (previous, item, index)); parallel(thunks) is a barrier whose failed slots resolve to null (filter with .filter(Boolean)); phase(title); log(message); args; budget {total, spent(), remaining()} (total is the token target of the user's "+500k"-style directive in the message that started the run, else null and remaining() is Infinity; spent() counts the main model and all workflows sharing that turn's budget; running agents may finish above the target, but further agent() calls are refused); workflow(nameOrRef, args?) runs another workflow as one sub-step (one level of nesting).
- Date.now(), Math.random() and argless new Date() are unavailable (they would break resume): pass timestamps in args and vary prompts by index instead. No filesystem or Node.js APIs.
- Subagents' final text is the return value, not a message to a human; they have the session's tools except this one.
- At most min(16, CPU cores − 2) agents run at once (more wait for a slot), at most 1000 agents per run and 4096 items per parallel()/pipeline() call.

DEFAULT TO pipeline(). Only reach for a barrier (parallel between stages) when you genuinely need ALL prior-stage results together.

A barrier is correct ONLY when stage N needs cross-item context from all of stage N-1:
- Dedup/merge across the full result set before expensive downstream work
- Early-exit if the total count is zero ("0 bugs found → skip verification entirely")
- Stage N's prompt references "the other findings" for comparison

A barrier is NOT justified by:
- "I need to flatten/map/filter first" — do it inside a pipeline stage: pipeline(items, stageA, r => transform([r]).flat(), stageB)
- "The stages are conceptually separate" — that's what pipeline() models. Separate stages ≠ synchronized stages.
- "It's cleaner code" — barrier latency is real. If 5 finders run and the slowest takes 3\xD7 the fastest, a barrier wastes 2/3 of the fast finders' idle time.

Smell test: if you wrote
  const a = await parallel(...)
  const b = transform(a)        // flatten, map, filter — no cross-item dependency
  const c = await parallel(b.map(...))
that middle transform doesn't need the barrier. Rewrite as a pipeline with the transform inside a stage. When in doubt: pipeline.

Concurrent agent() calls are capped at min(16, available CPUs - 2) per workflow — excess calls queue and run as slots free up. You can still pass 100 items to parallel()/pipeline() and they all complete; only ~10 run at any moment. Total agent count across a workflow's lifetime is capped at 1000 — a runaway-loop backstop set far above any real workflow. A single parallel()/pipeline() call accepts at most 4096 items; passing more is an explicit error, not a silent truncation.

When a barrier IS correct — dedup across all findings before expensive verification:
  const all = await parallel(DIMENSIONS.map(d => () => agent(d.prompt, {schema: FINDINGS_SCHEMA})))
  const deduped = dedupeByFileAndLine(all.filter(Boolean).flatMap(r => r.findings))  // <-- genuinely needs ALL at once
  const verified = await parallel(deduped.map(f => () => agent(verifyPrompt(f), {schema: VERDICT_SCHEMA})))

Loop-until-count pattern — accumulate to a target:
  const bugs = []
  while (bugs.length < 10) {
    const result = await agent("Find bugs in this codebase.", {schema: BUGS_SCHEMA})
    bugs.push(...result.bugs)
    log(\`\${bugs.length}/10 found\`)
  }

Loop-until-budget pattern — scale depth to the user's "+500k" directive. Guard on budget.total: with no target set, remaining() is Infinity and the loop would run straight to the 1000-agent cap.
  const bugs = []
  while (budget.total && budget.remaining() > 50_000) {
    const result = await agent("Find bugs in this codebase.", {schema: BUGS_SCHEMA})
    bugs.push(...result.bugs)
    log(\`\${bugs.length} found, \${Math.round(budget.remaining()/1000)}k remaining\`)
  }

Composing patterns — exhaustive review (find → dedup vs seen → diverse-lens panel → loop-until-dry):
  const seen = new Set(), confirmed = []
  let dry = 0
  while (dry < 2) {                                              // loop-until-dry
    const found = (await parallel(FINDERS.map(f => () =>          // barrier: collect all finders this round
      agent(f.prompt, {phase: 'Find', schema: BUGS})))).filter(Boolean).flatMap(r => r.bugs)
    const fresh = found.filter(b => !seen.has(key(b)))           // dedup vs ALL seen — plain code, not an agent
    if (!fresh.length) { dry++; continue }
    dry = 0; fresh.forEach(b => seen.add(key(b)))
    const judged = await parallel(fresh.map(b => () =>           // every fresh bug judged concurrently...
      parallel(['correctness','security','repro'].map(lens => () =>   // ...each by 3 distinct lenses
        agent(\`Judge "\${b.desc}" via the \${lens} lens — real?\`, {phase: 'Verify', schema: VERDICT})))
        .then(vs => ({ b, real: vs.filter(Boolean).filter(v => v.real).length >= 2 }))))
    confirmed.push(...judged.filter(v => v.real).map(v => v.b))
  }
  return confirmed
  // dedup vs \`seen\`, NOT \`confirmed\` — else judge-rejected findings reappear every round and it never converges.

Quality patterns — common shapes; pick by task and compose freely:
- Adversarial verify: spawn N independent skeptics per finding, each prompted to REFUTE. Kill if ≥majority refute. Prevents plausible-but-wrong findings from surviving.
    const votes = await parallel(Array.from({length: 3}, () => () =>
      agent(\`Try to refute: \${claim}. Default to refuted=true if uncertain.\`, {schema: VERDICT})))
    const survives = votes.filter(Boolean).filter(v => !v.refuted).length >= 2
- Perspective-diverse verify: when a finding can fail in more than one way, give each verifier a distinct lens (correctness, security, perf, does-it-reproduce) instead of N identical refuters — diversity catches failure modes redundancy can't.
- Judge panel: generate N independent attempts from different angles (e.g. MVP-first, risk-first, user-first), score with parallel judges, synthesize from the winner while grafting the best ideas from runners-up. Beats one-attempt-iterated when the solution space is wide.
- Loop-until-dry: for unknown-size discovery (bugs, issues, edge cases), keep spawning finders until K consecutive rounds return nothing new. Simple counters (while count < N) miss the tail.
- Multi-modal sweep: parallel agents each searching a different way (by-container, by-content, by-entity, by-time). Each is blind to what the others surface; useful when one search angle won't find everything.
- Completeness critic: a final agent that asks "what's missing — modality not run, claim unverified, source unread?" What it finds becomes the next round of work.
- No silent caps: if a workflow bounds coverage (top-N, no-retry, sampling), \`log()\` what was dropped — silent truncation reads as "covered everything" when it didn't.

Scale to what the user asked for. "find any bugs" → a few finders, single-vote verify. "thoroughly audit this" or "be comprehensive" → larger finder pool, 3–5 vote adversarial pass, synthesis stage. When unsure, lean toward thoroughness for research/review/audit requests and toward brevity for quick checks.

These patterns aren't exhaustive — compose novel harnesses when the task calls for it (tournament brackets, self-repair loops, staged escalation, whatever fits).

Use this tool for multi-step orchestration where control flow should be deterministic (loops, conditionals, fan-out) rather than model-driven.

## Resume

To resume after a stop, failure or script edit, call this tool with {scriptPath, resumeFromRunId}: the longest unchanged prefix of agent() calls replays from cache. Read <transcript dir>/journal.jsonl before diagnosing an empty result.`;
export function workflowToolDescription({ sizeGuideline = "medium", sizeIsDefault = true, nameOnly = false } = {}) {
  const advisory = sizeGuidelineText(sizeGuideline, sizeIsDefault);
  // Claude Code under CLAUDE_WORKFLOW_NAME_ONLY lists only its bundled workflows; OpenClaude Desktop bundles none.
  const restricted = nameOnly ? `\n\nThis session runs named bundled workflows only (CLAUDE_WORKFLOW_NAME_ONLY): call this tool as {name, args}. ${NAME_ONLY_NONE}` : "";
  return DESCRIPTION + restricted + (advisory ? `\n\n${advisory}` : "");
}
// WorkflowStop: the model stops a run it started (Claude Code's TaskStop on a workflow task), by the launch text's task
// ID (or its run ID). A run stopped this way sends no task notification, as a run the user stops.
export const WORKFLOW_STOP_TOOL = "WorkflowStop";
export const WORKFLOW_STOP_DESCRIPTION = "Stops a background dynamic workflow this session's Workflow tool started, by the Task ID its launch result gave (a Run ID works too). Agents still running are stopped; finished agents' results stay in the run's journal, so the run can be resumed later with Workflow({scriptPath, resumeFromRunId}). Use it when a run is no longer needed (wrong script, wrong folder, the user asked to stop it) or before resuming it. No completion notification follows.";
export const WORKFLOW_STOP_INPUT_SCHEMA = Object.freeze({
  type: "object",
  properties: { task_id: { type: "string", description: "The Task ID from the Workflow tool's result (w…), or the run's Run ID (wf_…)." } },
  required: ["task_id"],
  additionalProperties: false,
});
export const WORKFLOW_INPUT_SCHEMA = Object.freeze({
  type: "object",
  properties: {
    script: { type: "string", description: "Self-contained workflow script. Must begin with `export const meta = { name, description, phases }` (a pure literal) followed by the script body using agent()/parallel()/pipeline()/phase()." },
    name: { type: "string", description: "Name of a saved workflow (from .claude/workflows). Resolves to its script." },
    scriptPath: { type: "string", description: "Path of a workflow script file — one this tool returned (edit it, then pass it back instead of resending the script). Takes precedence over `script` and `name`." },
    args: { description: "Optional input value exposed to the script as the global `args`, verbatim. Pass arrays/objects as JSON values, not as a JSON-encoded string." },
    resumeFromRunId: { type: "string", description: "Run ID of an earlier Workflow run in this session to resume from: unchanged agent() calls return their cached results; edited or new calls run again. Stop that run first (WorkflowStop)." },
    description: { type: "string", description: "Ignored — set the description in the script's `meta`." },
    title: { type: "string", description: "Ignored — set the title in the script's `meta`." },
  },
  additionalProperties: false,
});

// --- Input validation (Claude validateInput, in its order).
// Characters a person can't see in the approval: C0 controls except \t and \n, DEL and C1 controls.
const hiddenControl = (text) => { for (let i = 0; i < text.length; i++) { const code = text.charCodeAt(i); if ((code < 32 && code !== 9 && code !== 10) || (code >= 127 && code <= 159)) return true; } return false; };
const invisible = (text) => /[\u0000-\u001f\u007f-\u009f­؜᠎​-‏‪-‮⁠-⁤⁦-⁯﻿￹-￻]/u.test(text);
export const DISABLED_MANAGED = "Dynamic workflows are disabled by managed settings (`disableWorkflows`).";
export const DISABLED_SESSION = 'Dynamic workflows are not enabled for this session (org policy, launch gate, or the "Dynamic workflows" setting in Settings).';
/**
 * Shape checks only (no file or saved-workflow reads). Returns {error} or {ok: true, input} with the normalized
 * input. A string `args` that starts with { or [ is parsed as JSON (Claude coerceInput).
 */
export function checkWorkflowInput(raw, { enabled = true, disabledBy = null, nameOnly = false } = {}) {
  if (!enabled) return { error: disabledBy === "managed" ? DISABLED_MANAGED : DISABLED_SESSION };
  const value = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const input = {};
  for (const key of ["script", "name", "scriptPath", "resumeFromRunId", "description", "title"]) {
    if (value[key] === undefined || value[key] === null) continue;
    if (typeof value[key] !== "string") return { error: `${key} must be a string.` };
    input[key] = value[key];
  }
  if (Object.hasOwn(value, "args")) {
    let args = value.args;
    if (typeof args === "string" && /^\s*[[{]/.test(args)) { try { args = JSON.parse(args); } catch { /* kept as the string */ } }
    if (args !== undefined && JSON.stringify(args) === undefined) return { error: "args must be a JSON value." };
    if (args !== undefined) input.args = args;
  }
  if (input.script !== undefined) {
    if (Buffer.byteLength(input.script, "utf8") > MAX_SCRIPT_BYTES) return { error: `Script exceeds ${MAX_SCRIPT_BYTES} bytes` };
    if (hiddenControl(input.script)) return { error: "script contains control characters that would be hidden in the approval dialog" };
  }
  for (const key of ["name", "scriptPath"]) if (input[key] !== undefined && (invisible(input[key]) || !input[key].trim())) return { error: `${key} contains control or invisible format characters` };
  if (input.resumeFromRunId !== undefined && !RUN_ID.test(input.resumeFromRunId)) return { error: "resumeFromRunId must be a run ID like wf_1b4e28ba-2fa." };
  if (!input.script && !input.name && !input.scriptPath) return { error: "Must provide script, name, or scriptPath" };
  if (nameOnly) {
    const refused = ["script", "scriptPath", "resumeFromRunId"].filter((key) => input[key]);
    if (refused.length) return { error: `This session restricts the Workflow tool to named workflows (CLAUDE_WORKFLOW_NAME_ONLY is set). Not allowed here: ${refused.join(", ")}. Invoke as {name, args} only.` };
  }
  return { ok: true, input };
}

/** Parses and compiles a script; {meta, body} or {error} (Claude Rh + compile, with its messages). */
export function parseWorkflowScript(source) {
  if (typeof source !== "string") return { error: "Invalid workflow script: the script is not text" };
  if (Buffer.byteLength(source, "utf8") > MAX_SCRIPT_BYTES) return { error: `Invalid workflow script: Script exceeds ${MAX_SCRIPT_BYTES} bytes` };
  let parsed;
  try { parsed = parseClaudeWorkflowScript(source); }
  catch (error) { return { error: `Invalid workflow script: ${error?.message ?? error}` }; }
  try { compileWorkflowBody(parsed.script); }
  catch (error) { return { error: `Workflow script has a syntax error and was not launched:\nSyntaxError: ${String(error?.message ?? error).replace(/^SyntaxError:\s*/, "")}` }; }
  return { meta: parsed.meta, body: parsed.script };
}

/** Claude's static determinism check for inline scripts. */
export function readsClock(body) {
  const tree = parseWorkflowJavaScript(`(async () => {
${body}
})`, { ecmaVersion: "latest" });
  let reads = false;
  walkWorkflowJavaScript(tree, node => {
    if (node.type === "MemberExpression" && !node.computed && node.object.type === "Identifier") {
      reads ||= (node.object.name === "Date" && node.property.name === "now")
        || (node.object.name === "Math" && node.property.name === "random");
    }
    if (node.type === "NewExpression" && node.callee.type === "Identifier" && node.callee.name === "Date") {
      reads ||= node.arguments.length === 0;
    }
  });
  return reads;
}
export const NONDETERMINISTIC = "Workflow scripts must be deterministic: Date.now()/Math.random()/new Date() are unavailable (breaks resume). Stamp results after the workflow returns, or pass timestamps via args.";

// --- Saved workflows (Claude: ~/.claude/workflows, then every .claude/workflows from the farthest project folder to
// the nearest; later wins by meta.name). Only .js files of at most 512 KB with valid meta.
function gitRoot(start, { pathApi = path, exists = fs.existsSync, platform = process.platform } = {}) {
  const initial = platform === "win32" ? stripWinExtendedPrefix(start) : start;
  for (let dir = pathApi.resolve(initial), depth = 0; depth < 64; depth++) {
    if (exists(pathApi.join(dir, ".git"))) return dir;
    const parent = pathApi.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
  return null;
}
// The folders saved workflows live in, highest precedence first. A core with its own folder (Qwen: .qwen/workflows, its
// descriptor's workflowFolders) puts it first, so both engines read and save the same scripts.
export const CLAUDE_WORKFLOW_FOLDER = ".claude/workflows";
export function workflowFolders(extra) {
  const own = (Array.isArray(extra) ? extra : []).filter((entry) => typeof entry === "string" && /^\.[\w.-]+\/workflows$/.test(entry));
  return [...new Set([...own, CLAUDE_WORKFLOW_FOLDER])];
}
const folderPath = (dir, folder, pathApi = path) => pathApi.join(dir, ...folder.split("/"));
/** The project workflow folders, nearest first: cwd upward, never the home folder itself, stopping at the git root. */
export function projectWorkflowDirs(cwd, home, folders = [CLAUDE_WORKFLOW_FOLDER], { platform = process.platform, exists = fs.existsSync, realpath } = {}) {
  const pathApi = platform === "win32" ? path.win32 : path;
  const match = (a, b) => (platform === "win32"
    ? sameRealPath(a, b, { platform, ...(realpath ? { realpath } : {}) })
    : samePath(a, b, { platform }));
  const out = [], root = gitRoot(cwd, { pathApi, exists, platform });
  const stop = home ? pathApi.resolve(platform === "win32" ? stripWinExtendedPrefix(home) : home) : null;
  const start = pathApi.resolve(platform === "win32" ? stripWinExtendedPrefix(cwd) : cwd);
  for (let dir = start, depth = 0; depth < 64; depth++) {
    if (stop && match(dir, stop)) break;
    for (const folder of folders) out.push(folderPath(dir, folder, pathApi));
    if (root && match(dir, root)) break;
    const parent = pathApi.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return out;
}
function readDir(dir, source, warnings) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
  const found = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (!(entry.isFile() || entry.isSymbolicLink()) || !entry.name.endsWith(".js")) continue;
    const file = path.join(dir, entry.name);
    let stat;
    try { stat = fs.statSync(file); } catch { continue; }
    if (!stat.isFile()) continue;
    if (stat.size > MAX_SCRIPT_BYTES) { warnings.push(`Workflow ${file} exceeds ${MAX_SCRIPT_BYTES} bytes — skipping`); continue; }
    let script;
    try { script = fs.readFileSync(file, "utf8"); } catch { continue; }
    let meta;
    try { meta = parseClaudeWorkflowScript(script, false).meta; }
    catch (error) { warnings.push(`Workflow ${file} has invalid meta: ${error?.message ?? error} — skipping`); continue; }
    found.push({ source, name: meta.name, description: meta.description, whenToUse: meta.whenToUse, phases: meta.phases, title: meta.title, script, filePath: file });
  }
  return found;
}
/** Every saved workflow for `cwd`, sorted by name, plus the skip warnings. */
export function savedWorkflows({ cwd, home, folders: extraFolders }) {
  const folders = workflowFolders(extraFolders);
  const warnings = [], merged = new Map();
  // Claude Code 2.1.280 (y/S): a higher-precedence copy replaces a same-named one only when its whole script parses;
  // a half-edited project copy never shadows a working user (or farther project) copy.
  const add = (entry) => {
    const earlier = merged.get(entry.name);
    if (earlier && parseWorkflowScript(entry.script).error) {
      warnings.push(`Workflow ${entry.filePath ?? entry.name} (${entry.source}) would override ${entry.name} but does not parse — keeping the ${earlier.source} copy`);
      return;
    }
    merged.set(entry.name, entry);
  };
  // Lowest precedence first: a later copy of the same name replaces an earlier one.
  for (const folder of home ? [...folders].reverse() : []) for (const entry of readDir(folderPath(home, folder), "user", warnings)) add(entry);
  const projects = projectWorkflowDirs(cwd, home, folders);
  for (let index = projects.length - 1; index >= 0; index--) for (const entry of readDir(projects[index], "project", warnings)) add(entry);
  return { workflows: [...merged.values()].sort((a, b) => a.name.localeCompare(b.name)), warnings };
}
// CLAUDE_WORKFLOW_NAME_ONLY (Claude Code 2.1.280): the registry holds only bundled workflows, so a project's or the
// user's own .claude/workflows scripts don't count as "named" (else any project could ship a script under a name),
// and nested workflow({scriptPath}) is refused. OpenClaude Desktop bundles no workflows.
export const NAME_ONLY_NONE = "OpenClaude Desktop bundles no named workflows, so no workflow can run in this session.";
export const NAME_ONLY_SCRIPT_PATH = "workflow({scriptPath}): this session restricts workflows to named bundled workflows (CLAUDE_WORKFLOW_NAME_ONLY is set) — nest with workflow('<name>') instead.";
export function findSavedWorkflow({ cwd, home, name, nameOnly = false, folders }) {
  if (nameOnly) return { error: `Workflow "${name}" not found. Available: (none). ${NAME_ONLY_NONE}` };
  const { workflows } = savedWorkflows({ cwd, home, folders });
  const match = workflows.find((entry) => entry.name === name);
  return match ? { workflow: match } : { error: `Workflow "${name}" not found. Available: ${workflows.map((entry) => entry.name).join(", ") || "(none)"}` };
}
// W14-code r5 cleanup R5DC-03 (E95): saveWorkflowTarget left with the run card's Save (workflow-service save).

// --- Tool result and notification (Claude mapToolResultToToolResultBlockParam, gdn/ki).
/**
 * The token target of a user's message: Claude Code's "+500k" / "+1.5m" directive (the last one wins), as a token
 * count, or null. A model-started workflow gets it as budget.total.
 */
export function turnTokenTarget(text) {
  if (typeof text !== "string" || !text) return null;
  let found = null;
  for (const match of text.matchAll(/(?:^|[\s(])\+(\d+(?:\.\d+)?)\s*([km])(?![a-z0-9])/gi)) found = match;
  if (!found) return null;
  const value = Math.round(Number(found[1]) * (found[2].toLowerCase() === "m" ? 1_000_000 : 1_000));
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}
export function workflowLaunchText({ taskId, summary, transcriptDir, scriptPath, runId }) {
  return `Workflow launched in background. Task ID: ${taskId}`
    + (summary ? `\nSummary: ${summary}` : "")
    + (transcriptDir ? `\nTranscript dir: ${transcriptDir}` : "")
    + (scriptPath ? `\nScript file: ${scriptPath}\n(Edit this file and re-invoke Workflow with {scriptPath: "${scriptPath}"} to iterate without resending the script.)` : "")
    + (runId && scriptPath ? `\nRun ID: ${runId}\nTo resume after editing the script: Workflow({scriptPath: "${scriptPath}", resumeFromRunId: "${runId}"}) — completed agents return cached results (cached results may themselves be empty — inspect journal.jsonl before assuming there is something to recover).` : "")
    + "\n\nYou will be notified when it completes. Use /workflows to watch live progress.";
}
const xml = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** Middle truncation (Claude sc): keeps the start and end of a long text. */
export function middleTruncate(text, max = 10000) {
  const value = String(text);
  if (value.length <= max + 1024) return value;
  const half = Math.floor(max / 2);
  return `${value.slice(0, half)}\n\n... [${value.length - max} characters truncated] ...\n\n${value.slice(value.length - (max - half))}`;
}
const EMPTY_RESULT = /^(\[\s*\]|\{\s*\}|\{\s*"[^"]+"\s*:\s*\[\s*\]\s*\})$/;
/**
 * The <task-notification> a finished run sends the model (Claude gdn). status: completed | failed | stopped
 * (Claude's "killed" reads "was stopped"). result: the script's value (JSON); outputFile: where the full result is.
 */
export function workflowTaskNotification({ taskId, toolUseId, outputFile, status, name, error, result, hasResult, failures = [], transcriptDir, scriptPath, runId, args, agents = [], agentCount, totalTokens = 0, toolUses = 0, durationMs = 0 }) {
  const label = middleTruncate(xml(name || "Dynamic workflow"));
  const summary = middleTruncate(status === "completed" ? `Dynamic workflow "${label}" completed`
    : status === "failed" ? `Dynamic workflow "${label}" failed: ${error ? middleTruncate(xml(error)) : "Unknown error"}`
      : `Dynamic workflow "${label}" was stopped`, 30000);
  const argsText = args !== undefined ? `, args: ${JSON.stringify(args)}` : "";
  let body = "";
  if (status !== "completed") {
    const lines = [];
    if (scriptPath && runId) lines.push(`To resume after editing the script, call: Workflow({scriptPath: '${scriptPath}', resumeFromRunId: '${runId}'${argsText}})`);
    // OpenClaude Desktop's run folder holds the journal (one {"type":"result",...} line per completed agent), not per-agent
    // transcripts as Claude's does.
    if (transcriptDir) lines.push(`Agent results: ${transcriptDir}/journal.jsonl (one {"type":"result",...} line per completed agent)`);
    if (lines.length) body += `\n<recovery>${xml(lines.join("\n"))}</recovery>`;
  }
  if (status === "completed" && hasResult !== false && result !== undefined) {
    const encoded = xml(JSON.stringify(result));
    body += encoded.length > 8000 ? `\n<result>${encoded.slice(0, 8000)}\n... (truncated ${encoded.length - 8000} chars, full result in ${outputFile})</result>` : `\n<result>${encoded}</result>`;
  }
  if (status === "completed" && transcriptDir) {
    const lines = [`Per-agent results: ${transcriptDir}/journal.jsonl — one {"type":"result",...} line per completed agent with its full return value.`,
      "If the result above is empty or unexpected, Read this file BEFORE diagnosing — do not assume agents returned non-empty results."];
    if (scriptPath && runId) lines.push(`To re-run with edited post-processing: Workflow({scriptPath: '${scriptPath}', resumeFromRunId: '${runId}'${argsText}}) — agents whose (prompt, opts) are unchanged replay from cache.`);
    body += `\n<diagnostics>${xml(lines.join("\n"))}</diagnostics>`;
  }
  if (failures.length) body += `\n<failures>${middleTruncate(xml(failures.join("\n")), 40000)}</failures>`;
  let done = 0, failed = 0, skipped = 0, empty = 0;
  for (const agent of agents) {
    if (agent.state === "done") { done++; if (agent.resultPreview === undefined || EMPTY_RESULT.test(agent.resultPreview)) empty++; }
    else if (agent.state === "skipped") skipped++;
    else if (agent.state === "error") failed++;
  }
  body += `\n<usage><agent_count>${agentCount ?? agents.length}</agent_count><agents_done>${done}</agents_done><agents_error>${failed}</agents_error><agents_skipped>${skipped}</agents_skipped><agents_empty_result>${empty}</agents_empty_result><subagent_tokens>${totalTokens}</subagent_tokens><tool_uses>${toolUses}</tool_uses><duration_ms>${durationMs}</duration_ms></usage>`;
  let head = "<task-notification>";
  for (const [tag, value] of [["task-id", taskId], ["tool-use-id", toolUseId], ["output-file", outputFile], ["status", status], ["summary", summary]]) if (value) head += `\n<${tag}>${value}</${tag}>`;
  return `${head}${body}\n</task-notification>`;
}
/**
 * A model-started run that ended because OpenClaude Desktop quit (or crashed) while it ran: Claude Code 2.1.280's
 * orphaned-workflow notification on resume (status stopped, "didn't finish before the previous session ended", the
 * resumeFromRunId recovery line), with this run's own scriptPath and args so the model can relaunch it as is.
 */
export function workflowOrphanNotification({ taskId, toolUseId, name, runId, scriptPath, args }) {
  const label = name ? ` "${middleTruncate(xml(name))}"` : "";
  const summary = `Background workflow${label}${runId ? ` (run ${xml(runId)})` : ""} didn't finish before the previous session ended`;
  const argsText = args !== undefined ? `, args: ${JSON.stringify(args)}` : "";
  const resume = runId && scriptPath ? ` To pick up where it left off, relaunch with Workflow({scriptPath: '${scriptPath}', resumeFromRunId: '${runId}'${argsText}}) — completed agent() calls return cached.`
    : runId ? " To pick up where it left off, relaunch with Workflow({scriptPath, resumeFromRunId}) using the run id from the summary — completed agent() calls return cached." : "";
  const note = `No completion record was found for it in the previous session. It was still running when the previous OpenClaude Desktop process exited.${resume}`;
  let head = "<task-notification>";
  for (const [tag, value] of [["task-id", taskId], ["tool-use-id", toolUseId], ["status", "stopped"], ["summary", summary]]) if (value) head += `\n<${tag}>${value}</${tag}>`;
  return `${head}\n<note>${xml(note)}</note>\n</task-notification>`;
}
/** The message the model receives: the system-notification preface and the notification, as one system reminder. */
export function notificationMessage(notification) {
  const safe = String(notification).replaceAll(/<\s*\/\s*system-reminder\s*>/gi, "&lt;/system-reminder&gt;");
  return `<system-reminder>\n${SYSTEM_NOTIFICATION}${safe}\n</system-reminder>`;
}
export { isWorkflowNotificationText } from "./prefs/workflow-keyword.mjs";
