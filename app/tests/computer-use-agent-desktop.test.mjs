// Settings › Computer use › Backend (electron/computer-use/agent-desktop.cjs): the built-in module by default, untouched;
// with agent-desktop chosen, the screen-wide input goes to the agent-desktop CLI with the built-in posting gates checked
// first, captures and probes stay built-in, and what agent-desktop can't do is refused with a coded error and a next step.
// A fake built-in native and a fake CLI runner answer; nothing is posted and no process is started.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ad = require('../electron/computer-use/agent-desktop.cjs');
const { createAgentToolsHost } = require('../electron/agent-tools-host.cjs');
const { createComputerUse } = require('../electron/computer-use/service.cjs');
const { createFullControl } = require('../electron/computer-use/full-control.cjs');
const { createAxHelper } = require('../electron/computer-use/ax-helper.cjs');
const { fit, scaled } = require('../electron/computer-use/budget.cjs');
const cu = await import('../electron/agent-tools/computer-use.mjs');

const FINDER = 'com.apple.finder';
const DISPLAY = { displayId: 1, bounds: { x: 0, y: 0, width: 1470, height: 956 }, pixelWidth: 2940, pixelHeight: 1912, scaleFactor: 2, isMain: true, name: 'Main' };

/** The built-in module, as the display-pointer tests fake it. probe / front can be changed between calls. */
function fakeBase() {
  const calls = [];
  const state = { probe: { screenLocked: false, secureInput: false, secondsSinceUserInput: 999, axTrusted: true, screenCapture: true }, front: { pid: 10, bundleId: FINDER }, cursor: { x: 300, y: 200 } };
  return {
    calls, state, file: '/x/computer_use.node', available: () => true, loadError: () => null,
    async call(method, params = {}) {
      calls.push([method, params]);
      switch (method) {
        case 'probe': return { ...state.probe };
        case 'listDisplays': return { displays: [DISPLAY] };
        case 'frontmostApp': return { ...state.front };
        case 'cursorPosition': return { ...state.cursor };
        case 'pointOwner': return { owner: { windowId: 50, pid: 10, bundleId: FINDER, layer: 0, ownerName: 'Finder' } };
        case 'captureScreen': {
          const [width, height] = scaled(fit(2940, 1912), params.scale ?? 1);
          return { dataUrl: 'data:image/jpeg;base64,U0NSRUVO', width, height, frameWidth: 2940, frameHeight: 1912, scaleFactor: 2, displayId: 1,
            displayWidth: 1470, displayHeight: 956, displayBounds: DISPLAY.bounds, region: null, excludedBundleIds: [], desktopWindowIds: [], jpegQuality: 0.75 };
        }
        case 'listWindows': return { windows: state.windows ?? [{ window_id: 76, is_main: false, is_minimized: false }, { window_id: 77, is_main: true, is_minimized: false }] };
        case 'hidMouseUp': return { outcome: 'ok', delivered: false, wasHeld: false };
        case 'hidKeyAbort': return { aborted: true };
        case 'menu': return { mode: params.mode, items: [] };
        default: return { outcome: 'ok', delivered: true, builtIn: method };
      }
    },
  };
}
/** A fake agent-desktop: answer(args, options) → envelope (default ok); runs are recorded. */
function fakeRunner(answer = () => ({ ok: true, data: {} })) {
  const runs = [], aborts = [];
  return { runs, aborts, async run(args, options = {}) { runs.push({ args, ...options }); return answer(args, options); }, abort(opId) { aborts.push(opId); }, async status() { return { installed: true }; } };
}
function wrapped({ backend = 'agent-desktop', answer, now } = {}) {
  const base = fakeBase(), runner = fakeRunner(answer);
  const config = { computerUseBackend: backend };
  const native = ad.createBackendNative({ base, runner, backend: () => ad.computerUseBackend(config), log: { warn() {} }, ...(now ? { now } : {}) });
  return { base, runner, native, config };
}
const builtInInput = (base) => base.calls.filter(([m]) => /^(hid(Move|Click|Drag|Scroll|Key|Type|MouseDown|KeyHold)|ax|raw|openApp|drag$)/.test(m));

