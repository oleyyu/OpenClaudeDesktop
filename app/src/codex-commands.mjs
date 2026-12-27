// Codex desktop actions in the OpenClaude composer. Keep the other cores' names
// and their user-defined commands independent of the selected Codex catalog.
import { t } from '../electron/i18n/index.mjs';
import { speedTiersForModel, STANDARD_SPEED } from '../electron/preferences.mjs';

export function codexCommands(shared) {
  const commands = shared.map((command) => {
    switch (command.id) {
      case 'clear':
        return {
          ...command,
          aliases: ['reset'],
          label: t('New session'),
          description: t('Start a blank chat in this folder'),
        };
      case 'model':
        return { ...command, argumentHint: '[model] [--reasoning level] [--speed tier]' };
      case 'plan':
        return {
          ...command,
          description: t('Toggle plan mode or send a planning request'),
          argumentHint: '[prompt]',
          multiline: true,
        };
      case 'review':
        return { ...command, multiline: true };
      case 'status':
        return { ...command, idle: false };
      case 'btw':
        return { ...command, multiline: true };
      case 'resume':
        return { ...command, description: t('Resume a Codex chat by ID or name') };
      case 'copy':
        return { ...command, description: t('Copy the latest Codex reply, or an earlier reply by number') };
      default:
        return command;
    }
  });
  const sharedAs = (name, id) => ({ ...commands.find((row) => row.id === name), id, aliases: [] });
  const action = (id, description, options = {}) => ({
    id,
    label: t(description),
    description: t(description),
    ...options,
  });
  return [
    sharedAs('clear', 'new'),
    sharedAs('effort', 'reasoning'),
    sharedAs('btw', 'side'),
    action('persistent', 'Use Persistent reasoning for this model', {
      connected: true,
      idle: true,
      multiline: true,
      argumentHint: '[prompt]',
    }),
    action('pin', 'Pin or unpin this chat', { session: true }),
    action('archive', 'Archive this chat', { session: true, idle: true }),
    action('chat', 'Start a standalone chat in a fresh folder', { homeOnly: true, connected: true, idle: true }),
    action('pet', 'Show or hide the OpenClaude companion', { aliases: ['pets'] }),
    action('ide-context', 'Toggle shared VS Code file and line context', { connected: true }),
    action('project', 'Choose a project folder for a new chat', { idle: true }),
    action('worktree', 'Start the next chat in a new Git worktree', { homeOnly: true, idle: true }),
    action('local', 'Use the local folder for the next chat', { homeOnly: true, idle: true }),
    action('pwd', 'Show the current working directory', { aliases: ['cwd'] }),
    action('mention', 'Mention a file in this folder'),
    action('hooks', 'View and manage Codex hooks', { connected: true }),
    action('memories', 'Manage Codex memories', { connected: true }),
    action('experimental', 'Open Codex beta features', { connected: true }),
    action('feedback', 'Open the Codex feedback form', {
      connected: true,
      argumentHint: '[note]',
      multiline: true,
    }),
    action('ps', 'Show background terminals', { session: true }),
    action('stop', 'Stop all background terminals in this chat', { session: true, aliases: ['clean'] }),
    action('subagents', 'Show subagents in this chat', { session: true }),
    action('approve', 'Review a denied action before retrying once', { session: true, aliases: ['auto-review'] }),
    ...commands,
  ];
}

// Validate the complete /model command against the *target* model before
// committing any part of it (codex-rs/tui/src/chatwidget/model_command.rs).
export function codexModelChoice(input, models, currentModel, currentEffort) {
  const invalid = () => new Error(t('Use /model [model] [--reasoning level] [--speed tier].'));
  const words = splitArguments(input, invalid);
  const args = {};
  let flags = true;
  for (let i = 0; i < words.length; i++) {
    const token = words[i];
    if (flags && token === '--') {
      flags = false;
      continue;
    }
    if (flags && token.startsWith('--')) {
      const match = /^--(reasoning|speed)(?:=(.*))?$/.exec(token);
      if (!match || Object.hasOwn(args, match[1])) throw invalid();
      const value = match[2] ?? words[++i];
      if (!value || value.startsWith('--')) throw invalid();
      args[match[1]] = value;
    } else {
      if (!token || args.model) throw invalid();
      args.model = token;
    }
  }
  if (!Object.keys(args).length) throw invalid();
  const name = args.model ?? currentModel;
  const target = models.find((row) => row.model === name || row.id === name);
  if (!target) throw new Error(t('“{name}” isn’t an available model.', { name }));
  const levels = (target.supportedReasoningEfforts ?? []).map((row) => row.reasoningEffort ?? row);
  if (!levels.length && target.defaultReasoningEffort) levels.push(target.defaultReasoningEffort);
  if (args.reasoning && !levels.includes(args.reasoning))
    throw new Error(t('“{name}” isn’t an available effort level.', { name: args.reasoning }));
  const choice = {
    model: target.model ?? target.id,
    effort: args.reasoning ?? ((!args.model && currentEffort) || target.defaultReasoningEffort),
  };
  if (args.speed) {
    const tier = speedTiersForModel(target).find(
      (row) => row.id === args.speed || row.name.toLowerCase() === args.speed.toLowerCase(),
    );
    if (args.speed !== STANDARD_SPEED && !tier)
      throw new Error(t('Speed “{speed}” is unavailable for {model}.', { speed: args.speed, model: name }));
    choice.speed = tier?.key ?? STANDARD_SPEED;
  }
  return choice;
}

