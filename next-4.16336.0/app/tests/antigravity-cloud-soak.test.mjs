import test from 'node:test';
import assert from 'node:assert/strict';
import { createVtScreen, extractCloudTranscript, createCloudIdState } from '../electron/antigravity-cloud-parser.mjs';

const user = text => '\x1b[34;1m> ' + text + '\x1b[m';
const yellow = text => '\x1b[33;1m?\x1b[m' + (text ? ' ' + text : '');
const rule = '─'.repeat(60);
const prose = s => s.items.filter(x => x.type === 'agentMessage').map(x => x.text);
function parse(lines, opts = {}, cols = 80) {
  const vt = createVtScreen({ cols, rows: 24 });
  vt.write(lines.join('\r\n'));
  return extractCloudTranscript(vt, opts);
}
const ask = (title, options, nav) => ['','\x1b[33;1mQuestion\x1b[m',rule,'',...title,'',...options,'',
  '  ↑/↓ Navigate · ' + nav + ' · esc Skip','esc to cancel                   ⚑ 1 needs you · alt+[ agents'];
const fruit = [yellow('选择水果'), yellow('选择颜色')];
const multi = cursor => ask(['Question 1/2: 选择水果'], ['1. [x] 苹果','2. [x] 梨','3. [ ] 桃','4. Write-in...'].map((s,i) => (i===cursor?'> ':'  ')+s), '→ Next · space Toggle · enter Submit');
test('74-column agy numbered checkboxes retain state on each cursor row including Write-in', () => {
  for (let cursor = 0; cursor < 4; cursor++) {
    const s = parse([user('choose'),'',...fruit,...multi(cursor)],{},74);
    assert.equal(s.pendingPrompt.multiSelect,true);
    assert.equal(s.pendingPrompt.selectedIndex,cursor);
    assert.equal(s.pendingPrompt.writeInOptionIndex,3);
    assert.deepEqual(s.pendingPrompt.options.map(o=>[o.label,o.checked]),[['苹果',true],['梨',true],['桃',false],['Write-in...',undefined]]);
  }
});
test('both pages hide the complete question list and preserve previous messages', () => {
  const second = ask(['Question 2/2: 选择颜色'],['> 1. 红','  2. 蓝','  3. Write-in...'],'← Back · enter Submit All');
  for (const [index,page] of [multi(1),second].entries()) {
    const s = parse([user('choose'),'  keep','',...fruit,...page]);
    assert.deepEqual(prose(s),['keep']);
    assert.equal(s.pendingPrompt.questionIndex,index);
  }
});
const start = '请选择你希望在明天的户外活动中带上的物品，可以同时选择多种';
const end = '也可以通过其他选项补充你自己的答案';
const long = [yellow(''),start,'，'+end];
const longCard = ask(['Question 1/1:',start+'，',end],['> 1. [ ] 防晒帽','  2. [ ] 饮用水','  3. [ ] 地图','  4. Write-in...'],'space Toggle · enter Submit');
test('60-column detached question marker and wrapped numbered title do not leak or double render', () => {
  const s = parse([user('choose'),'  keep','',...long,...longCard],{},60);
  assert.equal(s.pendingPrompt.title,start+'，'+end);
  assert.equal(s.pendingPrompt.body,'');
  assert.equal(s.pendingPrompt.detail,'');
  assert.deepEqual(prose(s),['keep']);
});
test('answered wrapped question remains with the original user turn', () => {
  const s = parse([user('choose'),'',...long,user('防晒帽'),'','  收到'],{},60);
  assert.deepEqual(s.items.map(x=>x.type),['userMessage','dynamicToolCall','agentMessage']);
  assert.equal(s.items[1].arguments.questions[0].question,start+'，'+end);
  assert.equal(s.items[1].contentItems[0].text,'防晒帽');
  assert.deepEqual(prose(s),['收到']);
});
test('a plain question mark in an example must not swallow a real prompt', () => {
  const s = parse(['  ?','  示例',user('next'),'  answer']);
  assert.deepEqual(s.items.map(x=>x.type),['agentMessage','userMessage','agentMessage']);
});
test('multi page transition while the footer is still present is not a partial answer', () => {
  const s = parse([user('choose'),'',...fruit,'',rule,'>',rule,'? for shortcuts                 ⚑ 1 needs you · alt+[ agents']);
  assert.deepEqual(prose(s),[]);
});
test('old picker words do not disable the next active question', () => {
  const s = parse([user('list'),'  Projects','  keep',user('choose'),...fruit,...multi(0)]);
  assert.equal(s.pendingPrompt?.kind,'question');
});