test('the setting: agent-desktop only when chosen; unset and unknown values read as the built-in', () => {
  assert.equal(ad.computerUseBackend(undefined), 'openclaude');
  assert.equal(ad.computerUseBackend({}), 'openclaude');
  assert.equal(ad.computerUseBackend({ computerUseBackend: 'nope' }), 'openclaude');
  assert.equal(ad.computerUseBackend({ computerUseBackend: 'agent-desktop' }), 'agent-desktop');
  assert.deepEqual(ad.BACKENDS, ['openclaude', 'agent-desktop']);
  assert.equal(ad.validBackend('agent-desktop'), true);
  assert.equal(ad.validBackend('Agent-Desktop'), false);
});

test('OpenClaude (default): every call goes to the built-in module as it is, agent-desktop is never run', async () => {
  const { base, runner, native } = wrapped({ backend: null });
  const params = { point: { x: 1, y: 2 }, button: 'left', count: 1, modifiers: [], animate: false };
  assert.deepEqual(await native.call('hidClick', params), { outcome: 'ok', delivered: true, builtIn: 'hidClick' });
  for (const method of ['axClick', 'hidMouseDown', 'hidKeyHold', 'hidType', 'openApp', 'menu', 'somethingNew']) await native.call(method, { a: 1 });
  assert.deepEqual(base.calls.map(([m]) => m), ['hidClick', 'axClick', 'hidMouseDown', 'hidKeyHold', 'hidType', 'openApp', 'menu', 'somethingNew']);
  assert.strictEqual(base.calls[0][1], params, 'the same params object');
  assert.equal(runner.runs.length, 0);
  assert.equal(native.backend(), 'openclaude');
});

test('agent-desktop: clicks, moves, drags and scrolls go to the CLI (--headed), in the shapes the built-in module answers', async () => {
  const { base, runner, native } = wrapped();
  assert.deepEqual(await native.call('hidClick', { point: { x: 10.5, y: -20 }, button: 'right', count: 2, modifiers: ['cmd', 'shift'] }),
    { outcome: 'ok', delivered: true, clicksDelivered: 2, at: { x: 10.5, y: -20 }, backend: 'agent-desktop' });
  assert.deepEqual(runner.runs.at(-1).args, ['--headed', 'mouse-click', '--xy=10.5,-20', '--button', 'right', '--count', '2', '--modifiers', 'meta', '--modifiers', 'shift']);
  const moved = await native.call('hidMove', { point: { x: 5, y: 6 }, animate: true });
  assert.equal(moved.outcome, 'ok');
  assert.deepEqual(moved.from, { x: 300, y: 200 });
  assert.deepEqual(runner.runs.at(-1).args, ['--headed', 'mouse-move', '--xy=5,6']);
  await native.call('hidDrag', { to: { x: 40, y: 50 } });
  assert.deepEqual(runner.runs.at(-1).args, ['--headed', 'drag', '--from-xy=300,200', '--to-xy=40,50'], 'no start: from the cursor');
  await native.call('hidDrag', { from: { x: 1, y: 2 }, to: { x: 3, y: 4 } });
  assert.deepEqual(runner.runs.at(-1).args, ['--headed', 'drag', '--from-xy=1,2', '--to-xy=3,4']);
  // Built-in dy > 0 is down; agent-desktop's --dy > 0 is up.
  await native.call('hidScroll', { point: { x: 7, y: 8 }, dx: -2, dy: 3 });
  assert.deepEqual(runner.runs.at(-1).args, ['--headed', 'mouse-wheel', '--x=7', '--y=8', '--dx=-2', '--dy=-3']);
  const before = runner.runs.length;
  assert.equal((await native.call('hidScroll', { point: { x: 7, y: 8 }, dx: 0, dy: 0 })).outcome, 'ok');
  assert.equal(runner.runs.length, before, 'a zero scroll sends nothing (agent-desktop would scroll 3 lines by default)');
  assert.deepEqual(builtInInput(base), [], 'no built-in input was posted');
  await assert.rejects(native.call('hidClick', { point: { x: 1, y: 1 }, modifiers: ['fn'] }), (e) => e.code === 'agent_desktop_unsupported' && /fn/.test(e.message));
  await assert.rejects(native.call('hidClick', { point: { x: 'a', y: 1 } }), (e) => e.code === 'invalid_params');
});

