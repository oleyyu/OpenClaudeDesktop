// Bundled release notes for the What’s new dialog (titlebar-release-notes.js:4184-4200 j(surface) over the
// versioned `releases` list: {version, date, entries: [{surface, kind, text}]}, newest first). This client has a
// single surface, so an entry is {version, date, items: [{kind, text}]} (W14-code r4 fr4-11 / E95: cb63ed069 H renders
// only the groups, so the host-only "Known limits" footnote and its `limits` field are gone). Text may hold [[keys]]
// (keycaps) and `code` spans (I, :5071-5094).
// OpenClaude Desktop is a frame for many agent cores, so the notes are core-neutral: DeepSeek Harness appears only as
// the built-in core (a product name), never as "the assistant" every user runs.
// Every shipped version needs its entry (scripts/verify-release-notes.mjs fails the build otherwise), or the What’s new
// nudge never comes back after an update. The dialog shows each item through t(), so every item also needs its zh-CN
// line in electron/i18n/zh-CN/app.mjs (tests/release-notes-zh.test.mjs).
export const RELEASE_NOTES = Object.freeze([
  {
    version: "0.3.2",
    date: "2026-12-27",
    items: [
      { kind: "feat", text: "Built-in GitHub Releases auto-updater checks for new versions, downloads and verifies DMG updates, and installs them cleanly on quit." },
      { kind: "feat", text: "Added sudo execution support with policy controls, Bypass review and Explain actions across agent cores." },
      { kind: "feat", text: "Upgraded on-device dictation with SpeechAnalyzer dual-locale recognition, Chinese/English script-aware arbitration, hold-to-talk and mid-turn replies." },
      { kind: "feat", text: "Added Incognito mode for Chat and Cowork, Quiet Start Code home, `/clear` Undo, quit-resume and prompt suggestions." },
      { kind: "improvement", text: "Synced CJK font weights and latest interface tokens, added Codex commands, IDE context and workflow reliability improvements, and raised the workflow size warning threshold to 50M tokens." },
      { kind: "improvement", text: "Added Computer Use consent controls and settings, approval timeouts, and VS Code integration." },
      { kind: "fix", text: "Fixed idle and active-work power usage, dual-bundle build guards, and macOS input source switching hangs." },
    ],
  },
  {
    version: "0.3.6",
    date: "2026-12-04",
    items: [
      { kind: "fix", text: "Earlier task-list updates (`update_steps` / `TodoWrite`) in an active turn stop spinning once superseded by a newer update, `update_plan` or `wrap_up`." },
    ],
  },
  {
    version: "0.3.5",
    date: "2026-12-03",
    items: [
      { kind: "feat", text: "Added Antigravity core support, including sub-agents, dynamic workflows, background tasks and usage reporting." },
      { kind: "improvement", text: "Streamlined the supported cores to DeepSeek Harness, Codex, OpenCode and Antigravity. Chat history import from external CLIs and custom API providers in Settings › Models stay available." },
      { kind: "improvement", text: "Updated the sidebar and 4.16336.0 interface components, including multi-core session grouping, smoother core switching and Chrome extension settings." },
    ],
  },
  {
    version: "0.3.4",
    date: "2026-11-26",
    items: [
      { kind: "improvement", text: "With OpenCode, the model menu lists providers first (OpenCode Zen, Claude, OpenAI and the ones you added), each with its models in a submenu." },
      { kind: "improvement", text: "With OpenCode, the Code session list can be grouped by model: Group by › Model puts sessions under their provider, and each provider’s + starts a new session on one of its models." },
      { kind: "fix", text: "Models a core lists itself, such as OpenCode’s free Zen models, can be removed in Settings › Models and brought back under Removed models." },
      { kind: "improvement", text: "When the Claude sign-in behind OpenCode’s Claude models ends or a Claude message fails to sign in, a dialog asks you to sign in to Claude again, right there, and can resend the message." },
      { kind: "improvement", text: "Settings › Account shows which Claude account OpenCode’s Claude models use, its plan and when its sign-in ends." },
    ],
  },
  {
    version: "0.3.3",
    date: "2026-11-26",
    items: [
      { kind: "improvement", text: "Settings › Usage is redesigned: tokens by category, model and day, each with its share, and the cost in US dollars for cores that report it." },
      { kind: "fix", text: "Running sessions no longer add generic “exec” icons to the Dock." },
      { kind: "improvement", text: "Another pass over the interface: Chinese text in controls is no longer a step too bold, settings pages share one edge and one select width, and onboarding, approval cards, the side chat and the context report read better." },
      { kind: "improvement", text: "More of the interface is in Simplified Chinese, including What’s new, durations and the context report." },
    ],
  },
  {
    version: "0.3.1",
    date: "2026-12-06",
    items: [
      { kind: "feat", text: "Long-press a sidebar conversation to enter multi-select mode with an aligned checkbox rail and a floating bulk action bar for Pin, Mark read, Archive and Delete." },
      { kind: "improvement", text: "Prewarmed core pools make switching between DeepSeek Harness, Codex, OpenCode and Antigravity faster without tearing down active background sessions." },
      { kind: "improvement", text: "Tier-1 lossless token and KV-cache optimizations reduce prompt overhead across sub-agents, side chats and hidden threads." },
      { kind: "fix", text: "Workflow reliability and interruption fixes: pressing `Esc` interrupts the foreground turn without stopping detached dynamic workflows, and live child workflow nodes stay running across long thinking pauses." },
      { kind: "feat", text: "The third-generation interface, recreated from Claude Desktop 4.16336.0. It is still in development: not every area is restored yet." },
      { kind: "feat", text: "Import chat history from other coding agents into any core: tool calls are kept and secrets are redacted." },
      { kind: "feat", text: "Dictate into the message box: speech is turned into text on this Mac, and nothing is sent anywhere. Right-click the microphone to pick the microphone and language." },
      { kind: "improvement", text: "This version keeps its own data folder, OpenClaude Desktop v0.3, so an installed 0.2 keeps its sessions." },
    ],
  },
  {
    version: "0.2.186",
    date: "2026-10-15",
    items: [
      { kind: "feat", text: "Split view arranges up to ten sessions in a grid, and a session, the Tasks pane or the terminal can open in its own window." },
      { kind: "feat", text: "Long sessions get chapters: jump between them from the rail beside the transcript, or pin any turn as a chapter." },
      { kind: "feat", text: "Comment on lines in the Changes pane and on plan text; your comments go to the message box." },
      { kind: "feat", text: "Run a code block’s command in the terminal and watch its output under the block." },
      { kind: "feat", text: "The Changes pane lists the branch’s commits, and the git band shows the branch’s pull request when the GitHub CLI is installed." },
      { kind: "feat", text: "Drag sessions in the sidebar to pin them, reorder them or move them between groups." },
      { kind: "feat", text: "Rewind shows the messages you can go back to and which files would change." },
      { kind: "improvement", text: "Open files and the file tree follow changes on disk; HTML, SVG and PDF files show a rendered preview." },
      { kind: "improvement", text: "Preview finds your dev server, explains a failed or stopped server, and remembers the sites you allow." },
      { kind: "improvement", text: "Settings are grouped into General, This computer and Customize; Skills and Plugins are lists you can filter and sort, and the command palette lists session actions." },
    ],
  },
  {
    version: "0.2.185",
    date: "2026-10-13",
    items: [
      { kind: "feat", text: "The app is now called OpenClaude Desktop. Your sessions and settings carry over." },
      { kind: "feat", text: "Choose a speed (Standard, Fast or Ultrafast) for models that offer faster tiers, from the model menu or Settings; `/fast` takes a tier name." },
      { kind: "feat", text: "`/clear` starts a fresh session in the same folder with the same model and settings, and archives the old conversation." },
      { kind: "feat", text: "Ask a side question with `/btw` while a session keeps working." },
      { kind: "feat", text: "The app is available in Simplified Chinese: choose the language in Settings." },
      { kind: "feat", text: "Suggested tasks you put away come back under the message box on Home for their folder; pick one to put its prompt in the message box." },
      { kind: "improvement", text: "Home’s Action Center lists sessions whose last turn failed as Needs input, and hovering one shows what it is waiting for." },
      { kind: "improvement", text: "A new worktree session first refreshes its branch from origin and says which step it is on; without a working Git, a dialog explains how to install it." },
      { kind: "improvement", text: "Starting a new session from a custom sidebar group shows the group it will be added to, with an X to keep it out." },
    ],
  },
  {
    version: "0.2.130",
    date: "2026-10-01",
    items: [
      { kind: "feat", text: "OpenClaude Desktop is now a frame for agent cores: choose one in Settings › Cores. DeepSeek Harness is built in; the others install on demand or use the copy already on this Mac." },
      { kind: "feat", text: "The model menu lists the running core’s models and each model’s reasoning efforts." },
      { kind: "feat", text: "Sessions are saved by the core that ran them; the built-in DeepSeek Harness core keeps them in `~/.dsh`, so the DeepSeek Harness app can open them too." },
      { kind: "feat", text: "Plan mode, queued messages and `/compact` work along with approvals, sub-agents, skills and image input, wherever the running core supports them." },
      { kind: "improvement", text: "While the assistant thinks, the status line can show its reasoning in the transcript, and reads “Thought for Ns” when a thought ends." },
      { kind: "improvement", text: "Reasoning reads as plain text with Copy as quote; thinking before tool calls is an open Thought process step." },
      { kind: "improvement", text: "The Plan pane lists tasks as done, in progress or not done, and stays after a session is reopened." },
    ],
  },
]);