const bottom = [rule,'>',rule,'? for shortcuts        remote · Gemini Helium · medium'];
const blue = s => '\x1b[1;34m  '+s+'\x1b[m';
test('idle composer and blue prompt echoes win over pasted OAuth, trust and yes/no examples', () => {
  for (const line of ['Then paste the authorization code from the page:', 'Do you trust the contents of this project?', 'Continue? [y/N]']) {
    for (const body of [[user(line)], [user('example'),blue(line)], [user('example'),'','    '+line,'',...bottom]]) {
      const s = parse(body);
      assert.equal(s.pendingPrompt,null);
      assert.ok(JSON.stringify(s.items).includes(line));
    }
  }
});
test('literal OAuth examples in earlier turns cannot take over a later real card', () => {
  const s = parse([user('example'),'    Then paste the authorization code from the page:',user('pick'),...fruit,...multi(0)]);
  assert.equal(s.pendingPrompt?.kind,'question');
  assert.equal(s.pendingPrompt.title,'选择水果');
});
test('a clipped 60x22 question reuses the verified prompt history without exposing stale yellow markers or blue tails', () => {
  const idState = createCloudIdState();
  const before = [user('choose'),yellow('选择水果'),user('梨'),'  keep',user('请只提问'),blue(start),blue(end)];
  const previous = parse(before,{idState},60);
  const clipped = [user('choose'),yellow('选择水果'),blue(start),blue(end),'',...long,...longCard];
  const s = parse(clipped,{idState,previous},60);
  assert.deepEqual(s.items,previous.items);
  assert.equal(s.pendingPrompt.title,start+'，'+end);
  assert.deepEqual(prose(parse(clipped,{},60)),[]);
  assert.notDeepEqual(parse(clipped,{previous:parse([user('another')])},60).items,previous.items);
});
test('two distinct hard wrap positions still identify one user turn without ignoring inline spaces', () => {
  const ids = createCloudIdState();
  const a = ids.resolveParsedTurnIds(['第一\n段 abcdef ghi\njk']);
  assert.deepEqual(ids.resolveParsedTurnIds(['第一段 ab\ncdef ghijk']),a);
  assert.notDeepEqual(ids.resolveParsedTurnIds(['第一段 ab\ncdefghijk']),a);
});
const hint = '(ctrl+o to collapse)';
const gray = s => '\x1b[37m'+s+'\x1b[m';
test('expanded Bash preserves hyphenated tokens across agy hard wraps but keeps the space after a lone dash', () => {
  for (const [left,right,sep] of [['line-','19',''],['input -','value',' ']]) {
    const s = parse([user('run'),"● Bash(printf '"+left, right+"') "+gray(hint),'  ⎿  done']);
    assert.equal(s.items[1].command,"printf '"+left+sep+right+"'");
  }
});
test('only the styled trailing shortcut in expanded tool output is chrome', () => {
  for(const which of [0,1]) {
    const s = parse([user('run'),'● Bash(printf hi) '+gray(hint),...which?['  ⎿  one']:[],(which?'     ':'  ⎿  ')+'hi '+hint+' '+gray(hint),'','  answer']);
    assert.equal(s.items[1].aggregatedOutput,(which?'one\n':'')+'hi '+hint);
    assert.deepEqual(prose(s),['answer']);
  }
  assert.equal(parse(['● Bash(echo hi)','  ⎿  hi '+gray(hint)]).items[0].aggregatedOutput,'hi '+hint);
});

