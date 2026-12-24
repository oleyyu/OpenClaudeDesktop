// Composer dictation: the pure model (src/composer-dictation-model.mjs) and the main-process service
// (electron/dictation.cjs) over a fake native module and systemPreferences.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dictationLocale, unspacedLocale, needsDictationSpace, joinDictationText, readDictationPrefs, writeDictationPrefs, guidanceFor, disablesDictation, stableDictationAvailable, dictationButtonLabel, microphoneRows, DICTATION_PREFS_KEY, DICTATION_LANGUAGES } from '../src/composer-dictation-model.mjs';

const require = createRequire(import.meta.url);
const { createDictation } = require('../electron/dictation.cjs');
const { createFixture } = require('./fixtures/dictation-native-fixture.cjs');

test('dictation locale: a pick wins, Auto follows the app language', () => {
  assert.equal(dictationLocale('en-US', 'zh-CN'), 'en-US');
  assert.equal(dictationLocale(null, 'zh-CN'), 'zh-CN');
  assert.equal(dictationLocale(null, 'en-US'), 'en-US');
  assert.equal(dictationLocale(null, 'ja'), 'ja-JP');
  assert.equal(dictationLocale('xx-YY', 'zh-CN'), 'zh-CN');
  assert.equal(dictationLocale(null, 'pt-BR'), 'pt-BR');
  assert.equal(dictationLocale(null, 'nl-NL'), 'en-US');
  assert.equal(unspacedLocale('zh-CN'), true);
  assert.equal(unspacedLocale('en-US'), false);
});

test('dictation prefs: defaults, round trip and junk', () => {
  const store = new Map();
  const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  assert.deepEqual(readDictationPrefs(storage), { language: null, deviceUid: null, holdToRecord: true });
  writeDictationPrefs(storage, { language: 'zh-CN', deviceUid: 'usb-mic', holdToRecord: false });
  assert.deepEqual(readDictationPrefs(storage), { language: 'zh-CN', deviceUid: 'usb-mic', holdToRecord: false });
  store.set(DICTATION_PREFS_KEY, '{nope');
  assert.deepEqual(readDictationPrefs(storage), { language: null, deviceUid: null, holdToRecord: true });
  assert.deepEqual(readDictationPrefs(null), { language: null, deviceUid: null, holdToRecord: true });
});

test('dictation copy: label, guidance and which refusals disable the button', () => {
  assert.equal(dictationButtonLabel({ status: 'idle', holdToRecord: true }), 'Press and hold to record');
  assert.equal(dictationButtonLabel({ status: 'idle', holdToRecord: false }), 'Dictate');
  assert.equal(dictationButtonLabel({ status: 'recording', holdToRecord: true }), 'Stop dictation');
  assert.equal(dictationButtonLabel({ status: 'finishing', holdToRecord: true }), 'Finishing dictation…');
  assert.equal(guidanceFor('microphone_denied').settings, 'microphone');
  assert.equal(guidanceFor('speech_recognition_denied').settings, 'speech');
  assert.equal(guidanceFor('no_input_device').title, 'No microphone found');
  assert.equal(guidanceFor('dictation_disabled').settings, 'dictation');
  assert.match(guidanceFor('no_on_device_recognition', { languageLabel: 'Deutsch' }).title, /^Deutsch /);
  assert.equal(guidanceFor('whatever').title, 'Dictation couldn’t start');
  assert.equal(disablesDictation('no_speech_usage_description'), true);
  assert.equal(disablesDictation('microphone_denied'), false);
  assert.deepEqual(microphoneRows([{ uid: 'a', name: 'A' }, { uid: 'b', name: 'B' }, { uid: '' }], 'b').map((row) => [row.uid, row.checked]), [['a', false], ['b', true]]);
  assert.equal(microphoneRows([{ uid: 'a', name: 'A' }], 'gone')[0].checked, true);
});

const prefs = (status, granted = true) => {
  const asked = [];
  return { asked, getMediaAccessStatus: () => status.value, askForMediaAccess: async (kind) => { asked.push(kind); status.value = granted ? 'granted' : 'denied'; return granted; } };
};
const sender = () => {
  const listeners = new Map();
  return { once: (event, fn) => listeners.set(event, fn), removeListener: (event) => listeners.delete(event), destroy: () => listeners.get('destroyed')?.() };
};

