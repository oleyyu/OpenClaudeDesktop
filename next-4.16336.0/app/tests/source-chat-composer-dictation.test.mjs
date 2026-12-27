import './support/official-dom-at-load.mjs'; // U-ALL-FIX-1126 integration: cds-core (wave cc3) reads document at load
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

// R4g-composer CP7 (cov0-03): 2.42304.0 c227f4d5e-Ba-r--Rl.js CQ `return e?null:…` (hideDictation hides the whole
// microphone slot), Code passes hideDictation:!Lf (cc43287c9-DAfOi8yP.js), and shared-8's voice control returns only
// its portal host when neither dictation nor voice mode is available (`if(!p&&!y)return G.host`). This host has
// neither, so the Chat / Cowork composer renders no disabled Microphone / Voice button, no CaretDown beside them and
// no host-written 'Voice is not available with this provider' tooltip, in the new-chat form or the reply form.
// w10-curchat-composer: the card is now the 3.6556.2 shell (code-composer shared-5-Bg6ZMqvt vm / Sm); its hp Actions
// still has the idle-slot cell only when `idle` is passed, so idle=null keeps the slot out (curchat-composer-v3 covers
// the shell itself).
let server, C;
before(async () => {
  server = await createServer({ configFile: false, root: path.resolve(import.meta.dirname, '..'), plugins: [react()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', logLevel: 'error' });
  C = await server.ssrLoadModule('/src/source-chat-composer.jsx');
});
after(() => server?.close());
const noop = () => {};
// The real editor takes inputRef (Editor clones it in); keep it off the DOM node in this fixture.
const Input = ({ inputRef, ...rest }) => React.createElement('div', rest);
const render = props => renderToStaticMarkup(React.createElement(C.SourceChatComposer, {
  editorNode: React.createElement(Input, { className: 'sc-input', contentEditable: true, placeholder: 'How can I help you today?' }),
  draft: '', scope: 'chat:fixture', mode: 'chat', onMode: noop, onMenu: noop, onStop: noop, onFolder: noop,
  disabled: false, busy: false, sending: false, canSend: false, showStop: false,
  model: { model: 'fixture', displayName: 'Fixture' }, permission: 'ask', workdir: '/tmp/fixture', ...props }));
const leadingChin = html => {
  const chin = html.indexOf('data-cds="ChatComposerChin"');
  assert.ok(chin >= 0, 'chin rendered');
  return html.slice(chin);
};

for (const [name, props] of [['new chat', {}], ['new cowork', { mode: 'cowork' }], ['reply', { current: true }],
  ['reply while running', { current: true, busy: true, showStop: true }], ['sending', { sending: true, canSend: true, draft: 'x' }]])
  test(`${name} composer renders no dictation or voice slot`, () => {
    const html = render(props);
    assert.match(html, /data-cds="ChatComposerActions"/);
    assert.doesNotMatch(html, /Dictat|Use voice mode|Voice is not available/, 'no dictation / voice label or host tooltip');
    // 4.16336.0 CdsButton (cds-core) writes `not-in-data-[cds=SplitDropdownButton]` into every button's class (its stacks
    // disabled tone); apart from that class token, no SplitDropdownButton is rendered.
    assert.doesNotMatch(html.replaceAll(':not-in-data-[cds=SplitDropdownButton]:', ':'), /source-chat-voice|SplitDropdownButton/);
    assert.doesNotMatch(html, /data-cds-part="idle-slot"/, 'no idle slot: Actions gets idle=null, as with hideDictation');
    const labels = [...html.matchAll(/<button[^>]*aria-label="([^"]*)"/g)].map(match => match[1]);
    assert.ok(!labels.some(label => /Dictat|voice/i.test(label)), `no microphone or voice button (${labels.join(', ')})`);
  });

test('the reply card Actions hold Add + Send while the chin keeps Model alone (no Microphone + CaretDown pair)', () => {
  // was: assert.equal(labels[0], 'Add files, connectors, and more') in chin; under modelUnderCard Add stays inside ChatComposerActions.
  const html = render({ current: true });
  const chin = leadingChin(html);
  const actions = html.slice(html.indexOf('data-cds="ChatComposerActions"'), html.indexOf('data-cds="ChatComposerChin"'));
  const actionLabels = [...actions.matchAll(/<button[^>]*aria-label="([^"]*)"/g)].map(match => match[1]);
  const chinLabels = [...chin.matchAll(/<button[^>]*aria-label="([^"]*)"/g)].map(match => match[1]);
  assert.equal(actionLabels[0], 'Add files, connectors, and more');
  assert.deepEqual(chinLabels, ['Model: Fixture']);
  assert.ok(!chinLabels.includes('Dictate'));
  assert.equal(chin.split('data-cds="ChatComposerChin"').length - 1, 1);
});

// modelUnderCard (web-live-482626c0a9 shared-562#my): dictation sits in the card's Actions trailing slot
// (`data-testid="composer-dictate"`), dimmed (opacity-40) and inert while disabled or sending.
const fakeMic = React.createElement('button', { type: 'button', 'aria-label': 'Dictate' });
const micFrame = html => /<div class="([^"]*)" data-testid="composer-dictate"([^>]*)>/.exec(html);
test('card dictation: no control → no composer-dictate slot', () => {
  assert.equal(micFrame(render({ current: true })), null);
});
test('card dictation: an available control sits in composer-dictate inside the card, undimmed at rest', () => {
  const frame = micFrame(render({ current: true, dictationControl: fakeMic }));
  assert.ok(frame, 'composer-dictate rendered');
  assert.equal(frame[1], 'flex items-center');
  assert.doesNotMatch(frame[2], /inert/);
});
for (const [name, props] of [['sending', { sending: true }], ['disabled', { disabled: true }]])
  test(`card dictation: ${name} dims the composer-dictate frame (opacity-40, inert)`, () => {
    const frame = micFrame(render({ current: true, dictationControl: fakeMic, ...props }));
    assert.ok(frame, 'composer-dictate rendered');
    assert.equal(frame[1], 'flex items-center opacity-40');
    assert.match(frame[2], /inert=""/);
  });