test('latched CSI 2J does not prevent recovery of a clipped form within the same reset boundary', () => {
  const previous = parse(['\x1b[2J\x1b[H'+user('choose'),yellow('选择水果'),user('梨'),'  keep',user('请只提问'),blue(start),blue(end)],{},60);
  const s = parse(['\x1b[2J\x1b[H'+user('choose'),yellow('选择水果'),blue(start),blue(end),'',...long,...longCard],{previous},60);
  assert.ok(s.resetKey);
  assert.deepEqual(s.items,previous.items);
});
test('detached Glamour quote gutter never turns into inline > in CJK prose', () => {
  const a = '这是一段用于验证渲染效果的长引用内容，其中不仅包含完整';
  const b = '的中文叙述、一个非常非常长并且跨越了多个词汇边界的加粗';
  const s = parse([user('demo'),'  │','  '+a,'  │','  '+b,'  │ 结尾。','','  DONE'],{},60);
  assert.equal(prose(s)[0],'> '+a+b+'结尾。\n\nDONE');
});
test('plain text code ending in shortcuts keeps the same contents with and without following prose', () => {
  for (const after of [[],['','  DONE']]) {
    const s = parse([user('demo'),'','    ? for shortcuts','    esc to cancel','    (ctrl+o to expand)','',...after,...bottom]);
    assert.match(prose(s)[0],/\? for shortcuts\nesc to cancel\n\(ctrl\+o to expand\)/);
  }
});
test('package excludes runtime private profile cache from the app archive', async () => {
  const {readFile} = await import('node:fs/promises');
  const script = JSON.parse(await readFile(new URL('../package.json', import.meta.url))).scripts.package;
  const filters = [...script.matchAll(/--ignore='([^']+)'/g)].map(m=>new RegExp(m[1]));
  assert.ok(filters.some(re=>re.test('/private/var/folders/profile/Cookies')));
});
test('90-column expanded printf keeps the separator before a spaced pipe at column 89', () => {
  const line = "● Bash(printf 'line-01\\n\\n⚠ demo only\\n--- a/demo\\n+++ b/demo\\n@@ -1 +1 @@\\n-old\\n+new\\nA";
  const s = parse([line,"| B\\n') "+gray(hint),'  ⎿  done'],{},90);
  assert.match(s.items[0].command,/A \| B/);
});