test('dictation service: availability, start, live text, stop, idle', async () => {
  const native = createFixture({ step: 20, reason: null });
  const status = { value: 'not-determined' };
  const system = prefs(status);
  const service = createDictation({ native, systemPreferences: system, platform: 'darwin' });
  const available = await service.call({ op: 'availability', locale: 'zh-CN' });
  assert.equal(available.available, true);
  assert.equal(available.devices.length, 2);
  const started = await service.call({ op: 'start', locale: 'zh-CN', uid: 'usb-mic' }, sender());
  assert.deepEqual(system.asked, ['microphone']);
  assert.equal(started.session, 1);
  assert.deepEqual(native.calls.find((c) => c.method === 'dictationStart').params, { locale: 'zh-CN', uid: 'usb-mic' });
  await new Promise((resolve) => setTimeout(resolve, 70));
  const live = await service.call({ op: 'state' });
  assert.equal(live.state, 'recording');
  assert.ok(live.text.startsWith('今天'));
  await service.call({ op: 'stop' });
  assert.equal((await service.call({ op: 'state' })).state, 'finishing');
  await new Promise((resolve) => setTimeout(resolve, 350));
  const done = await service.call({ op: 'state' });
  assert.equal(done.state, 'idle');
  assert.ok(done.text.length >= 2);
});

test('dictation service: a denied microphone refuses before native start', async () => {
  const native = createFixture({ reason: null });
  const service = createDictation({ native, systemPreferences: prefs({ value: 'denied' }), platform: 'darwin' });
  await assert.rejects(service.call({ op: 'start', locale: 'zh-CN' }), (error) => error.code === 'microphone_denied');
  assert.equal(native.calls.some((c) => c.method === 'dictationStart'), false);
  const available = await service.call({ op: 'availability' });
  assert.equal(available.available, false);
  assert.equal(available.reason, 'microphone_denied');
});

test('dictation service: native refusals keep their code; bad params are dropped', async () => {
  const native = createFixture({ reason: 'no_speech_usage_description' });
  const service = createDictation({ native, systemPreferences: prefs({ value: 'granted' }), platform: 'darwin' });
  const available = await service.call({ op: 'availability', locale: 'zh-CN' });
  assert.equal(available.reason, 'no_speech_usage_description');
  await assert.rejects(service.call({ op: 'start', locale: '../../etc' }), (error) => error.code === 'no_speech_usage_description');
  assert.equal(native.calls.find((c) => c.method === 'dictationStart').params.locale, undefined);
});

test('dictation service: the owner going away cancels the session', async () => {
  const native = createFixture({ reason: null });
  const service = createDictation({ native, systemPreferences: prefs({ value: 'granted' }), platform: 'darwin' });
  const owner = sender();
  await service.call({ op: 'start', locale: 'zh-CN' }, owner);
  owner.destroy();
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(native.calls.some((c) => c.method === 'dictationCancel'));
  assert.equal((await service.call({ op: 'state' })).state, 'idle');
});

test('dictation service: not on macOS or Windows', async () => {
  const service = createDictation({ native: createFixture(), systemPreferences: prefs({ value: 'granted' }), platform: 'linux' });
  assert.equal((await service.call({ op: 'availability' })).reason, 'unsupported_platform');
  await assert.rejects(service.call({ op: 'start' }), (error) => error.code === 'unsupported_platform');
  await assert.rejects(service.call({ op: 'nope' }), /Unknown dictation op/);
});

test('dictation service: open-settings goes to the named privacy pane only', async () => {
  const opened = [];
  const service = createDictation({ native: createFixture(), systemPreferences: prefs({ value: 'granted' }), platform: 'darwin', openExternal: async (url) => opened.push(url) });
  await service.call({ op: 'open-settings', pane: 'speech' });
  await service.call({ op: 'open-settings', pane: 'dictation' });
  await service.call({ op: 'open-settings', pane: 'https://example.com' });
  assert.deepEqual(opened, ['x-apple.systempreferences:com.apple.preference.security?Privacy_SpeechRecognition', 'x-apple.systempreferences:com.apple.Keyboard-Settings.extension', 'x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone']);
});

