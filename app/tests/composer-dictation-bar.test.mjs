// The dictation button and bar against claude.ai's live front end, build 2026-12-22 (c47a58ae1 J, shared-38 bu / Xl,
// c70588cbb Waveform, ce1d55484). was: 4.16336.0 mS, a split button with a caret menu and four bars in place of the mic.
import './support/official-dom-at-load.mjs'; // cds-core reads document at load
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { dictationButtonLabel, rmsFromLevel, waveBars, waveCapacity, waveLevel } from '../src/composer-dictation-model.mjs';

const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, `${message}: ${actual} != ${expected}`);

test('a native level goes back to the RMS it was made from, and silence to 0', () => {
  for (const rms of [0.01, 0.05, 0.2, 1]) near(rmsFromLevel((20 * Math.log10(rms) + 50) / 50), rms, 'rms');
  assert.equal(rmsFromLevel(0), 0);
  assert.equal(rmsFromLevel(undefined), 0);
});

test('the bar level takes the noise floor off and tops out at 1', () => {
  assert.equal(waveLevel(0), 0);
  assert.equal(waveLevel(0.015), 0);
  near(waveLevel(0.1), Math.sqrt(0.085 / 0.985) * 2.2, 'speech');
  assert.equal(waveLevel(1), 1);
});

test('bars: 7px apart, newest at the right, 2px at least, faded over 21px at both ends', () => {
  assert.equal(waveCapacity(350), 50);
  assert.equal(waveCapacity(0), 1);
  const bars = waveBars(Array(50).fill(1), { width: 350 });
  assert.equal(bars.at(-1).x, 343);
  assert.equal(bars.at(-2).x, 336);
  assert.equal(bars[25].height, 20);
  assert.ok(bars.at(-1).height < bars.at(-2).height && bars.at(-2).height < 20);
  assert.equal(bars[0].height, 2, 'a bar at the very edge');
  assert.equal(waveBars([0], { width: 350 })[0].height, 2);
  assert.equal(waveBars([1], { width: 350, offset: 3.5 })[0].x, 339.5, 'the scroll between two samples');
});

test('labels: the Code card idles as Dictate, the chin says how Hold to record starts', () => {
  assert.equal(dictationButtonLabel({ status: 'idle', holdToRecord: true, inCard: true }), 'Dictate');
  assert.equal(dictationButtonLabel({ status: 'idle', holdToRecord: true }), 'Press and hold to record');
});

test('the button and the bar per state', async () => {
  const vite = await createServer({ configFile: false, root: path.resolve(import.meta.dirname, '..'), plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  try {
    const { ComposerDictationButton, DictationBar } = await vite.ssrLoadModule('/src/source-composer-dictation.jsx');
    const base = { shown: true, status: 'idle', holdToRecord: false, holding: false, micSilent: false, getLevel: () => 0, devices: [], languages: [], language: null, guidance: null,
      start() {}, stop() {}, closeGuidance() {}, setHolding() {} };
    const button = (state, placement) => renderToStaticMarkup(React.createElement(ComposerDictationButton, { dictation: { ...base, ...state }, placement }));
    const bar = (state, props) => renderToStaticMarkup(React.createElement(DictationBar, { dictation: { ...base, ...state }, ...props }));

    for (const placement of ['chin', 'card', 'chat']) {
      const idle = button({}, placement);
      assert.equal(idle.match(/<button/g).length, 1, `${placement}: one button, no caret`);
      assert.match(idle, /aria-label="Dictate"/);
      assert.match(idle, /aria-pressed="false"/);
    }
    assert.doesNotMatch(button({ status: 'recording' }, 'card'), / aria-pressed="/, 'a tap recording: the card button is a stop button');
    assert.match(button({ status: 'recording', holding: true }, 'card'), /aria-pressed="true"/, 'push-to-talk: the pressed microphone');
    assert.match(button({ status: 'connecting' }, 'card'), /aria-pressed="true"/);
    assert.match(button({ status: 'finishing' }, 'card'), /aria-label="Finishing dictation…"/);
    assert.equal(button({ shown: false }, 'card'), '');

    assert.equal(bar({}), '');
    assert.equal(bar({ status: 'finishing' }), '');
    assert.match(bar({ status: 'connecting' }), /data-cds="Waveform"/);
    assert.match(bar({ status: 'recording' }), /data-testid="dictation-finish"/);
    assert.doesNotMatch(bar({ status: 'recording' }, { hideActions: true }), /<button/, 'Code: the waveform alone');
    assert.doesNotMatch(bar({ status: 'recording', holding: true }), /<button/, 'push-to-talk ends on release');
    const silent = bar({ status: 'recording', micSilent: true });
    assert.match(silent, /No sound from your microphone/);
    assert.doesNotMatch(silent, /data-cds="Waveform"/);
  } finally { await vite.close(); }
});