test('agent-desktop: keys through press (names mapped, repeats, shift+down+down one by one); keys it has no name for are refused', async () => {
  const { runner, native } = wrapped();
  assert.deepEqual(await native.call('hidKey', { modifiers: ['cmd', 'shift'], keys: ['a'], repeat: 1, frontPid: 10, opId: 1 }),
    { outcome: 'ok', delivered: true, pressed: 1, times: 1, backend: 'agent-desktop' });
  assert.deepEqual(runner.runs.at(-1), { args: ['press', 'cmd+shift+a'], opId: 1 });
  runner.runs.length = 0;
  await native.call('hidKey', { modifiers: [], keys: ['forward_delete'], repeat: 3, frontPid: 10, opId: 2 });
  assert.deepEqual(runner.runs.map((r) => r.args), [['press', 'forwarddelete'], ['press', 'forwarddelete'], ['press', 'forwarddelete']]);
  runner.runs.length = 0;
  await native.call('hidKey', { modifiers: ['shift'], keys: ['down', 'down'], repeat: 1 });
  assert.deepEqual(runner.runs.map((r) => r.args), [['press', 'shift+down'], ['press', 'shift+down']]);
  runner.runs.length = 0;
  await native.call('hidKey', { modifiers: ['cmd'], keys: [','], repeat: 1 });
  assert.deepEqual(runner.runs.at(-1).args, ['press', 'cmd+comma']);
  await assert.rejects(native.call('hidKey', { modifiers: [], keys: ['f13'], repeat: 1 }), (e) => e.code === 'agent_desktop_unsupported' && /"f13"/.test(e.message));
  await assert.rejects(native.call('hidKey', { modifiers: ['fn'], keys: ['left'], repeat: 1 }), (e) => e.code === 'agent_desktop_unsupported');
  await assert.rejects(native.call('hidKey', { modifiers: [], keys: ['kp_1'], repeat: 1 }), (e) => e.code === 'agent_desktop_unsupported');
});

test('agent-desktop: typing goes into the focused element (find --state focused, then type --stdin); none focused → refused, nothing typed', async () => {
  const { runner, native } = wrapped({ answer: (args) => (args[0] === 'find' ? { ok: true, data: { match: { ref_id: '@s1:e4', role: 'textfield' } } } : { ok: true, data: {} }) });
  assert.deepEqual(await native.call('hidType', { text: 'héllo 👋🏽\nnext', frontPid: 10, opId: 3 }),
    { outcome: 'ok', delivered: true, typed: 12, total: 12, backend: 'agent-desktop' });
  assert.deepEqual(runner.runs[0].args, ['find', '--window-id', 'w-77', '--state', 'focused', '--first'], 'scoped to the front app\'s main window (agent-desktop ids are w-<CGWindowID>)');
  assert.deepEqual(runner.runs[1].args, ['type', '@s1:e4', '--stdin']);
  assert.equal(runner.runs[1].stdin, 'héllo 👋🏽\nnext', 'the text goes on stdin, not in the arguments');
  assert.equal(runner.runs[1].opId, 3);
  assert.equal((await native.call('hidType', { text: '' })).typed, 0);
  const none = wrapped({ answer: () => ({ ok: true, data: {} }) });
  await assert.rejects(none.native.call('hidType', { text: 'x', frontPid: 10 }), (e) => e.code === 'agent_desktop_unsupported' && /keyboard focus/.test(e.message));
  assert.deepEqual(none.runner.runs.map((r) => r.args[0]), ['find'], 'no type was sent');
  const noWindow = wrapped();
  noWindow.base.state.windows = [{ window_id: 5, is_main: false }, { window_id: 6, is_main: false }];
  await assert.rejects(noWindow.native.call('hidType', { text: 'x', frontPid: 10 }), (e) => e.code === 'agent_desktop_unsupported' && /no main window of "com\.apple\.finder"/.test(e.message));
  assert.equal(noWindow.runner.runs.length, 0, 'nothing was run');
});

