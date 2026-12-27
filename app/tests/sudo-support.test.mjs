import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { createRequire } from 'node:module';

import {
  isSudoCommand,
  validateSudoCommand,
  redactSecret,
  stripSudoPromptArtifact,
  buildSudoReviewPrompt,
  parseSudoReviewDecision,
  buildSudoExplainPrompt,
  parseSudoExplainResponse,
} from '../electron/sudo-policy.mjs';
import { tools as sudoTools, group as sudoGroup } from '../electron/agent-tools/sudo.mjs';
import { settingsPatch } from '../electron/preferences.mjs';
import { dictionary } from '../electron/i18n/index.mjs';

const require = createRequire(import.meta.url);
const { createSudoService, sanitizedEnv } = require('../electron/sudo-service.cjs');
const { approvalCopy } = require('../electron/agent-tool-approval.cjs');
const { approvalCardModel } = await import('../src/approval-card-model.mjs');

function fakeSafeStorage({ available = true } = {}) {
  return {
    isEncryptionAvailable: () => available,
    encryptString: (text) => Buffer.from(`enc:${Buffer.from(String(text), 'utf8').toString('base64')}`, 'utf8'),
    decryptString: (buf) => {
      const text = Buffer.from(buf).toString('utf8');
      if (!text.startsWith('enc:')) throw new Error('bad ciphertext');
      return Buffer.from(text.slice(4), 'base64').toString('utf8');
    },
  };
}

function fakeSpawn(handler) {
  const calls = [];
  const spawn = (binary, args, opts) => {
    const child = new EventEmitter();
    child.pid = 424242;
    child.stdin = new PassThrough();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.kill = () => {};
    let stdinText = '';
    child.stdin.on('data', (chunk) => { stdinText += chunk.toString('utf8'); });
    const record = { binary, args, opts, get stdin() { return stdinText; }, child };
    calls.push(record);
    child.stdin.on('finish', () => {
      Promise.resolve().then(() => handler(record));
    });
    return child;
  };
  return { spawn, calls };
}

test('sudo-policy detects direct, wrapped, nested and subshell sudo without false positives', () => {
  for (const cmd of [
    'sudo ls /root',
    '/usr/bin/sudo -u root id',
    'FOO=1 env BAR=2 sudo pmset -g',
    'bash -c "sudo id"',
    'sh -lc \'echo ok && sudo apt update\'',
    'echo $(sudo whoami)',
    'echo `sudo id`',
    'cat file | sudo tee /etc/hosts',
    'eval "sudo rm -rf /tmp/x"',
    'find /tmp -exec sudo rm {} +',
    'doas id',
    'pkexec id',
    'bash <<EOF\nsudo id\nEOF',
  ]) {
    assert.equal(isSudoCommand(cmd), true, `expected sudo: ${cmd}`);
  }
  for (const cmd of [
    'echo "sudo ls"',
    "echo 'sudo rm -rf /'",
    'grep sudo README.md',
    'git commit -m "support sudo mode"',
    'command -v sudo',
    'command -V sudo',
    'which sudo',
    'ls -la /tmp',
  ]) {
    assert.equal(isSudoCommand(cmd), false, `expected non-sudo: ${cmd}`);
  }
  assert.equal(isSudoCommand(['/usr/bin/sudo', '-n', 'id']), true);
  assert.equal(isSudoCommand(['echo', 'sudo']), false);
});

