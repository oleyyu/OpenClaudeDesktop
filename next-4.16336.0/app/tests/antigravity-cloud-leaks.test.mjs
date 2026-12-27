import test from 'node:test';
import assert from 'node:assert/strict';
import { createVtScreen, createCloudIdState, extractCloudTranscript } from '../electron/antigravity-cloud-parser.mjs';

const rule = '─'.repeat(60);
const user = s => '\x1b[34;1m> ' + s + '\x1b[m';
const question = '\x1b[33;1m?\x1b[m 请选择水果：';
const footer = '? for shortcuts              remote · Gemini Helium · medium';
function parse(lines, opts = {}) {
  const vt = createVtScreen({ cols: 60, rows: 32 });
  vt.write(lines.join('\r\n'));
  return extractCloudTranscript(vt, opts);
}
const prose = s => s.items.filter(x => x.type === 'agentMessage').map(x => x.text).join('\n');

for (const [name, overlay] of [
  ['model', ['Switch Model', '  Search:', '> Gemini Helium (current)', 'Keyboard: ↑/↓ Navigate  ←/→ Effort  enter Select', '  esc Go Back']],
  ['resume', ['Conversations', '  Search:', '  private title', 'Keyboard: ↑/↓ Navigate  ←/→ Page  enter Select', '  esc Go back / Clear search']],
  ['config', ['Settings', '  TUI    Remote Agent   (tab to cycle)', '  Search:', '> Agent View on Start          off', 'Keyboard: ↑/↓ Navigate  tab Switch Tab']],
  ['completion', ['   No matches', '  ↑/↓ Navigate · enter Select · tab Complete']],
]) test('real agy composer overlay: ' + name, () => {
  const s = parse(['  keep', rule, name === 'completion' ? '> /plugins' : '>', rule, ...overlay, 'remote · Gemini Helium · medium']);
  assert.equal(prose(s), 'keep');
  assert.equal(s.pendingPrompt, null);
});

test('question chrome and duplicate title stay above the card cutoff', () => {
  const s = parse([user('choose'), '  keep', '', question, '', '\x1b[33;1mQuestion\x1b[m', rule, '',
    'Question 1/1: 请选择水果：', '', '> 1. 苹果', '  2. 梨', '  3. Write-in...', '',
    '  ↑/↓ Navigate · enter Select · esc Skip', 'esc to cancel                   ⚑ 1 needs you · alt+[ agents']);
  assert.equal(prose(s), 'keep');
  assert.equal(s.pendingPrompt.kind, 'question');
  assert.equal(s.pendingPrompt.title, '请选择水果：');
  assert.equal(s.pendingPrompt.questionIndex, 0);
});

test('answered yellow question is a tool receipt, not a new user turn', () => {
  const s = parse([user('choose'), '', question, user('梨'), '', '  keep']);
  assert.deepEqual(s.items.map(x => x.type), ['userMessage','dynamicToolCall','agentMessage']);
  assert.equal(s.items[1].tool, 'AskUserQuestion');
  assert.equal(s.items[1].contentItems[0].text, '梨');
  assert.equal(prose(s), 'keep');
});

test('Ctrl+O, 60 cols: hard wrapped Bash and detached stdout', () => {
  const a = 'a'.repeat(59), b = 'b'.repeat(59);
  const s = parse(['● Bash(printf', a, b, '456789)', '  ⎿', a, b, '456789', '\x1b[31m●\x1b[m Bash(false) (ctrl+o to collapse)', '', '  keep']);
  assert.equal(prose(s), 'keep');
  assert.equal(s.items[0].command, 'printf ' + a + b + '456789');
  assert.equal(s.items[0].aggregatedOutput, a + b + '456789');
  assert.equal(s.items[1].status, 'failed');
});

test('a muted reasoning line that soft wraps does not spill into the answer', () => {
  const s = parse(['▾ Thought Process', '  \x1b[90m' + 'x'.repeat(58) + '\x1b[mcontinued', '', '  keep']);
  assert.equal(prose(s), 'keep');
  assert.match(s.items[0].content[0], /continued/);
});