// F (:5070): groups render in this order, labelled New / Improved / Fixed (L, :5095-5099).
export const RELEASE_NOTE_KINDS = Object.freeze(["feat", "improvement", "fix"]);
export const RELEASE_NOTE_KIND_LABELS = Object.freeze({ feat: "New", improvement: "Improved", fix: "Fixed" });
// 4.16336.0 cb63ed069 I: the labels' message ids. "New" here is 新增, not the 新建 button (U-19: the catalog keys it by id).
export const RELEASE_NOTE_KIND_IDS = Object.freeze({ feat: "EGsjZ8G4k5", improvement: "RGAbslYMBE", fix: "BNEz9MFGbU" });

// P (:5059-5069) `n`: the nudge needs an entry whose version is the running version.
export const LOCAL_RELEASE_NOTE_VERSIONS = Object.freeze(RELEASE_NOTES.map((entry) => entry.version));
export function hasReleaseNotes(version, notes = RELEASE_NOTES) {
  return !!version && notes.some((entry) => entry.version === version);
}

// d/p: a plain x.y.z version and its ordering (prerelease/build suffixes are not used locally).
const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;
export function validVersion(value) {
  return typeof value === "string" && VERSION.test(value);
}
export function compareVersions(a, b) {
  const left = VERSION.exec(a).slice(1).map(Number), right = VERSION.exec(b).slice(1).map(Number);
  for (let index = 0; index < 3; index++) if (left[index] !== right[index]) return left[index] - right[index];
  return 0;
}