test('Esc skipped question belongs to the tool, not a literal assistant question', () => {
  const s = parse([user('pick'), yellow('需要展示哪些视图'), gray('(skipped)'), '', '  跳过', ...bottom]);
  assert.deepEqual(prose(s),['跳过']);
  assert.equal(s.items[1].tool,'AskUserQuestion');
  assert.equal(s.items[1].status,'completed');
  assert.match(prose(parse(['  (skipped)']))[0],/skipped/);
});
test('resize on the same live card preserves previous history and updates the cursor', () => {
  const previous = parse([user('example'),'  DONE',user('请用一次 AskUserQuestion'),blue('提出一个多选问题'),...fruit,...multi(0)]);
  const redraw = [user('example'),'  DONE',user('请用一次 AskUserQuestion'),'  old table tail','  DONE',user('请用一次 AskUserQuestion 提出一个多选问题'),...fruit,...multi(1)];
  const next = parse(redraw,{previous,redrawing:true});
  assert.deepEqual(next.items,previous.items);
  assert.equal(next.pendingPrompt.selectedIndex,1);
  assert.deepEqual(prose(parse(redraw,{previous})),['DONE','old table tail\nDONE']);
});
test('Cloud send completion preserves newer drafts and failed drafts, clearing only acknowledged sends', async () => {
  const {readFile} = await import('node:fs/promises');
  const main = await readFile(new URL('../src/main.jsx',import.meta.url),'utf8');
  const body = main.slice(main.indexOf('const sendAntigravityCloudPrompt = async'),main.indexOf('sendAntigravityCloudPromptRef.current = sendAntigravityCloudPrompt;'));
  for (const [ok,replace,expected] of [[true,true,'second'],[false,false,'first'],[true,false,'']]) {
    let draft = 'first';
    const store = {getSnapshot:()=>({drafts:{c:draft},queuedFollowUps:{}}),setSending(){},clearDraft(){draft='';}};
    const call = async () => { if (replace) draft='second'; return {ok}; };
    const send = Function('cloudApi','cloudSessionStore','reportCloudErrorFor','transcriptRef','t',body+'; return sendAntigravityCloudPrompt;')({call},store,()=>{},{},s=>s);
    await send('c','first',{clearDraft:true});
    assert.equal(draft,expected);
  }
});
test('six-line live composer paste and submitted shortcut examples never form a fake auth card or duplicate', () => {
  const lines = ['示例','Then paste the authorization code from the page:', 'Continue? [y/N]', '? for shortcuts','esc to cancel','(ctrl+o to expand)'];
  const text = lines.join('\n');
  const idState = createCloudIdState();
  const {turnId,itemId:id} = idState.allocateOptimisticTurn(text);
  const opts = {idState,optimisticPrompts:[{id,turnId,text}]};
  const paste = parse([rule,'\x1b[94m>\x1b[m '+lines[0],...lines.slice(1).map(l=>'  '+l),rule,'   remote · Gemini Helium · medium'],opts);
  assert.equal(paste.pendingPrompt,null);
  assert.deepEqual(paste.items.map(i=>i.id),[id]);
  const echo = parse([user(lines[0]),...lines.slice(1).map(blue),'⣷  Generating...',...bottom],opts);
  assert.deepEqual(echo.items.map(i=>i.id),[id]);
  assert.equal(echo.items[0].content[0].text,text);
});
test('when a form overwrites earlier scrollback, keep only history anchored to the same complete current prompt', () => {
  const current = [user('pick'),blue('选择水果和颜色')];
  const previous = parse([user('first'),blue('previous prompt'),'  previous reply',...current]);
  const shown = parse([user('first'),'  partial reply',...current,...fruit,...multi(0)],{previous});
  assert.deepEqual(shown.items,previous.items);
  const other = parse([user('different'),...fruit,...multi(0)],{previous});
  assert.deepEqual(prose(other),[]);
});
test('same open form on resize survives an erase that cuts the top of prior scrollback', () => {
  const previous = parse([user('first'),'  keep',user('pick'),...fruit,...multi(0)]);
  const next = parse(['\x1b[2J\x1b[H'+user('pick'),...fruit,...multi(1)],{previous,redrawing:true});
  assert.deepEqual(next.items,previous.items);
  assert.equal(next.pendingPrompt.selectedIndex,1);
});
test('a live model picker clipping all prompt heads cannot orphan transcript tail on turn zero', () => {
  const previous = parse([user('demo'),'  previous','  keep']);
  const s = parse(['  keep',rule,'>',rule,'Switch Model','','  Search:','> Gemini Helium     (current)','','Keyboard: ↑/↓ Navigate  ←/→ Effort  enter Select  esc Go Back','','   remote · Gemini Helium · medium'],{previous});
  assert.deepEqual(s.items,previous.items);
  assert.equal(s.pendingPrompt,null);
});
test('live slash completion and picker retain earlier turns and never activate a previous OAuth sample', () => {
  const previous = parse([user('first'),'  previous',user('second'),'  keep',...bottom]);
  for (const lines of [
    ['> /clear',rule,'> /clear  Clear conversation and start over','','  ↑/↓ Navigate · enter Select · tab Complete'],
    ['>',rule,'Switch Model','','> Gemini Helium  (current)','','Keyboard: ↑/↓ Navigate  ←/→ Effort  enter Select  esc Go Back']
  ]) {
    const s = parse(['    Then paste the authorization code from the page:',user('second'),'  keep',rule,...lines,'esc to cancel        remote · Gemini Helium · medium'],{previous});
    assert.deepEqual(s.items,previous.items);
    assert.equal(s.pendingPrompt,null);
    const noPrev = parse(['    Then paste the authorization code from the page:',rule,...lines,'esc to cancel        remote · Gemini Helium · medium']);
    assert.equal(noPrev.pendingPrompt,null);
  }
});
test('resize keeps soft-wrapped composer rules and their short tails out of prose',()=>{
  for(const cols of [42,50,56,58,60,80,96,110,140]){
    const divider='─'.repeat(cols+3);
    const s=parse([user('demo'),'  keep','',divider,'>',divider,'? for shortcuts        remote · Gemini Helium · medium'],{},cols);
    assert.deepEqual(prose(s),['keep'],'width '+cols);
    assert.equal(s.pendingPrompt,null);
  }
});
test('wrapped model picker rules and navigation are masked in place after a repaint',()=>{
  for (const cols of [42,56,60,80,92]){
    const divider='─'.repeat(95);
    const picker=[divider,'>',divider,'Switch Model','','  Search:','> Gemini Helium     (current)','','Keyboard: ↑/↓ Navigate  ←/→ Effort  enter Select  esc Go Back'];
    const s=parse([user('demo'),'  keep','',...picker,user('new'),'  result'],{},cols);
    assert.deepEqual(prose(s),['keep','result'],'width '+cols);
    assert.equal(s.pendingPrompt,null);
  }
});
test('a narrow composer never hides independent short rules or literal control examples',()=>{
  const divider='─'.repeat(59);
  const s=parse([user('demo'),'  keep','  ───','  text','  ```txt','  ───','  Keyboard: ↑/↓ Navigate  ←/→ Effort  enter Select','  ```','',divider,'>',divider,'? for shortcuts        remote · Gemini Helium · medium'],{},56);
  const text=prose(s).join('\n');
  assert.equal(text.match(/───/g)?.length,2);
  assert.match(text,/Keyboard: ↑\/↓ Navigate/);
});