test('soft-wrapped progress rows stay transient', () => {
  assert.equal(prose(parse(['  keep', '⣷  ' + 'x'.repeat(57) + ' remainder', rule, '>', rule, footer])), 'keep');
});

test('escaped table pipe is not another column', () => {
  assert.equal(prose(parse(['  | a | b |', '  | --- | --- |', '  | x\\|y | z |'])).split('\n').at(-1), '| x\\|y | z |');
});

test('same text submitted again stays optimistic until a new echo arrives', () => {
  const idState = createCloudIdState();
  const lines = [user('repeat'), '', '  done'];
  const first = parse(lines, { idState }).items[0];
  const opt = idState.allocateOptimisticTurn('repeat');
  const options = { idState, optimisticPrompts: [{ id: opt.itemId, turnId: opt.turnId, text: 'repeat' }] };
  const s = parse(lines, options);
  assert.deepEqual(s.confirmedOptimisticIds, []);
  assert.deepEqual(s.items.filter(x => x.type === 'userMessage').map(x => x.id), [first.id, opt.itemId]);
  assert.deepEqual(parse([...lines, '', user('repeat')], options).confirmedOptimisticIds, [opt.itemId]);
});

test('CJK hard-wrapped echo does not create two user messages', () => {
  const text = '这是用于复现终端回显硬换行导致同一条中文消息重复显示的测试'.repeat(2);
  const s = parse([user(text.slice(0, 24)), '\x1b[34;1m  ' + text.slice(24,48) + '\x1b[m', '\x1b[34;1m  ' + text.slice(48) + '\x1b[m'], { optimisticPrompts: [{ id: 'opt', text }] });
  assert.deepEqual(s.confirmedOptimisticIds, ['opt']);
});

test('ordinary examples, code and real approvals remain visible', () => {
  const s = parse(['  esc Go Back', '', '  ● Bash(example)', '', '    const x = 1;', '    ↑/↓ Navigate · enter Select · tab Complete', '', '  keep']);
  assert.match(prose(s), /esc Go Back/);
  assert.match(prose(s), /Bash/);
  assert.match(prose(s), /tab Complete/);
  assert.match(prose(s), /keep/);
});

import { CLOUD_SLASH_CATALOG, isInteractiveCloudSlashCommand } from '../electron/antigravity-cloud-model.mjs';
test('1.6.1 remote picker names match the CLI, no dead /plugins completion', () => {
  for (const command of ['/plugin', '/usage', '/tasks', '/hooks']) {
    assert.ok(isInteractiveCloudSlashCommand(command));
    assert.ok(CLOUD_SLASH_CATALOG.some(c => c.command === command && c.interactive));
  }
  assert.ok(!CLOUD_SLASH_CATALOG.some(c => c.command === '/plugins'));
});

for (const title of ['Antigravity CLI   general    commands    shortcuts   (←/→ or tab to cycle)', '└ Models & Quota', '  Cloud Plugins', 'Tasks', 'Create New Agents', ' Hooks']) {
  test('private picker contents never enter scrollback bubbles: ' + title, () => {
    const nav = title.startsWith('└') ? '  ↑/↓ Scroll · pgup/pgdown Page · esc Close' : 'Keyboard: ↑/↓ Navigate  ←/→ Switch View  esc Close';
    const lines = ['  keep', rule, '>', rule, title, '  Account: test@example.org', '', nav, 'remote · Gemini Helium · medium'];
    assert.equal(prose(parse(lines)), 'keep');
    assert.equal(prose(parse([...lines, '', user('next'), '', '  answer', rule, '>', rule, footer])), 'keep\nanswer');
  });
}