// B m (:5161-5165): with a valid running version only entries at or below it show; newest first.
export function releaseNotesFor(clientVersion, notes = RELEASE_NOTES) {
  const shown = validVersion(clientVersion)
    ? notes.filter((entry) => validVersion(entry.version) && compareVersions(entry.version, clientVersion) <= 0)
    : [...notes];
  return shown.sort((a, b) => (validVersion(a.version) && validVersion(b.version) ? compareVersions(b.version, a.version) : 0));
}

// I: split on [[keys]] (not followed by another ]) and `code`; text runs stay text.
export function releaseNoteSegments(text) {
  const parts = String(text).split(/\[\[(.+?)\]\](?!\])|`([^`]+)`/), segments = [];
  for (let index = 0; index < parts.length; index += 3) {
    if (parts[index]) segments.push({ type: "text", value: parts[index] });
    const keys = parts[index + 1], code = parts[index + 2];
    if (keys !== undefined) segments.push({ type: "keys", value: keys });
    else if (code !== undefined) segments.push({ type: "code", value: code });
  }
  return segments;
}

// The h4 date: O(new Date(`${date}T00:00:00Z`), {timeZone: "UTC", year: "numeric", month: "long", day: "numeric"}).
export function releaseNoteDate(date, locale = "en-US") {
  return new Intl.DateTimeFormat(locale, { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" }).format(new Date(`${date}T00:00:00Z`));
}
