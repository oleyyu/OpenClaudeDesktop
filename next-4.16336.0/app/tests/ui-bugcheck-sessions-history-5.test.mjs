// ui-bugcheck sessions-history-5: the Code Sessions page row (sessionPageRecord → generated Hf, which renders
// `e.title || "Untitled"` and searches `(e.title ?? "").toLowerCase().includes(q)`) must carry the name the sidebar
// shows (sidebar-model sessionName: name, else preview). An unnamed thread used to show "Untitled" and miss search.
import test from 'node:test';
import assert from 'node:assert/strict';
import {sessionPageRecords} from '../src/sessions-page-model.mjs';
import {sessionName} from '../src/sidebar-model.js';
import {sessionPageRows} from './fixtures/session-page-rows.mjs';

const unnamed={id:'t-unnamed',name:null,preview:'Deploy pipeline broken on staging',cwd:'/tmp/w',createdAt:1,updatedAt:2};
const named={id:'t-named',name:'Alpha build fix',preview:'first message',cwd:'/tmp/w',createdAt:1,updatedAt:3};

test('unnamed session row title is the preview the sidebar shows',()=>{
  const [row]=sessionPageRecords([unnamed],{engine:{engine:'codex'}});
  assert.equal(row.title,'Deploy pipeline broken on staging');
  assert.equal(row.title,sessionName(unnamed));
});
test('row titles match the sidebar name for named, blank-name and preview-less sessions',()=>{
  const blank={id:'b',name:'   ',preview:'  Trimmed preview  '},empty={id:'e',name:null,preview:'  '};
  const rows=sessionPageRecords([named,blank,empty]);
  assert.deepEqual(rows.map(r=>r.title),['Alpha build fix','Trimmed preview',null]);
  assert.equal(rows[0].title,sessionName(named));assert.equal(rows[1].title,sessionName(blank));
});
test('Code page search finds an unnamed session by the title shown, not by a hidden preview',()=>{
  assert.deepEqual(sessionPageRows([unnamed,named],{query:'deploy'}).map(r=>r.ref.id),['t-unnamed']);
  assert.deepEqual(sessionPageRows([unnamed,named],{query:'first message'}).map(r=>r.ref.id),[]);
});