test('Plan mode /plan echo confirms the original prompt once', () => {
  const idState = createCloudIdState();
  const text = '请制定计划';
  const { itemId, turnId } = idState.allocateOptimisticTurn(text);
  const s = parse([user('/plan ' + text)], {idState, optimisticPrompts:[{id:itemId,turnId,text}]});
  assert.deepEqual(s.confirmedOptimisticIds,[itemId]);
  assert.equal(s.items[0].id,itemId);
});

test('a shared 40 character prefix is not confirmation', () => {
  const prefix = 'x'.repeat(40);
  const s = parse([user(prefix+'A')], {optimisticPrompts:[{id:'new',text:prefix+'B'}]});
  assert.deepEqual(s.confirmedOptimisticIds,[]);
});

test('Plan artifact status, review picker and receipt stay out of chat', () => {
  const head = ['  keep', '                 1 artifact · /artifact to review', rule, '>', rule];
  assert.equal(prose(parse([...head, footer])), 'keep');
  assert.equal(prose(parse([...head, 'Action required (1 left)', '› □ new plan.md   open  approve reject', '',
    'Keyboard: ↑/↓ Navigate  y/n Approve/reject', 'remote · Gemini Helium · medium'])), 'keep');
  assert.equal(isInteractiveCloudSlashCommand('/artifact'), true);
  const s = parse([user('/artifact'), '  ⎿  Review submitted', rule, user('[Rejected] plan.md')]);
  assert.deepEqual(s.items.map(x => x.content[0].text), ['[Rejected] plan.md']);
});

test('account chooser OSC link keeps the remote artifact without the account hint', () => {
  const endpoint = 'https://antigravity.google.com/remote/artifact?cascadeId=123';
  const wrapper = 'https://accounts.google.com/AccountChooser?Email=test%40example.org&continue=' + encodeURIComponent(endpoint);
  const link = s => '\x1b]8;;' + wrapper + '\x07' + s + '\x1b]8;;\x07';
  assert.equal(prose(parse(['  ' + link('/path/to/long/filename_for_plan'), '  ' + link('.md') + ' 请审阅'])),
    '[/path/to/long/filename_for_plan.md](' + endpoint + ') 请审阅');
});

test('inline /btw keeps the answer without the spinner, gutter or shortcut', () => {
  const start = ['  keep', '', ' ┃ /btw say OK', ' ┃'];
  const end = [rule, '>', rule, footer];
  assert.equal(prose(parse([...start, ' ┃ ⣻  Thinking... (Enter/Esc to cancel)', ...end])), 'keep');
  const s = parse([...start, ' ┃   OK', ' ┃ Tab to expand · Enter/Esc to dismiss', ...end]);
  assert.equal(s.asides[0].text, 'OK');
  assert.doesNotMatch(prose(s), /dismiss|expand|┃/);
  assert.match(prose(s), /OK/);
});

test('partial quota redraw before footer and keyboard preserves previous conversation', () => {
  const lines = ['  keep', rule, '>', rule, '└ Models & Quota', '', '  Account: test@example.org'];
  assert.equal(prose(parse(lines)), 'keep');
  assert.equal(prose(parse([...lines,'G',rule,'>',rule,footer])), 'keep');
});

test('Esc and redraw may clear the query before clearing suggestions', () => {
  const menu = ['> /add-dir   Add a directory', '  /agents   Inspect agents', '', '  ↑/↓ Navigate · enter Select · tab Complete', footer];
  for (const lines of [[rule, '>', rule, ...menu], [rule, ...menu], [rule, '>', rule, '   No matches', ...menu.slice(2)]]) {
    const s = parse(['  keep', ...lines]);
    assert.equal(prose(s), 'keep');
    assert.equal(s.pendingPrompt, null);
  }
});

test('artifact review rejected state with no remaining count', () => {
  const s = parse(['  keep', rule, '>', rule, 'Action required', '› ✗ rejected plan.md   open  approve reject', '',
    'Keyboard: ↑/↓ Navigate  y/n Approve/reject', 'remote · Gemini Helium · medium']);
  assert.equal(prose(s), 'keep');
});