// On supported models Codex desktop maps both /persistent and /goal to
// Persistent effort. Existing native goals keep their own lifecycle commands.
export function codexGoalRoute({ name, args, persistentAvailable, currentGoal, current }) {
  const control = /^(?:clear|pause|resume|edit(?:\s[\s\S]*)?)$/i.test(args);
  if (name === 'persistent' || (name === 'goal' && persistentAvailable && !currentGoal && !control))
    return persistentAvailable ? 'persistent' : 'unavailable';
  if (name !== 'goal') return null;
  return !current && !currentGoal && args && !control ? 'create' : 'manage';
}

// Keep the "$" intact. Native Codex resolves these mentions inside prose,
// including names shadowed in the separate OpenClaude "/" namespace.
export function codexSkillToken(text, caret, dismissedAt = null) {
  if (
    !Number.isInteger(caret) ||
    caret < 1 ||
    caret > text.length ||
    (caret < text.length && !/\s/.test(text[caret]))
  )
    return null;
  const match = /(?:^|\s)\$([a-zA-Z0-9_:.-]*)$/.exec(text.slice(Math.max(0, caret - 130), caret));
  if (!match || match[1].length > 127) return null;
  const start = caret - match[1].length - 1;
  return dismissedAt === start ? null : { start, end: caret, query: match[1], dollar: true };
}

export function codexSkillMatches(skills, query) {
  const q = query.toLowerCase(),
    unique = new Map();
  for (const skill of skills ?? []) {
    const key = skill.name?.toLowerCase();
    if (!key || !skill.path || !/^[a-z0-9][a-z0-9_.:-]*$/.test(key) || !key.includes(q) || unique.has(key))
      continue;
    unique.set(key, { ...skill, kind: 'skill', id: '$' + skill.name });
  }
  const rank = (row) => row.id.slice(1).toLowerCase().indexOf(q);
  return [...unique.values()].sort((a, b) => rank(a) - rank(b));
}

function splitArguments(input, invalid) {
  const words = [];
  let quote = '',
    word = '',
    started = false,
    escaped = false;
  for (const ch of input) {
    if (escaped) {
      word += ch;
      escaped = false;
    } else if (ch === '\\' && quote !== "'") {
      escaped = true;
      started = true;
    } else if (quote) {
      if (ch === quote) quote = '';
      else word += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      started = true;
    } else if (/\s/.test(ch)) {
      if (started) words.push(word);
      word = '';
      started = false;
    } else {
      word += ch;
      started = true;
    }
  }
  if (quote || escaped) throw invalid();
  if (started) words.push(word);
  return words;
}

// Codex custom prompts are text templates. Substitute once. A replacement can
// contain dollar signs, other placeholders or shell syntax and stays literal.
export function expandCodexPrompt(body, input) {
  const words = splitArguments(input, () => new Error(t('Check the quotes in your prompt arguments.')));
  const values = new Map(),
    missing = new Set();
  for (const word of words) {
    const i = word.indexOf('=');
    if (i > 0) values.set(word.slice(0, i), word.slice(i + 1));
  }
  const result = body.replace(/\$(\$|[1-9]|[A-Z][A-Z0-9_]*\b)/g, (_, key) => {
    if (key === '$') return '$';
    if (key === 'ARGUMENTS') return words.join(' ');
    if (key.length === 1 && /\d/.test(key)) return words[Number(key) - 1] ?? '';
    if (!values.has(key)) missing.add(key);
    return values.get(key) ?? '';
  });
  if (missing.size)
    throw new Error(
      t('Add the missing prompt arguments: {names}', { names: [...missing].map((key) => key + '=…').join(', ') }),
    );
  return result;
}

// Extra macOS bindings. Keep the host shortcuts outside the local Code view.
const shortcuts = new Map([
  ['MS-KeyP', 'palette'],
  ['MS-KeyS', 'toggle-sidebar'],
  ['M-KeyJ', 'terminal'],
  ['MS-KeyA', 'archive'],
  ['MS-KeyU', 'unread-session'],
  ['MA-KeyS', 'side'],
  ['CS-KeyM', 'reasoning'],
  ['MC-KeyM', 'model'],
  ['CS-KeyG', 'changes'],
  ['MA-KeyO', 'standalone'],
  ['MAS-KeyO', 'project'],
]);
export function codexShortcut(e) {
  if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return null;
  const prefix = (e.metaKey ? 'M' : '') + (e.ctrlKey ? 'C' : '') + (e.altKey ? 'A' : '') + (e.shiftKey ? 'S' : '');
  return shortcuts.get(prefix + '-' + e.code) ?? null;
}
