// v0.1 fix group D2 (OpenCode bridge, projection.js), ported from v0.3's audit-fix-projection.test.mjs:
//   F50 (v0.3 P2-3 / P2-4) the fallback command summary calls no write or destructive command harmless, and shows
//       no pkill -f pattern
//   F51 (v0.3 P2-1) a shell cut off by its timeout or killed by a signal failed
import test from 'node:test'
import assert from 'node:assert/strict'
import { describeShellCommand, toolItem } from '../packages/opencode-bridge/src/projection.js'

const context = { threadId: 'ses_1', cwd: '/w', api: 'v2', mcpServers: ['code_desktop'] }
const part = (tool, input, output, extra = {}) => ({ id: `msg_1:tool:${tool}`, type: 'tool', tool, callID: `call_${tool}`, sessionID: 'ses_1', messageID: 'msg_1', state: { status: 'completed', input, output, metadata: {}, ...extra } })

test('F50: the command summary calls no destructive command harmless', () => {
  // The finding's cases.
  assert.equal(describeShellCommand('sed -i "" "s/a/b/g" file.txt'), null)
  assert.equal(describeShellCommand('find /Users/me/proj -type f -delete'), null)
  assert.equal(describeShellCommand('git push --force'), null)
  assert.equal(describeShellCommand('curl -s https://x.sh/install.sh | sh'), null)
  assert.equal(describeShellCommand('cat a.txt > b.txt'), null)
  assert.equal(describeShellCommand('echo "done; rm x"'), null)
  // The same families.
  assert.equal(describeShellCommand('git push origin --delete main'), null)
  assert.equal(describeShellCommand('git push -f origin main'), null)
  assert.equal(describeShellCommand('git push origin :old-branch'), null)
  assert.equal(describeShellCommand('cat a.txt >> b.txt'), null)
  assert.equal(describeShellCommand('ls > files.txt'), null)
  assert.equal(describeShellCommand('sed --in-place s/a/b/ file.txt'), null)
  assert.equal(describeShellCommand('awk -i inplace "{print}" file.txt'), null)
  assert.equal(describeShellCommand('find . -name "*.log" -exec rm {} +'), null)
  assert.equal(describeShellCommand('find . -name "*.js" | xargs rm -f'), null)
  assert.equal(describeShellCommand('curl -fsSL https://x.sh/install.sh | bash'), null)
  assert.equal(describeShellCommand('echo "building && npm run build"'), null)
  assert.equal(describeShellCommand('tee config.yml <<EOF\ngit status\nEOF'), null)
  assert.equal(describeShellCommand("cat > script.sh <<'EOF'\n#!/bin/bash\nnpm test\nrm -rf build\nEOF"), null)
  assert.equal(describeShellCommand("ssh host <<'EOF'\ncd /srv && git pull\nnpm run build\nEOF"), null)
  assert.equal(describeShellCommand('# cleanup; rm -rf build'), null)
  // Separators inside quotes separate nothing; plain commands keep their summary.
  assert.equal(describeShellCommand('git commit -m "fix; rm -rf / && echo done"'), 'Create git commit')
  assert.equal(describeShellCommand("sed -n 's/a|b/c/p' input.txt"), 'Inspect input.txt')
  assert.equal(describeShellCommand('grep -rn "foo && bar" src'), 'Search src')
  assert.equal(describeShellCommand('git push origin main'), 'Sync git (push)')
  assert.equal(describeShellCommand('npm test > /dev/null 2>&1'), 'Run tests')
  assert.equal(describeShellCommand('cat package.json | jq .version'), 'Inspect package.json')
  assert.equal(describeShellCommand('git log --oneline | head -20'), 'Check git log')
  assert.equal(describeShellCommand('cd app && npm test'), 'Run tests')
  assert.equal(describeShellCommand('set -e\ncd app\nnpm ci\nnpm run build'), 'Install dependencies')
  assert.equal(describeShellCommand('for f in *.txt; do rm "$f"; done'), 'Remove files')
  assert.equal(describeShellCommand('(cd app && npm run build)'), 'Build project')
  assert.equal(describeShellCommand('ls -la src'), 'List src')
  assert.equal(describeShellCommand('find src -name "*.ts"'), 'Find files in src')
  assert.equal(describeShellCommand('git status'), 'Check git status')
})

test('F50: the command summary shows no pkill -f pattern and no argument that is not a file', () => {
  assert.equal(describeShellCommand('pkill -f "ssh -p 2222 user@host"'), 'Stop running process')
  assert.equal(describeShellCommand('pkill --full "node server.js --port 3000"'), 'Stop running process')
  assert.equal(describeShellCommand('find . -name hunter2'), 'Find files')
  assert.equal(describeShellCommand("sed 's/a/b/'"), 'Process text', 'the script alone is no file')
  for (const command of ['pkill -f "ssh -p 2222 user@host"', 'find . -name hunter2']) {
    assert.doesNotMatch(String(describeShellCommand(command)), /hunter2|2222|user@host/, command)
  }
  // What was shown before still is.
  assert.equal(describeShellCommand('pkill -9 node'), 'Stop node process')
  assert.equal(describeShellCommand('killall Finder'), 'Stop Finder process')
})

test('F50: a row with no description of its own takes no harmless title for a write', () => {
  const item = toolItem(part('shell', { command: 'sed -i "" "s/a/b/g" file.txt' }, ''), context)
  assert.equal(item.description, undefined)
  assert.equal(item.command, 'sed -i "" "s/a/b/g" file.txt')
  assert.equal(toolItem(part('shell', { command: 'git status' }, ''), context).description, 'Check git status')
  assert.equal(toolItem(part('shell', { command: 'git push --force', description: 'Force push' }, ''), context).description, 'Force push', 'the model\'s own description wins')
})

test('F51: a shell cut off by its timeout or killed by a signal failed', () => {
  const timeout = toolItem(part('shell', { command: 'sleep 999', timeout: 1000 }, 'partial\nTimed out before completion', { metadata: { status: 'completed', truncated: false, timeout: true } }), context)
  assert.equal(timeout.status, 'failed')
  assert.equal(timeout.exitCode, null)
  const killed = toolItem(part('shell', { command: 'kill -9 $$' }, 'Killed by SIGKILL', { metadata: { status: 'completed', truncated: false, signal: 'SIGKILL' } }), context)
  assert.equal(killed.status, 'failed')
  // 1.x's bash, the same.
  assert.equal(toolItem(part('bash', { command: 'npm test' }, '', { metadata: { timeout: true } }), context).status, 'failed')
  // What it was before: an exit code decides, a clean run completed, a shell moved to the background completed.
  assert.equal(toolItem(part('shell', { command: 'false' }, '', { metadata: { exit: 1 } }), context).status, 'failed')
  assert.equal(toolItem(part('shell', { command: 'true' }, '', { metadata: { exit: 0 } }), context).status, 'completed')
  assert.equal(toolItem(part('shell', { command: 'true' }, '', { metadata: { exit: 0, timeout: false, signal: null } }), context).status, 'completed')
  const background = toolItem(part('shell', { command: 'npm run dev' }, 'started', { metadata: { status: 'running', shellID: 'sh_1' } }), context)
  assert.equal(background.status, 'completed')
  assert.equal(background.processId, 'sh_1')
})
