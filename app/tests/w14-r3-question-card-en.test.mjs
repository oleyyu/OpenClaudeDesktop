// W14-code r3 R2T-TS6: the Code transcript's AskUserQuestion card is the card presentation of 3.6556.2 — c2f6611a3 En
// (cc32965c2 `We = Ue !== "dock"`, `let e = We ? ho : xo`), not the dock's c9ed5627b dt. Source-only: the generator's
// --check, the official class strings and copy pinned in c2f6611a3, SSR markup of the En card driven by the host
// approval-draft runtime (preselect, pager, disabled reason, Skip, Other), and the dt card kept for every other surface.
import './support/official-dom-at-load.mjs'; // U-ALL-FIX-1126 integration: cds-core (wave cc3) reads document at load
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const ROOT = path.resolve(import.meta.dirname, '..');
const V1 = path.resolve(ROOT, '../reference/snapshots/claude-3.6556.2-20261025-192807/ion-dist/assets/v1');
const en = fs.readFileSync(path.join(V1, 'c2f6611a3-DBT6B0Bq.js'), 'utf8');
const cc = fs.readFileSync(path.join(V1, 'cc32965c2-BQu1bA_w.js'), 'utf8');
const plan = fs.readFileSync(path.join(V1, 'cb6930dae-Dw_4c1QI.js'), 'utf8');
const count = (text, needle) => text.split(needle).length - 1;
const source = fs.readFileSync(path.join(ROOT, 'src/source-question-card.jsx'), 'utf8');