test('agent-desktop: the built-in posting gates run first (secure input, the lock, the user\'s input, the approved front app); nothing is sent when they refuse', async () => {
  const { base, runner, native } = wrapped();
  base.state.probe.secureInput = true;
  assert.deepEqual(await native.call('hidClick', { point: { x: 1, y: 1 } }), { outcome: 'unsupported', delivered: false, reasonCode: 'secure_input_active', backend: 'agent-desktop' });
  base.state.probe.secureInput = false;
  base.state.probe.screenLocked = true;
  assert.equal((await native.call('hidMove', { point: { x: 1, y: 1 } })).reasonCode, 'screen_locked');
  base.state.probe.screenLocked = false;
  base.state.probe.secondsSinceUserInput = 0.05;
  assert.equal((await native.call('hidScroll', { point: { x: 1, y: 1 }, dx: 0, dy: 1 })).reasonCode, 'user_actively_typing');
  base.state.probe.secondsSinceUserInput = 999;
  base.state.front = { pid: 99, bundleId: 'com.example.other' };
  const key = await native.call('hidKey', { modifiers: [], keys: ['a'], repeat: 2, frontPid: 10 });
  assert.deepEqual([key.reasonCode, key.frontmostBundleId, key.pressed, key.delivered], ['delivery_focus_check_failed', 'com.example.other', 0, false]);
  assert.equal((await native.call('hidType', { text: 'x', frontPid: 10 })).reasonCode, 'delivery_focus_check_failed');
  assert.equal(runner.runs.length, 0, 'agent-desktop was never run');
});

test('agent-desktop: its own last event is not the user\'s input (it resets the idle timer); real input right after it still is', async () => {
  let clock = 1000;
  const { base, runner, native } = wrapped({ now: () => clock });
  await native.call('hidMove', { point: { x: 1, y: 1 } });
  clock += 30;
  base.state.probe.secondsSinceUserInput = 0.03; // the move we just sent
  assert.equal((await native.call('hidClick', { point: { x: 1, y: 1 } })).outcome, 'ok');
  clock += 1000;
  base.state.probe.secondsSinceUserInput = 0.01; // something after our last command: the user
  assert.equal((await native.call('hidClick', { point: { x: 1, y: 1 } })).reasonCode, 'user_actively_typing');
  assert.equal(runner.runs.length, 2);
});

test('agent-desktop: captures, probes, overlays and read-only menus stay built-in; background actions, held input and unknown methods are refused', async () => {
  const { base, runner, native } = wrapped();
  for (const method of ['probe', 'captureScreen', 'captureWindow', 'listWindows', 'listDisplays', 'frontmostApp', 'pointOwner', 'prepareDisplay', 'savePanelProbe', 'setPhantomCursor', 'hidMouseUp', 'listApps']) {
    await native.call(method, {});
    assert.equal(base.calls.at(-1)[0], method, method);
  }
  assert.deepEqual(await native.call('menu', { bundleId: FINDER, mode: 'list', path: [] }), { mode: 'list', items: [] });
  for (const [method, pattern] of [['axClick', /app_click.*app_release/], ['rawType', /app_type/], ['axKey', /app_key/], ['axScroll', /app_scroll/], ['drag', /app_drag/],
    ['focusWindow', /app_focus/], ['menu', /app_menu/], ['bringWindowToActiveSpace', /app_bring_to_current_space/], ['hidMouseDown', /left_click_drag/], ['hidKeyHold', /hold_key/], ['somethingNew', /"somethingNew"/]]) {
    await assert.rejects(native.call(method, { mode: 'press' }), (e) => e.code === 'agent_desktop_unsupported' && pattern.test(e.message) && e.details?.method === method, method);
  }
  assert.equal(runner.runs.length, 0);
  assert.deepEqual(builtInInput(base), []);
  // The Stop / Esc abort reaches both: agent-desktop's running command and the built-in keys.
  await native.call('hidKeyAbort', { opId: 7 });
  assert.deepEqual(runner.aborts, [7]);
  assert.equal(base.calls.at(-1)[0], 'hidKeyAbort');
});