test('sudo-policy validates commands, redacts secrets, and parses review JSON fail-closed', () => {
  assert.equal(validateSudoCommand('').ok, false);
  assert.equal(validateSudoCommand('ls\u0000/').ok, false);
  assert.equal(validateSudoCommand('ls\r/').ok, false);
  assert.equal(validateSudoCommand('ls /').ok, true);
  assert.equal(redactSecret('pw=mysecret123 ok mysecret123', 'mysecret123'), 'pw=[REDACTED] ok [REDACTED]');
  assert.equal(stripSudoPromptArtifact('Password:\nreal err'), 'real err');

  assert.deepEqual(parseSudoReviewDecision('{"approved": true, "reason": "Scoped pmset read"}'), { approved: true, reason: 'Scoped pmset read' });
  assert.deepEqual(parseSudoReviewDecision('```json\n{"approved": false, "reason": "Deletes system files"}\n```'), { approved: false, reason: 'Deletes system files' });
  assert.equal(parseSudoReviewDecision('').approved, false);
  assert.equal(parseSudoReviewDecision('Sure, looks totally fine!').approved, false);
  assert.equal(parseSudoReviewDecision('{"approved": "yes"}').approved, false);
  assert.equal(parseSudoReviewDecision('{"reason": "missing flag"}').approved, false);

  const prompt = buildSudoReviewPrompt({ command: 'pmset -g', cwd: '/tmp', reason: 'check power', userRequest: 'check sleep settings' });
  assert.match(prompt, /pmset -g/);
  assert.match(prompt, /check sleep settings/);
  assert.match(prompt, /untrusted data/i);

  const explainPrompt = buildSudoExplainPrompt({ command: 'chmod 777 /etc/hosts', cwd: '/tmp', locale: 'zh-CN' });
  assert.match(explainPrompt, /简体中文/);
  assert.match(explainPrompt, /chmod 777/);
  assert.deepEqual(parseSudoExplainResponse('```json\n{"summary":"Modifies hosts","effects":["Opens write access"],"risk":"high"}\n```'), {
    summary: 'Modifies hosts',
    effects: ['Opens write access'],
    risk: 'high',
  });
  assert.deepEqual(parseSudoExplainResponse('Plain explanation text.'), {
    summary: 'Plain explanation text.',
    effects: [],
    risk: 'unknown',
  });
  assert.deepEqual(parseSudoExplainResponse(''), { summary: '', effects: [], risk: 'unknown' });
});