let server, Card, Model, Async;
before(async () => {
  const [{ createServer }, { default: react }] = await Promise.all([import('vite'), import('@vitejs/plugin-react')]);
  server = await createServer({ configFile: false, root: ROOT, plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
  [Card, Model, Async] = await Promise.all(['/src/source-question-card.jsx', '/src/approval-draft-model.mjs', '/src/source-async-questions.jsx']
    .map(file => server.ssrLoadModule(file)));
});
after(() => server?.close());

function request(questions) {
  return { id: 7, method: 'item/tool/requestUserInput', bridgeApproval: { connectionId: 'c', instanceId: `ts6-${Math.random()}` },
    params: { threadId: 'T', turnId: 'turn', questions } };
}
const two = () => request([
  { id: 'q1', question: 'Which database?', isOther: true, options: [{ label: 'Postgres', description: 'Server' }, { label: 'SQLite' }] },
  { id: 'q2', question: 'Which tests?', isOther: true, multiSelect: true, options: [{ label: 'Unit' }, { label: 'E2E' }] },
]);
function mount(req, props = {}) {
  const runtime = Model.createApprovalDraftRuntime();
  runtime.reconcile([req]);
  const ticket = runtime.ticketFor(req);
  const html = (extra = {}) => renderToStaticMarkup(React.createElement(Card.SourceQuestionCard, { runtime, request: req,
    respond: async () => ({}), getVisibleThreadId: () => 'T', presentation: 'card', ...props, ...extra }));
  return { runtime, ticket, html };
}

test('the generator output is current and cuts En\'s rows (Tn / cn / Sn / Cn / bn / xn)', async () => {
  const { extractQuestionCard } = await import('../scripts/extract-question-card.mjs');
  const result = await extractQuestionCard({ check: true });
  const rows = result.modules.find(m => m.target === 'answer-option.mjs');
  assert.equal(rows.source, 'c2f6611a3-DBT6B0Bq.js');
  for (const name of ['Tn', 'cn', 'Sn', 'Cn', 'bn', 'xn', 'wn']) assert.ok(rows.bindings.some(b => b.name === name), name);
  assert.ok(!rows.bindings.some(b => b.name === 'En'), 'En itself is not cut (E84 2)');
});

test('official pins: cc32965c2 picks En off the dock, En\'s class strings and copy', () => {
  assert.equal(count(cc, 'We=Ue!=="dock"'), 1);
  assert.equal(count(cc, 'let e=We?ho:xo'), 1);
  for (const pin of [
    '"epitaxy-question-card max-w-[480px] outline-none"',
    '`bg-alpha-1 ${Cn} flex gap-md py-md ${',
    '`min-w-0 flex-1 text-body text-primary select-text break-words ${Ie}`',
    '"-my-xs -me-sm flex shrink-0 items-center gap-xs text-caption text-muted-as-secondary"',
    'defaultMessage:"Show previous question"', 'defaultMessage:"Show next question"', 'defaultMessage:"{position} of {count}"',
    'defaultMessage:"Question {n} is unanswered"', 'defaultMessage:"Choose an option or skip this question"',
    '`epitaxy-answer-option relative grid grid-cols-[auto_1fr] items-start gap-x-md gap-y-sm ${Cn} py-lg`',
    '"absolute inset-0 focus-visible:outline-hidden hide-focus-ring focus-visible:shadow-focus"',
    '"pointer-events-none contents text-body text-primary"', '"relative col-start-2 row-start-2 w-full"',
    '`epitaxy-approval-actions flex items-center justify-end gap-sm ${Cn} pb-lg pt-md`',
    'disabledReason:dn', 'icon:"CaretLeft"',
  ]) assert.ok(count(en, pin) >= 1, pin);
  // The host card follows web-live-482626c0a9 c2f6611a3 ki now (ask-ui-live-482626-20261220, gate __gb__451963306 off; was: the
  // 4.16 En strings above: outline-none, `… items-center` header, text-muted-as-secondary pager, hide-focus-ring Other hit,
  // `epitaxy-approval-actions flex items-center justify-end gap-sm …`).
  const live = fs.readFileSync(path.join(ROOT, '../reference/snapshots/claude-web-live-20261219/esm/v1/c2f6611a3-CIFkk0UG.js'), 'utf8');
  for (const pin of ['"epitaxy-question-card max-w-[480px] focus-visible:outline-none focus-visible:after:pointer-events-none',
    '"items-center justify-end @max-xs:flex-wrap-reverse"', '`min-w-0 flex-1 @max-xs:basis-full ${E?"text-body-medium":"text-body"} text-primary select-text`',
    '"flex-1 [unicode-bidi:plaintext]"', '"-my-xs -me-sm gap-xs text-caption text-secondary"',
    '"absolute inset-0 focus-visible:outline-hidden focus-visible:shadow-focus"', '"epitaxy-question-answers flex flex-col"',
    '"epitaxy-approval-actions"} ${U?"epitaxy-question-asks":""} flex-nowrap items-center justify-end gap-sm px-lg pb-lg pt-md`'])
    assert.ok(count(live, pin) >= 1, pin);
  for (const own of ['`epitaxy-question-card max-w-[480px] ${CARD_FOCUS_RING}`',
    '`bg-alpha-1 ${answerOptionInset} flex gap-md py-md items-center justify-end @max-xs:flex-wrap-reverse`',
    'root: "min-w-0 flex-1 @max-xs:basis-full text-body text-primary select-text", title: "flex-1 [unicode-bidi:plaintext]"',
    '"flex shrink-0 items-center -my-xs -me-sm gap-xs text-caption text-secondary"',
    '`epitaxy-answer-option relative grid grid-cols-[auto_1fr] items-start gap-x-md gap-y-sm ${answerOptionInset} py-lg`',
    '"absolute inset-0 focus-visible:outline-hidden focus-visible:shadow-focus"',
    '"pointer-events-none contents text-body text-primary"', '"relative col-start-2 row-start-2 w-full"',
    'DECISION_ROW(`epitaxy-approval-actions flex-nowrap items-center justify-end gap-sm ${answerOptionInset} pb-lg pt-md`)'])
    assert.ok(source.includes(own), own);
});

test('c031798b2: the answer-row divider and the radio mark rules are in the sheet verbatim', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src/source-approval-card.css'), 'utf8');
  const cards = /\("c031798b2","([^"]+)"\)/.exec(plan)[1];
  const divider = '.epitaxy-root .epitaxy-answer-option+.epitaxy-answer-option{border-top:1px solid var(--cds-border)}';
  assert.ok(cards.includes(divider) && css.includes(divider));
  const radio = cards.slice(cards.indexOf('.epitaxy-root .epitaxy-radio-mark{'));
  assert.ok(radio.startsWith('.epitaxy-root .epitaxy-radio-mark{') && css.includes(radio), 'radio mark rules');
});