test('agent-desktop: its errors become coded errors that keep whether anything was sent; a missing install is agent_desktop_missing', async () => {
  const answer = (code, delivery = 'not_delivered') => () => ({ ok: false, error: { code, message: 'nope', disposition: { delivery } } });
  for (const [code, expected] of [['PERM_DENIED', 'agent_desktop_permission'], ['POLICY_DENIED', 'agent_desktop_refused'], ['ACTION_NOT_SUPPORTED', 'agent_desktop_unsupported'], ['TIMEOUT', 'agent_desktop_failed']]) {
    const { native } = wrapped({ answer: answer(code) });
    await assert.rejects(native.call('hidKey', { modifiers: ['cmd'], keys: ['q'], repeat: 1 }), (e) => e.code === expected && e.details.agentDesktopCode === code && /Nothing was sent/.test(e.message), code);
  }
  const partly = wrapped({ answer: answer('ACTION_FAILED', 'delivered_unverified') });
  await assert.rejects(partly.native.call('hidClick', { point: { x: 1, y: 1 } }), (e) => /Part of it may have been sent/.test(e.message) && e.details.delivery === 'delivered_unverified');
  // The real runner with nothing installed.
  const runner = ad.createAgentDesktopRunner({ env: async () => ({ PATH: '/nowhere' }), find: () => null });
  await assert.rejects(runner.run(['version']), (e) => e.code === 'agent_desktop_missing' && /npm install -g agent-desktop/.test(e.message));
  assert.deepEqual(await runner.status(), { installed: false, install: ad.INSTALL_HINT });
});

/** A child process stand-in for the runner (no process is started). */
function fakeSpawn(script) {
  const started = [];
  const spawn = (file, args, options) => {
    const child = new EventEmitter();
    child.stdout = new EventEmitter(); child.stderr = new EventEmitter();
    let input = '';
    child.stdin = Object.assign(new EventEmitter(), { end(text) { if (text) input += text; queueMicrotask(() => script(child, { file, args, options, input })); } });
    child.kill = () => { child.killed = true; queueMicrotask(() => child.emit('close', null)); };
    started.push({ file, args, options, child, get input() { return input; } });
    return child;
  };
  return { spawn, started };
}