test('sudo-service encrypts password, verifies before replacing, sanitizes env, feeds stdin, and redacts output', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oc-sudo-test-'));
  const file = path.join(dir, 'sudo-password.bin');
  let enabled = false;
  let verifyPass = true;
  const { spawn, calls } = fakeSpawn((rec) => {
    const pw = rec.stdin.replace(/\n$/, '');
    if (rec.args.includes('-v')) {
      if (verifyPass && pw === 'correct-pass') {
        rec.child.emit('close', 0, null);
      } else {
        rec.child.stderr.end('Sorry, try again.\n');
        rec.child.emit('close', 1, null);
      }
      return;
    }
    rec.child.stdout.end(`echo:${pw}:ok\n`);
    rec.child.stderr.end(`Password:\nerr:${pw}\n`);
    rec.child.emit('close', 0, null);
  });

  const svc = createSudoService({
    file,
    safeStorage: fakeSafeStorage(),
    spawn,
    sudoBinary: '/usr/bin/sudo',
    isEnabled: () => enabled,
    getPlatform: () => 'darwin',
    env: () => ({ HOME: '/Users/test', PATH: '/custom/bin', CODE_DESKTOP_AGENT_TOOLS_TOKEN: 'secret-token', OPENAI_API_KEY: 'sk-123' }),
    stripEnvKeys: () => ['OPENAI_API_KEY'],
  });
  await svc.ready();

  try {
    assert.deepEqual(svc.status(), { enabled: false, hasPassword: false, storageAvailable: true, platform: 'darwin' });

    // Wrong password rejected and does not save.
    verifyPass = false;
    await assert.rejects(() => svc.savePassword('wrong-pass'), /Incorrect password/);
    assert.equal(svc.hasPassword(), false);

    // Correct password verified and saved encrypted (not plaintext).
    verifyPass = true;
    const saved = await svc.savePassword('correct-pass');
    assert.deepEqual(saved, { ok: true, hasPassword: true, storageAvailable: true });
    const rawOnDisk = fs.readFileSync(file, 'utf8');
    assert.equal(rawOnDisk.includes('correct-pass'), false);
    assert.equal('password' in svc.status(), false);

    // Invalid replacement does not overwrite existing valid password.
    verifyPass = false;
    await assert.rejects(() => svc.savePassword('wrong-new'), /Incorrect password/);
    verifyPass = true;

    // Disabled toggle refuses execution.
    await assert.rejects(() => svc.run({ command: 'id', cwd: dir }), /turned off in Settings/);

    // Enabled toggle executes cleanly with sanitized env, stdin password, and redacted output.
    enabled = true;
    const result = await svc.run({ command: 'id', cwd: dir });
    assert.equal(result.exitCode, 0);
    assert.equal(result.stdout, 'echo:[REDACTED]:ok\n');
    assert.equal(result.stderr, 'err:[REDACTED]\n');

    const runCall = calls.at(-1);
    assert.equal(runCall.binary, '/usr/bin/sudo');
    assert.deepEqual(runCall.args, ['-k', '-S', '-p', '', '--', '/bin/sh', '-c', 'id']);
    assert.equal(runCall.stdin, 'correct-pass\n');
    assert.equal(runCall.opts.env.CODE_DESKTOP_AGENT_TOOLS_TOKEN, undefined);
    assert.equal(runCall.opts.env.OPENAI_API_KEY, undefined);
    assert.match(runCall.opts.env.PATH, /\/custom\/bin/);

    const envCheck = sanitizedEnv({ HOME: '/h', CODE_DESKTOP_FOO: '1', ELECTRON_RUN_AS_NODE: '1', MY_SECRET: 'x' }, ['MY_SECRET']);
    assert.equal(envCheck.CODE_DESKTOP_FOO, undefined);
    assert.equal(envCheck.ELECTRON_RUN_AS_NODE, undefined);
    assert.equal(envCheck.MY_SECRET, undefined);
    assert.equal(envCheck.HOME, '/h');

    // Clear removes file.
    assert.deepEqual(svc.clearPassword(), { ok: true, hasPassword: false, storageAvailable: true });
    assert.equal(fs.existsSync(file), false);
    await assert.rejects(() => svc.run({ command: 'id', cwd: dir }), /No sudo password is saved/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('run_sudo enforces settings opt-in, mandatory user confirmation outside Bypass, and automated security review in Bypass', async () => {
  assert.equal(sudoGroup, 'sudo');
  const runSudo = sudoTools.find((tool) => tool.name === 'run_sudo');
  assert.ok(runSudo);

  const makeCtx = (overrides = {}) => {
    const events = [];
    const ctx = {
      sessionId: 's1',
      cwd: '/tmp/proj',
      requestApproval: async (req) => {
        events.push({ type: 'ask', req });
        return overrides.userAnswer ?? false;
      },
      sudo: {
        isEnabled: () => overrides.enabled ?? true,
        hasPassword: () => overrides.hasPassword ?? true,
        isBypass: async () => overrides.bypass ?? false,
        review: async (req) => {
          events.push({ type: 'review', req });
          return overrides.review ?? { approved: false, reason: 'Flagged as risky.' };
        },
        run: async (req) => {
          events.push({ type: 'run', req });
          return { exitCode: 0, signal: null, stdout: 'ok\n', stderr: '', truncated: false, timedOut: false, aborted: false };
        },
      },
    };
    return { ctx, events };
  };

  // Disabled / missing password fail before asking or reviewing.
  {
    const { ctx, events } = makeCtx({ enabled: false });
    await assert.rejects(() => runSudo.handler({ command: 'id' }, ctx), /turned off in Settings/);
    assert.deepEqual(events, []);
  }
  {
    const { ctx, events } = makeCtx({ hasPassword: false });
    await assert.rejects(() => runSudo.handler({ command: 'id' }, ctx), /No sudo password is saved/);
    assert.deepEqual(events, []);
  }

  // Non-Bypass (Auto / Ask / Accept edits): MUST ask user with managedAsk: true.
  {
    const { ctx, events } = makeCtx({ bypass: false, userAnswer: false });
    await assert.rejects(() => runSudo.handler({ command: 'pmset -g', reason: 'read power' }, ctx), /declined/);
    assert.deepEqual(events.map((e) => e.type), ['ask']);
    assert.equal(events[0].req.kind, 'sudo-command');
    assert.equal(events[0].req.managedAsk, true);
  }
  {
    const { ctx, events } = makeCtx({ bypass: false, userAnswer: true });
    const res = await runSudo.handler({ command: 'pmset -g' }, ctx);
    assert.deepEqual(events.map((e) => e.type), ['ask', 'run']);
    assert.match(res.content[0].text, /Approved: user confirmation/);
  }

  // Bypass + automated security review approved: runs immediately WITHOUT asking user.
  {
    const { ctx, events } = makeCtx({ bypass: true, review: { approved: true, reason: 'Read-only check.' } });
    const res = await runSudo.handler({ command: 'pmset -g' }, ctx);
    assert.deepEqual(events.map((e) => e.type), ['review', 'run']);
    assert.match(res.content[0].text, /Automated security review/);
  }

  // Bypass + automated security review rejected: falls back to mandatory user confirmation with warning reason.
  {
    const { ctx, events } = makeCtx({ bypass: true, review: { approved: false, reason: 'Modifies sudoers' }, userAnswer: false });
    await assert.rejects(() => runSudo.handler({ command: 'visudo' }, ctx), /Modifies sudoers/);
    assert.deepEqual(events.map((e) => e.type), ['review', 'ask']);
    assert.equal(events[1].req.managedAsk, true);
    assert.equal(events[1].req.reviewRejected, true);
    assert.equal(events[1].req.reviewReason, 'Modifies sudoers');
  }
});

test('preferences, approval copy, approval card model, and zh-CN translations support sudo', () => {
  assert.equal(settingsPatch({}, { allowModelSudo: true }).allowModelSudo, true);
  assert.equal(settingsPatch({}, { allowModelSudo: false }).allowModelSudo, false);
  assert.throws(() => settingsPatch({}, { allowModelSudo: 'yes' }), /Invalid sudo commands setting/);

  const sheet = approvalCopy(
    { kind: 'sudo-command', command: 'pmset -g', cwd: '/work', reason: 'Inspect sleep', reviewRejected: true, reviewReason: 'Needs check' },
    { t: (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => v?.[k] ?? ''), assistant: 'Antigravity', session: null },
  );
  assert.match(sheet.message, /sudo/);
  assert.match(sheet.detail, /pmset -g/);
  assert.match(sheet.detail, /Needs check/);
  assert.equal(sheet.allow, 'Run with sudo');

  const card = approvalCardModel({
    method: 'item/commandExecution/requestApproval',
    params: {
      command: 'pmset -g',
      cwd: '/work',
      sessionGrantable: false,
      codeDesktop: {
        agentTool: { kind: 'sudo-command', reason: 'Inspect sleep', reviewRejected: true, reviewReason: 'Unverified scope' },
      },
    },
  });
  assert.equal(card.supported, true);
  assert.equal(card.agentTool, 'sudo-command');
  assert.deepEqual(card.allows, [{ key: 'accept', label: 'Run with sudo', primary: true }]);
  assert.ok(card.context.some((part) => part.key === 'warning' && part.text.includes('Unverified scope')));

  const zh = dictionary('zh-CN');
  assert.ok(zh['Allow models to run sudo commands']);
  assert.ok(zh['Sudo password']);
  assert.ok(zh['Run with sudo']);

  // acp-bridge shell sudo command with structured sudoReview renders an unclipped warning context instead of clamped reason.
  const bridgeCard = approvalCardModel({
    method: 'item/commandExecution/requestApproval',
    params: {
      command: 'sudo -n -l',
      cwd: '/work',
      reason: 'Double check did not approve this sudo command: Unverified scope',
      sessionGrantable: false,
      codeDesktop: {
        sudoCommand: true,
        sudoReview: { rejected: true, reason: 'Unverified scope' },
      },
    },
  });
  assert.equal(bridgeCard.supported, true);
  assert.equal(bridgeCard.sudoCommand, true);
  assert.equal(bridgeCard.reason, null);
  assert.ok(bridgeCard.context.some((part) => part.key === 'warning' && part.text.includes('Unverified scope')));
  assert.deepEqual(bridgeCard.allows, [{ key: 'accept', label: 'Allow once', primary: true }]);
});

test('SourceApprovalCardView separates Reason and Command sections and shows Explain for bridge sudo commands', async () => {
  await import('./support/official-dom-at-load.mjs');
  const path = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const React = (await import('react')).default;
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { createServer } = await import('vite');
  const react = (await import('@vitejs/plugin-react')).default;
  const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const server = await createServer({ configFile: false, root: appDir, plugins: [react()], appType: 'custom', logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
  try {
    const { SourceApprovalCardView } = await server.ssrLoadModule('/src/source-approval-card.jsx');
    const html = renderToStaticMarkup(React.createElement(SourceApprovalCardView, {
      request: {
        method: 'item/commandExecution/requestApproval',
        bridgeApproval: { instanceId: 'sudo-bridge-1' },
        params: {
          command: 'sudo -n -l',
          cwd: '/work',
          reason: 'Double check did not approve this sudo command: Unverified scope',
          sessionGrantable: false,
          codeDesktop: {
            sudoCommand: true,
            sudoReview: { rejected: true, reason: 'Unverified scope' },
          },
        },
      },
      onAction: () => {},
    }));
    assert.match(html, /data-approval-section="reason"[^>]*data-warning=""/);
    assert.match(html, /data-approval-section="command"/);
    assert.match(html, />Reason<\/div>/);
    assert.match(html, />Command<\/div>/);
    assert.match(html, /data-sudo-explain-btn=""/);
    assert.match(html, /Unverified scope/);
    assert.ok(html.indexOf('data-approval-section="reason"') < html.indexOf('data-approval-section="command"'));
  } finally {
    await server.close();
  }
});