test('closed literal fences keep prompt and tool examples as code without crossing a new turn',()=>{
  const rows=['  ~~~text','  Search: README','  ● Bash(echo example)','  ? for shortcuts','  (ctrl+o to expand)','  ~~~'];
  const s=parse([user('demo'),'  examples',...rows,user('after'),'  final',...bottom],{},56);
  assert.equal(s.items.filter(i=>i.type==='userMessage').length,2);
  assert.deepEqual(prose(s),[['examples',...rows.map(r=>r.slice(2))].join('\n'),'final']);
});
test('an unfinished literal fence cannot consume a later turn or its composer',()=>{
  const s=parse([user('demo'),'  ```txt','  unfinished',user('next'),'  final','  ```',...bottom],{},56);
  assert.equal(s.items.filter(i=>i.type==='userMessage').length,2);
  assert.match(prose(s).at(-1),/final/);
  assert.doesNotMatch(prose(s).join('\n'),/remote ·|─{3}/);
});
test('a wrapped picker above a question preserves physical row offsets',()=>{
  const div='─'.repeat(93);
  const s=parse([user('demo'),'  keep',div,'>',div,'Switch Model','  Search:','> Gemini Helium     (current)','Keyboard: ↑/↓ Navigate  ←/→ Effort  enter Select  esc Go Back',user('question'),...fruit,...multi(0)],{},74);
  assert.equal(s.pendingPrompt?.kind,'question');
  assert.equal(s.pendingPrompt?.title,'选择水果');
  assert.deepEqual(prose(s),['keep']);
});

const replayFrame = (label, count = 16) => [
  user(label), '', '  SIMULATED_REPLY_'+label, '',
  ...Array.from({length:count},(_,i)=>['  SECTION_'+i+' 标记。'+label,'']).flat(),
  rule, '>', rule, '? for shortcuts        remote · Gemini Helium · medium',
].join('\r\n');

test('shrinking and reopening the terminal cannot duplicate an unbannered PTY replay', () => {
  const vt=createVtScreen({cols:110,rows:40});
  const body=replayFrame('PILOT_0');
  const state=createCloudIdState('history');
  const read=()=>extractCloudTranscript(vt,{idState:state,sessionId:'history'});
  vt.write('\x1b[H\x1b[2J'+body);
  const before=read();
  for(const height of [22,28,17,37,26,40,39,19]){
    vt.resize(78,height);
    vt.write('\x1b[H\x1b[2J');
    read();
    vt.write(body.slice(0,24));
    read();
    vt.write(body.slice(24));
    const after=read();
    assert.equal(after.items.filter(i=>i.type==='userMessage').length,1,'height '+height);
    assert.deepEqual(prose(after),prose(before));
    assert.deepEqual(read().items,before.items);
  }
});

test('a resize replay preserves prior turns even if two requests have the same text', () => {
  const vt=createVtScreen({cols:100,rows:40});
  const earlier=user('repeat')+'\r\n  earlier answer\r\n';
  const body=replayFrame('repeat');
  vt.write(earlier+body);
  const before=extractCloudTranscript(vt);
  vt.resize(76,21);
  vt.write('\x1b[H\x1b[2J'+body);
  const after=extractCloudTranscript(vt);
  assert.equal(after.items.filter(i=>i.type==='userMessage').length,2);
  assert.deepEqual(prose(after),prose(before));
});

test('an unrelated new reply and a non-resize repeat both remain separate turns',()=>{
  for(const resize of [false,true]){
    const vt=createVtScreen({cols:90,rows:resize?40:23});
    const body=replayFrame('repeat');
    vt.write(body);
    if(resize)vt.resize(88,23);
    vt.write('\x1b[H\x1b[2J'+(resize?body.replace('SECTION_2','different'):body));
    const snap=extractCloudTranscript(vt);
    assert.equal(snap.items.filter(i=>i.type==='userMessage').length,2);
    if(resize)assert.match(prose(snap).join(' '),/different/);
  }
});

test('a clipped /help heading stays private across resize until its original row is rewritten', () => {
  const title='Antigravity CLI   general    commands    shortcuts   (←/→ or tab to cycle)';
  const row='─'.repeat(59);
  for(const width of [38,40,45,47,49,50,60,76]){
    const vt=createVtScreen({cols:110,rows:40});
    vt.write([user('keep'),'  previous',row,'>',row,title,'  Search:','  private title','',
      'Keyboard: ↑/↓ Navigate  ←/→ Switch View  esc Close','remote · Gemini Helium · medium'].join('\r\n'));
    for(const cols of [width,84,56]){
      vt.resize(cols,20);
      const snap=extractCloudTranscript(vt);
      assert.deepEqual(prose(snap),['previous'],'resize to '+cols);
      assert.equal(snap.livePicker,true);
    }
    vt.write('\x1b[6;1H\x1b[2K  Antigravity CLI general commands example');
    const rewritten=extractCloudTranscript(vt);
    assert.equal(rewritten.livePicker,false);
    assert.match(prose(rewritten).join(' '),/commands example/);
  }
});