test('question transition between card dismissal and echo stays private', () => {
  const s = parse([user('choose'), '', question, '', rule, '>', rule, '? for shortcuts                 ⚑ 1 needs you · alt+[ agents']);
  assert.equal(prose(s), '');
});

test('a completed prompt containing a real space is distinct from a single token', () => {
  const s = parse([user('git status')], {optimisticPrompts:[{id:'new',text:'gitstatus'}]});
  assert.deepEqual(s.confirmedOptimisticIds,[]);
});

test('live input with active cancel status never becomes Markdown', () => {
  assert.equal(prose(parse(['  keep',rule,'> /statusline',rule,'esc to cancel                remote · Gemini Helium · medium'])), 'keep');
});

test('partial banner redraw over picker must not expose account or settings', () => {
  const banner = ['      ▄▀▀▄        Antigravity CLI 1.6.1','   ▄▀▀    ▀▀▄     remote wor'];
  assert.equal(prose(parse([...banner,rule,'Settings','  TUI    Remote Agent   (tab to cycle)','  Search:', '> Agent View on Start  off'])), '');
  assert.equal(prose(parse([banner[0],banner[1] + '─'.repeat(30),'└ Models & Quota','','  Account: test@example.org'])), '');
});

test('resizing a previously wrapped echo keeps its original turn identity', () => {
  const state = createCloudIdState();
  const text = '为测试重绘时回显的稳定性而提供的长中文段落'.repeat(3);
  const opt = state.allocateOptimisticTurn(text);
  assert.deepEqual(state.resolveParsedTurnIds([text.slice(0,23)+'\n'+text.slice(23)]),[opt.turnId]);
  assert.deepEqual(state.resolveParsedTurnIds([text]),[opt.turnId]);
});

test('styled partial tool frames wait for a complete header', () => {
  for (const rest of ['', '(printf abcdef', '(file.md) (c', '(file.md) (ctrl']) {
    const s = parse(['  keep', '', '\x1b[32m●\x1b[m \x1b[1;33mBash\x1b[m\x1b[37m' + rest]);
    assert.equal(prose(s), 'keep');
  }
  assert.match(prose(parse(['  ● Bash(example'])), /Bash/);
});

test('redrawing over inline menus drops only the recognizable remaining footer', () => {
  const s = parse(['  keep', '  /changelog            Show release notes and changes', '   ↓ 45 more', '',
    '  ↑/↓ Navigate · enter Select · tab Complete', footer]);
  assert.equal(prose(s), 'keep');
  assert.equal(prose(parse(['  keep',rule,' ┃',' ┃   OK',' ┃ Tab to expand · Enter/Esc to dismiss'])), 'keep');
  assert.equal(prose(parse(['  keep','             1 artifact · /artifact to review',rule,'> /artifact','─────'])), 'keep');
});

test('trust remnants during startup redraw are not agent prose', () => {
  const lines = ['      ▄▀▀▄        Antigravity CLI 1.6.1', '   ▄▀▀    ▀▀▄     remotts of this project?', '',
    'Antigravity CLI requires permission to read, edit, and execute files here.', '', '> Yes, I trust this folder', '  No, exit'];
  const vt = createVtScreen({ cols:100, rows:32 });
  vt.write(lines.join('\r\n'));
  assert.equal(prose(extractCloudTranscript(vt)), '');
});

test('unfinished slash suggestions and plugin loading screen remain terminal-only', () => {
  assert.equal(prose(parse(['  keep',rule,'> /',rule,'> /add-dir      Add a directory','  /agents    Inspect agents'])), 'keep');
  assert.equal(prose(parse(['  keep',rule,'>',rule,'  Cloud Plugins (updating...)','  Installed (0)    Discover (0)   (tab to cycle)',
    '  Loading cloud plugins...', '', 'Keyboard: ↑/↓ Navigate  ←/→ Page  tab Cycle Tabs  esc Exit',footer])), 'keep');
});