test('the runner: finds the binary, runs it with the given env, reads the last JSON line, passes stdin, and aborts a run', async () => {
  const { spawn, started } = fakeSpawn((child, { args }) => {
    if (args[0] === 'press') return; // never answers: aborted below
    child.stderr.emit('data', 'log line\n');
    child.stdout.emit('data', 'not json\n{"version":"2.6","ok":true,"command":"version","data":{"version":"1.2.0"}}\n');
    child.emit('close', 0);
  });
  const env = { PATH: '/bin', HOME: '/h' };
  const runner = ad.createAgentDesktopRunner({ env: async () => env, find: ({ pathValue }) => (pathValue === '/bin' ? '/opt/homebrew/bin/agent-desktop' : null), spawn });
  const envelope = await runner.run(['version'], { stdin: 'secret' });
  assert.equal(envelope.data.version, '1.2.0');
  assert.equal(started[0].file, '/opt/homebrew/bin/agent-desktop');
  assert.strictEqual(started[0].options.env, env);
  assert.equal(started[0].input, 'secret');
  const pending = runner.run(['press', 'a'], { opId: 9 });
  await new Promise((resolve) => setTimeout(resolve, 5));
  runner.abort(9);
  assert.equal((await pending).aborted, true);
  const silent = ad.createAgentDesktopRunner({ env: async () => env, find: () => '/x/agent-desktop', spawn: fakeSpawn((child) => { child.stderr.emit('data', 'boom'); child.emit('close', 3); }).spawn });
  await assert.rejects(silent.run(['version']), (e) => e.code === 'agent_desktop_failed' && /boom/.test(e.message));
  const slow = ad.createAgentDesktopRunner({ env: async () => env, find: () => '/x/agent-desktop', spawn: fakeSpawn(() => {}).spawn, timeoutMs: 10 });
  await assert.rejects(slow.run(['press', 'a']), (e) => e.code === 'agent_desktop_failed' && /didn't answer within 10 ms/.test(e.message));
});

test('the runner: status reads the version and the permissions agent-desktop reports', async () => {
  const { spawn } = fakeSpawn((child, { args }) => {
    const data = args[0] === 'version' ? { version: '1.2.0' } : { accessibility: { state: 'granted' }, screen_recording: { state: 'denied' }, automation: { state: 'unknown' } };
    child.stdout.emit('data', JSON.stringify({ version: '2.6', ok: true, command: args[0], data }));
    child.emit('close', 0);
  });
  const runner = ad.createAgentDesktopRunner({ env: async () => ({}), find: () => '/usr/local/bin/agent-desktop', spawn });
  assert.deepEqual(await runner.status(), { installed: true, path: '/usr/local/bin/agent-desktop', version: '1.2.0', permissions: { accessibility: 'granted', screen_recording: 'denied' } });
});

test('findAgentDesktop: PATH first, then the usual install folders; only an executable counts', () => {
  const ok = new Set(['/custom/bin/agent-desktop', '/opt/homebrew/bin/agent-desktop', '/h/.npm-global/bin/agent-desktop']);
  const access = (file) => { if (!ok.has(file)) throw new Error('ENOENT'); };
  assert.equal(ad.findAgentDesktop({ pathValue: '/usr/bin:/custom/bin', home: '/h', access, platform: 'darwin' }), '/custom/bin/agent-desktop');
  assert.equal(ad.findAgentDesktop({ pathValue: '/usr/bin', home: '/h', access, platform: 'darwin' }), '/opt/homebrew/bin/agent-desktop', 'a Finder launch\'s short PATH');
  ok.delete('/opt/homebrew/bin/agent-desktop');
  assert.equal(ad.findAgentDesktop({ pathValue: '', home: '/h', access, platform: 'darwin' }), '/h/.npm-global/bin/agent-desktop');
  assert.equal(ad.findAgentDesktop({ pathValue: '', home: '/none', access: () => { throw new Error('x'); }, platform: 'darwin' }), null);
});

// ── Through the real service and tools ───────────────────────────────────────────────────────────────────────────────
function tools({ backend = 'agent-desktop', answer, runner: givenRunner } = {}) {
  const base = fakeBase(), runner = givenRunner ?? fakeRunner(answer);
  const config = { computerUseBackend: backend };
  const native = ad.createBackendNative({ base, runner, backend: () => ad.computerUseBackend(config), log: { warn() {} } });
  const fullControl = createFullControl();
  fullControl.setPreferredMode('full_control');
  const service = createComputerUse({ native, axHelper: createAxHelper({ native }), log: { log() {}, warn() {}, info() {} }, wait: async () => {}, fullControl });
  service.grantsFor('thread-a').grant([{ bundleId: FINDER, displayName: 'Finder' }]);
  const host = createAgentToolsHost({ tmpRoot: fs.mkdtempSync(path.join(os.tmpdir(), 'cu-agent-desktop-')), logger: { warn() {}, log() {} }, modules: [cu],
    isGroupEnabled: () => true, resolveSession: (id) => (id ? { id, cwd: '/work' } : null) });
  host.provide('computerUse', () => ({ service, resolveApps: async () => [], listApps: async () => ({ apps: [] }), ask: async () => 'accept', askTakeover: async () => 'accept' }));
  const call = (name, args = {}) => host.call('thread-a', { name, arguments: args });
  return { base, runner, config, call, host };
}
const body = (result) => JSON.parse(result.content[0].text);

test('tools on agent-desktop: the same tool names, the same built-in screenshot, the official texts; the input went to agent-desktop', async () => {
  const { base, runner, call } = tools({ answer: (args) => (args[0] === 'find' ? { ok: true, data: { match: { ref_id: '@s9:e1' } } } : { ok: true, data: {} }) });
  // The model sees the same tools whichever backend runs them: the module's list doesn't depend on the setting.
  const names = cu.tools.map((tool) => tool.name);
  for (const name of ['screenshot', 'left_click', 'type', 'key', 'left_mouse_down', 'hold_key', 'app_click', 'request_access']) assert.ok(names.includes(name), name);
  const shot = await call('screenshot', {});
  assert.deepEqual(shot.content.map((part) => part.type), ['image']);
  assert.equal(shot.content[0].data, 'U0NSRUVO', 'the built-in capture (granted apps only)');
  assert.equal((await call('left_click', { coordinate: [100, 100] })).content[0].text, 'Clicked.');
  assert.equal((await call('right_click', { coordinate: [100, 100] })).content[0].text, 'Clicked.');
  assert.equal((await call('scroll', { coordinate: [10, 10], scroll_direction: 'down', scroll_amount: 2 })).content[0].text, 'Scrolled.');
  assert.equal((await call('left_click_drag', { coordinate: [20, 20], start_coordinate: [10, 10] })).content[0].text, 'Dragged.');
  assert.equal((await call('key', { text: 'cmd+a' })).content[0].text, 'Key pressed.');
  assert.equal((await call('type', { text: 'hi' })).content[0].text, 'Typed 2 grapheme(s).');
  const commands = runner.runs.map((r) => r.args.find((a) => !a.startsWith('--')));
  for (const command of ['mouse-move', 'mouse-click', 'mouse-wheel', 'drag', 'press', 'find', 'type']) assert.ok(commands.includes(command), command);
  // Screenshot pixels (2940×1912 at a 2× display, fit to the budget) → global points, as the built-in would post them.
  const click = runner.runs.find((r) => r.args[1] === 'mouse-click');
  assert.match(click.args[2], /^--xy=\d+(\.\d+)?,\d+(\.\d+)?$/);
  assert.deepEqual(builtInInput(base), [], 'nothing went to the built-in input');
});

test('tools on agent-desktop: what it can\'t do and a missing install come back as the one refusal shape with a next step', async () => {
  const { call } = tools();
  await call('screenshot', {});
  const down = body(await call('left_mouse_down'));
  assert.deepEqual([down.ok, down.reasonCode], [false, 'agent_desktop_unsupported']);
  assert.match(down.message, /left_click_drag/);
  assert.match(down.next_step, /agent-desktop backend can't do this/);
  const hold = body(await call('hold_key', { text: 'shift', duration: 1 }));
  assert.equal(hold.reasonCode, 'agent_desktop_unsupported');
  // The real runner with nothing installed.
  const missing = tools({ runner: ad.createAgentDesktopRunner({ env: async () => ({ PATH: '' }), find: () => null }) });
  await missing.call('screenshot', {});
  const refused = body(await missing.call('left_click', { coordinate: [100, 100] }));
  assert.deepEqual([refused.ok, refused.reasonCode], [false, 'agent_desktop_missing']);
  assert.match(refused.next_step, /npm install -g agent-desktop.*Backend back to OpenClaude/);
});

test('tools on OpenClaude: the same calls reach the built-in input and never agent-desktop (default unchanged)', async () => {
  const { base, runner, call } = tools({ backend: null });
  await call('screenshot', {});
  assert.equal((await call('left_click', { coordinate: [100, 100] })).content[0].text, 'Clicked.');
  assert.equal((await call('left_mouse_down')).content[0].text, 'Mouse button pressed.');
  assert.equal(runner.runs.length, 0);
  assert.deepEqual(builtInInput(base).map(([m]) => m), ['hidMove', 'hidClick', 'hidMouseDown']);
});

test('main.cjs: the service and app_focus / app_menu use the backend wrapper; the setting is saved only with a known value; Settings can read the status', () => {
  const main = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');
  assert.match(main, /createBackendNative\(\{ base: computerUseNative,\s*backend: \(\) => computerUseAgentDesktop\.computerUseBackend\(config\)/);
  assert.match(main, /createAxHelper\(\{ native: computerUseInputNative \}\)/);
  assert.match(main, /createComputerUse\(\{ native: computerUseInputNative,/);
  assert.match(main, /if \(computerUseAgentDesktop\.validBackend\(p\.computerUseBackend\)\) config\.computerUseBackend = p\.computerUseBackend;/);
  assert.match(main, /action === "computer-use:agent-desktop-status"\) return \{ ok: true, result: await computerUseAgentDesktopRunner\.status\(\) \}/);
  assert.match(main, /createCursor\(\{ BrowserWindow, app, native: computerUseNative \}\)/, 'the phantom cursor keeps the module itself');
});
