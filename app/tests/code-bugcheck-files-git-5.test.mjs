// code-bugcheck-20261208 files-git-5: the popped-out Changes pane refreshes itself (window focus, a 10s poll while it is
// shown), since nothing in main ever sends 'popout-refresh'; an unchanged status keeps its object so a poll re-reads
// the diff only on a change, while Refresh still always re-reads it. (GUI check:
// analysis/code-bugcheck-20261208/fixes/g4-sidebar/probes/files-git-5-probe.mjs.)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const main = fs.readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
const popout = main.slice(main.indexOf('const [gitDismissedKey, setGitKey] = useState(0);'), main.indexOf('const popoutDiff = carriedOverDiff('));

test('PopoutApp polls the Changes status on focus and every 10s while visible', () => {
  assert.match(popout, /const refresh = \(\) => setGitPoll\(\(value\) => value \+ 1\);/);
  // The poll runs only while the window is shown (other gates, e.g. focus for power saving, may be added).
  assert.match(popout, /setInterval\(\(\) => \{[\s\S]{0,300}?document\.visibilityState[\s\S]{0,300}?refresh\(\);[\s\S]{0,40}?\}, GIT_STATUS_RESPONDING_INTERVAL\);/);
  assert.match(popout, /window\.addEventListener\("focus", refresh\);/);
  assert.match(popout, /\}, \[pane, cwd, sessionId, gitDismissedKey, gitPoll\]\);/);
  assert.match(popout, /setGitStatus\(\(previous\) => polled && sameGitStatus\(previous, status\) \? previous : status\);/);
});