test('En card: shell, header with the pager, Tn rows with the preselected radio, Other row, Skip / Next', () => {
  const { html } = mount(two());
  const root = /^<div class="([^"]+)" role="group" tabindex="-1" aria-label="Which database\?"/.exec(html());
  assert.ok(root, html().slice(0, 400));
  // ask-ui-live-482626-20261220 (c2f6611a3 ki `ve`; was: outline-none): the inset focus ring.
  for (const cls of ['source-question-card', 'epitaxy-approval-card', 'epitaxy-card-outline', 'epitaxy-question-card', 'max-w-[480px]', 'focus-visible:outline-none', 'focus-visible:after:shadow-focus'])
    assert.ok(root[1].split(' ').includes(cls), cls);
  const markup = html();
  assert.match(markup, /data-approval-presentation="card"/);
  assert.match(markup, /data-approval-card-root=""/);
  // ask-ui-live-482626-20261220, user decision 2026-12-20: the Code card draws ki's __gb__451963306-on branch by default —
  // header `px-lg flex items-start gap-md pt-lg text-body` with a text-body-medium To title and no pager (was: the gate-off
  // `bg-alpha-1 … py-md items-center justify-end @max-xs:flex-wrap-reverse` header holding Vr classic, kept below for
  // pagedFooter={false}).
  assert.match(markup, /<div class="px-lg flex items-start gap-md pt-lg text-body"><div class="flex flex-col gap-0\.5 min-w-0 flex-1 @max-xs:basis-full text-body-medium text-primary select-text"><div class="flex items-baseline gap-x-xs gap-y-1"><div class="min-w-0 break-words flex-1 \[unicode-bidi:plaintext\]">Which database\?<\/div><\/div><\/div><\/div>/);
  // Vr without classic leads the footer: sm ghost arrows, the inert end aria-disabled (not disabled) and pointer-events-none,
  // the count sr-only under 328px.
  assert.match(markup, /<span class="flex shrink-0 items-center me-auto gap-xs text-secondary -ms-sm"><button type="button" data-cds="Button" data-cds-icon-only="" data-cds-ghost="" data-size="sm" class="[^"]*\bpointer-events-none\b[^"]*" aria-label="Show previous question" aria-disabled="true"/);
  assert.match(markup, /<span class="text-caption @max-\[328px\]:sr-only">1 of 2<\/span>/);
  assert.match(markup, /aria-label="Show next question"/);
  const classic = html({ pagedFooter: false });
  assert.match(classic, /<div class="bg-alpha-1 px-lg flex gap-md py-md items-center justify-end @max-xs:flex-wrap-reverse"><div class="flex flex-col gap-0\.5 min-w-0 flex-1 @max-xs:basis-full text-body text-primary select-text"><div class="flex items-baseline gap-x-xs gap-y-1"><div class="min-w-0 break-words flex-1 \[unicode-bidi:plaintext\]">Which database\?<\/div><\/div><\/div><span class="flex shrink-0 items-center -my-xs -me-sm gap-xs text-caption text-secondary">/);
  assert.match(classic, /<span class="text-caption">1 of 2<\/span>/);
  assert.match(classic, /aria-label="Show previous question"[^>]*disabled=""|disabled=""[^>]*aria-label="Show previous question"/);
  assert.match(classic, /<div class="flex epitaxy-approval-actions flex-nowrap items-center justify-end gap-sm px-lg pb-lg pt-md"><span class="contents" data-approval-allow="">/);
  // Tn rows: options[0] preselected (En `_n`), the radio mark's dot, the description in text-secondary.
  // chat-cowork-1to1 r2 (cowork-r2-02): the rows are 4.16336.0 c2f6611a3 Wr over hr, which spreads data-question-answer.
  // ask-ui-live-482626-20261220 (c2f6611a3 Hr over shared-frame u$; was: the code-21 epitaxy-radio-mark with its dot).
  assert.match(markup, /<div class="epitaxy-question-answers flex flex-col"><button type="button" aria-pressed="true" data-question-answer="" class="epitaxy-answer-option flex w-full items-start gap-md px-lg py-lg [^"]*"><span aria-hidden="true" data-checked="" class="cds-check bg-fill-accent border-transparent rounded-full p-1 forced-colors:data-\[checked\]:border-\[color:Highlight\] [^"]*"><span class="size-full rounded-full bg-current text-on-accent forced-colors:bg-\[color:CanvasText\]"><\/span><\/span>/);
  // 4.16336.0 hr: the description is `whitespace-pre-wrap ${descriptionClassName} ${lr}`.
  assert.match(markup, /class="whitespace-pre-wrap text-body text-secondary [^"]*">Server</);
  assert.match(markup, /aria-pressed="false" data-question-answer="" class="epitaxy-answer-option/);
  // The Other row: the hit button, the hidden mark and label; no field until Other is chosen.
  assert.match(markup, /<div class="epitaxy-answer-option relative grid grid-cols-\[auto_1fr\] items-start gap-x-md gap-y-sm px-lg py-lg"><button type="button" aria-pressed="false" aria-label="Other" class="absolute inset-0 /);
  assert.match(markup, /<div aria-hidden="true" class="pointer-events-none contents text-body text-primary"><span aria-hidden="true" data-unchecked="" class="cds-check /);
  assert.doesNotMatch(markup, /Type your own answer here/);
  // Actions: Skip and the primary Next inside the allow arming span; no Back, no digit keycaps, no collapse / dismiss.
  // ask-ui-live-482626-20261220 (ki `fe` on c2f6611a3 or / shared-55 l0), gate-on default: the footer is its own container with
  // the paged marker, the pager first (was: `flex epitaxy-approval-actions flex-nowrap …`, the gate-off row checked above).
  assert.match(markup, /<div class="flex @container epitaxy-approval-footer epitaxy-approval-keeps-hints epitaxy-question-paged flex-nowrap items-center justify-end gap-sm px-lg pb-lg pt-md"><span class="flex shrink-0 items-center me-auto/);
  // ii without plain → shared-55 dp: the whole label, and the hidden ArrowBendUpRight the container rules swap in.
  assert.match(markup, /<span data-approval-whole="">Skip<\/span><span data-approval-short="" aria-hidden="true" class="hidden">/);
  assert.match(markup, />Next</);
  for (const gone of ['>Back<', 'data-cds="Shortcut"><kbd[^>]*>[0-9]', 'View question options', 'Dismiss question', 'epitaxy-expanding-body'])
    assert.doesNotMatch(markup, new RegExp(gone), gone);
});

test('En card state: pager pages, a multiSelect page with nothing chosen holds Next with its reason, the last page names the open question', () => {
  const { runtime, ticket, html } = mount(two());
  runtime.setPage(ticket, 1);
  let markup = html();
  assert.match(markup, />2 of 2</);
  assert.match(markup, /Which tests\?/);
  // multiSelect rows wear the CDS checkbox indicator; nothing is preselected.
  assert.match(markup, /data-unchecked=""[^>]*class="flex shrink-0 size-\[var\(--cds-checkbox\)\]/);
  assert.match(markup, />Submit</);
  assert.match(markup, /Choose an option or skip this question/);
  runtime.selectOption(ticket, 'q2', 'E2E');
  markup = html();
  assert.doesNotMatch(markup, /Choose an option or skip this question/);
  // The first question, preselected, counts as answered: Submit is live.
  assert.doesNotMatch(markup, /is unanswered/);
  // A skipped first question still counts (gn), an unanswered one is named.
  const free = mount(request([
    { id: 'a', question: 'Name?', options: [] },
    { id: 'b', question: 'Colour?', isOther: true, options: [{ label: 'Red' }] },
  ]));
  free.runtime.setPage(free.ticket, 1);
  assert.match(free.html(), /Question 1 is unanswered/);
});

test('En card Other: chosen, the field shows (CdsTextArea with En\'s class and height cap); a free-form question draws its field outright', () => {
  const { runtime, ticket, html } = mount(two());
  runtime.selectOther(ticket, 'q1', { toggle: false });
  const markup = html();
  assert.match(markup, /aria-pressed="true" aria-label="Other"/);
  assert.match(markup, /placeholder="Type your own answer here"/);
  assert.match(markup, /aria-label="Other option"/);
  assert.match(markup, /relative col-start-2 row-start-2 w-full/);
  assert.match(markup, /max-height:calc\(4lh \+ 2 \* var\(--cds-pad-sm\)\)/);
  const free = mount(request([{ id: 'a', question: 'Name?', options: [] }]));
  const html2 = free.html();
  assert.match(html2, /placeholder="Write your answer"/);
  assert.doesNotMatch(html2, /aria-label="Other"/);
  assert.doesNotMatch(html2, /Show previous question/, 'one question: no pager');
  // A question that takes no custom answer (Codex isOther:false) draws no Other row.
  const fixed = mount(request([{ id: 'a', question: 'Pick', isOther: false, options: [{ label: 'X' }] }]));
  assert.doesNotMatch(fixed.html(), /aria-label="Other"/);
});

test('En card answers through the runtime: Next pages, Submit sends the draft, Skip skips (no Back button path needed)', async () => {
  const sent = [];
  const req = two();
  const runtime = Model.createApprovalDraftRuntime();
  runtime.reconcile([req]);
  const ticket = runtime.ticketFor(req);
  assert.ok(runtime.canAdvance(ticket), 'options[0] preselected answers page 1');
  runtime.setPage(ticket, 1);
  const respond = async (payload) => { sent.push(payload); return { ok: true, identity: req.bridgeApproval }; };
  const result = await runtime.skip(ticket, respond, { getVisibleThreadId: () => 'T' });
  assert.equal(result.status, 'answered');
  assert.deepEqual(sent[0].answers, { q1: { answers: ['Postgres'] } });
});

test('every other surface keeps the dt card; the Code transcript passes presentation "card"', () => {
  const { html } = mount(two(), { presentation: undefined });
  const markup = html();
  assert.match(markup, /tabindex="0"/);
  assert.match(markup, /View question options/);
  assert.doesNotMatch(markup, /epitaxy-question-card/);
  const main = fs.readFileSync(path.join(ROOT, 'src/main.jsx'), 'utf8');
  assert.match(main, /presentation=\{mode === "code" \? "card" : undefined\}/);
  assert.match(source, /props\.presentation === "card" \? <SourceQuestionCardEn \{\.\.\.props\} \/> : <SourceQuestionCardDt \{\.\.\.props\} \/>/);
});

test('En card keeps the runtime\'s error line and goes inert while sending (En m)', async () => {
  const req = request([{ id: 'q', question: 'Pick', isOther: true, options: [{ label: 'X' }, { label: 'Y' }] }]);
  const { runtime, ticket, html } = mount(req);
  const result = await runtime.submit(ticket, null, async () => ({ ok: false, error: { message: 'Bridge said no' } }), { getVisibleThreadId: () => 'T' });
  assert.equal(result.status, 'error');
  // ask-ui-live-482626-20261220 (ki: the zr count status precedes the notice line; the row is l0-merged and, gate-on default, a
  // solo footer container; was: `<div class="epitaxy-approval-actions`).
  assert.match(html(), /<span role="status" data-find-omitted="" class="sr-only select-none"><\/span><p class="text-footnote text-danger px-lg pt-md" role="alert">Bridge said no<\/p><div class="flex @container epitaxy-approval-footer epitaxy-approval-keeps-hints epitaxy-question-solo /);
  let release;
  const pending = runtime.submit(ticket, null, () => new Promise((resolve) => { release = resolve; }), { getVisibleThreadId: () => 'T' });
  const busy = html();
  assert.match(busy, /aria-busy="true"/);
  assert.match(busy, /<button type="button" disabled="" aria-pressed="true" data-question-answer="" class="epitaxy-answer-option/);
  release({ ok: true, identity: req.bridgeApproval });
  assert.equal((await pending).status, 'answered');
});

test('Codex async questions follow the Code card: latest paged header, footer pager, responsive Skip, Tn rows, Other row; elsewhere latest dt', () => {
  const item = { id: 'm1', type: 'agentMessage', delivery: 'async', questions: [
    { title: 'Which database should I target?', options: ['Postgres', 'SQLite'] }, { title: 'Anything else?', options: [] }] };
  const render = (presentation) => renderToStaticMarkup(React.createElement(Async.AsyncQuestionsContext.Provider,
    { value: { settled: new Set(), canAnswer: true, answer: async () => {}, skip: () => {}, presentation } }, React.createElement(Async.SourceAsyncQuestions, { item })));
  const code = render('card');
  // ask-ui-live-482626: Codex async questions now match the latest paged Code card (ki with __gb__451963306 on).
  assert.match(code, /^<div class="source-async-questions epitaxy-approval-card [^"]* epitaxy-card-outline epitaxy-question-card max-w-\[480px\] focus-visible:outline-none [^"]*" role="group" tabindex="-1" aria-label="Which database should I target\?" data-approval-card-root="" data-async-questions="m1">/);
  assert.match(code, /<div class="px-lg flex items-start gap-md pt-lg text-body">/);
  assert.match(code, /text-body-medium text-primary select-text/);
  assert.match(code, /<div class="epitaxy-question-answers flex flex-col">/);
  assert.match(code, /aria-pressed="false" data-question-answer="" class="epitaxy-answer-option flex w-full/);
  assert.match(code, /aria-label="Other" class="absolute inset-0 /);
  assert.match(code, /<div class="flex @container epitaxy-approval-footer epitaxy-approval-keeps-hints epitaxy-question-paged flex-nowrap items-center justify-end gap-sm px-lg pb-lg pt-md">/);
  assert.match(code, /@max-\[328px\]:sr-only">1 of 2</);
  assert.match(code, /data-approval-whole="">Skip</);
  assert.match(code, /data-approval-short=""/);
  assert.doesNotMatch(code, />Back</);
  assert.doesNotMatch(code, /bg-alpha-1 px-lg flex gap-md py-md items-center/);
  const other = render(undefined);
  assert.match(other, /epitaxy-approval-gives-way/);
  assert.match(other, /aria-pressed="false" data-question-answer=""/);
  assert.match(other, /<span class="flex-1 select-text">Other<\/span>/);
  assert.doesNotMatch(other, /epitaxy-question-card|hide-focus-ring/);
  const main = fs.readFileSync(path.join(ROOT, 'src/main.jsx'), 'utf8');
  assert.match(main, /presentation: mode === "code" \? "card" : undefined,\n  \}\), \[asyncQuestionsSettled, [^\]]*, mode\]\);/);
});