// marlin-chin fix2: shared-9 t_'s stableDictationAvailable (shared-36 gM: the build's capability, not a permission).
test('stableDictationAvailable: shown and not refused by the build / Mac', () => {
  assert.equal(stableDictationAvailable({ shown: true, disabledReason: null }), true);
  assert.equal(stableDictationAvailable({ shown: true, disabledReason: 'no_speech_usage_description' }), false);
  assert.equal(stableDictationAvailable({ shown: false, disabledReason: null }), false);
  assert.equal(stableDictationAvailable(null), false);
});

test('joinDictationText: official script-aware spacing for mixed CJK and English', () => {
  assert.equal(joinDictationText('帮我查一下', 'Deepgram'), '帮我查一下Deepgram');
  assert.equal(joinDictationText('Deepgram', '的接口'), 'Deepgram的接口');
  assert.equal(joinDictationText('hello', 'world'), 'hello world');
  assert.equal(joinDictationText('hello', ','), 'hello,');
  assert.equal(joinDictationText('3', '.14'), '3.14');
  assert.equal(joinDictationText('hello ', 'world'), 'hello world');
  assert.equal(needsDictationSpace('中文', 'English'), false);
  assert.equal(needsDictationSpace('foo', 'bar'), true);
  assert.ok(DICTATION_LANGUAGES.some((entry) => entry.value === 'yue-CN'));
  assert.ok(DICTATION_LANGUAGES.some((entry) => entry.value === 'en-SG'));
});

test('dictation service: dictationWait push pump emits events and forwards sanitized terms', async () => {
  let startParams = null;
  let waitCount = 0;
  const native = {
    async call(method, params) {
      if (method === 'dictationAvailability') {
        return { available: true, reason: null, authorization: 'authorized', locale: 'zh-CN', engine: 'speech_analyzer', installedLocales: ['en-US', 'zh-CN'] };
      }
      if (method === 'dictationDevices') return { devices: [{ uid: 'mic-1', name: 'Built-in' }] };
      if (method === 'dictationStart') {
        startParams = params;
        return { session: 7, locale: 'zh-CN', engine: 'speech_analyzer', rev: 1 };
      }
      if (method === 'dictationWait') {
        waitCount += 1;
        if (waitCount === 1) {
          return { state: 'recording', session: 7, rev: 2, engine: 'speech_analyzer', committed: '你好', partial: 'Deep', text: '你好Deep', level: 0.42 };
        }
        return { state: 'idle', session: 7, rev: 3, engine: 'speech_analyzer', committed: '你好Deepgram', partial: '', text: '你好Deepgram', level: 0 };
      }
      if (method === 'dictationCancel') return { cancelled: true };
      return {};
    },
  };
  const ownerEvents = [];
  const subEvents = [];
  const owner = { ...sender(), send: (channel, payload) => ownerEvents.push({ channel, payload }), isDestroyed: () => false };
  const service = createDictation({
    native,
    systemPreferences: prefs({ value: 'granted' }),
    platform: 'darwin',
    getDefaultTerms: () => ['  Deepgram  ', 'deepgram', '', 'x'.repeat(65), 'OpenClaude'],
  });
  const unsub = service.subscribe((ev) => subEvents.push(ev));

  const avail = await service.call({ op: 'availability', locale: 'zh-CN' });
  assert.equal(avail.engine, 'speech_analyzer');
  assert.deepEqual(avail.installedLocales, ['en-US', 'zh-CN']);

  await service.call({ op: 'start', locale: 'zh-CN' }, owner);
  assert.deepEqual(startParams.terms, ['Deepgram', 'OpenClaude']);

  await new Promise((resolve) => setTimeout(resolve, 40));
  unsub();

  assert.equal(ownerEvents.length, 2);
  assert.equal(ownerEvents[0].channel, 'desktop:event');
  assert.equal(ownerEvents[0].payload.kind, 'dictation-state');
  assert.equal(ownerEvents[0].payload.committed, '你好');
  assert.equal(ownerEvents[0].payload.partial, 'Deep');
  assert.equal(ownerEvents[1].payload.state, 'idle');
  assert.equal(subEvents.length, 2);
});

test('dictation service: preserves auto locale for dual-locale detection', async () => {
  const native = createFixture({ reason: null });
  const service = createDictation({ native, systemPreferences: prefs({ value: 'granted' }), platform: 'darwin' });
  await service.call({ op: 'start', locale: 'AUTO' }, sender());
  assert.equal(native.calls.find((c) => c.method === 'dictationStart').params.locale, 'auto');
});
