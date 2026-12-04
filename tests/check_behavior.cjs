// In-memory Apps Script contract tests. No credentials or network requests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

class Sheet {
  constructor() { this.data = []; this.cols = 26; this.rows = 4; this.writes = []; }
  getMaxColumns() { return this.cols; }
  getMaxRows() { return this.rows; }
  insertColumnsAfter(_, n) { this.cols += n; }
  insertRowsAfter(_, n) { this.rows += n; }
  getLastColumn() { return Math.max(1, ...this.data.map(r => r.length)); }
  getLastRow() {
    let n = this.data.length;
    while (n && !this.data[n-1].some(v => v !== '' && v != null)) n--;
    return n;
  }
  setFrozenRows() {}
  appendRow(row) {
    const n = this.getLastRow();
    this.rows = Math.max(this.rows,n+1); this.cols = Math.max(this.cols,row.length);
    this.data[n] = [...row];
  }
  deleteRow(n) { this.data.splice(n-1, 1); }
  getDataRange() { return this.getRange(1, 1, Math.max(1,this.getLastRow()), this.getLastColumn()); }
  getRange(r, c, nr=1, nc=1) {
    assert(r + nr - 1 <= this.rows && c + nc - 1 <= this.cols, 'Range exceeds grid');
    const sh = this;
    return {
      getValues() { return Array.from({length:nr}, (_,i) => Array.from({length:nc}, (_,j) => sh.data[r+i-1]?.[c+j-1] ?? '')); },
      setValue(value) { this.setValues([[value]]); },
      createTextFinder(value) {
        return {matchCase(){return this;},matchEntireCell(){return this;},findNext(){
          for(let i=0;i<nr;i++) if(String(sh.data[r+i-1]?.[c-1])===String(value)) return {getRow:()=>r+i};
          return null;
        }};
      },
      setValues(values) {
        sh.writes.push({r,c,nr,nc});
        if (sh.failColumn === c){ delete sh.failColumn; throw new Error('range write failed'); }
        assert.equal(values.length, nr);
        values.forEach((row,i) => {
          assert.equal(row.length, nc);
          sh.data[r+i-1] ||= [];
          row.forEach((v,j) => { sh.data[r+i-1][c+j-1] = v; });
        });
      },
      clearContent() { this.setValues(Array.from({length:nr}, () => Array(nc).fill(''))); }
    };
  }
}

const sheets = {};
const props = new Map([['SUPABASE_URL','https://example.supabase.co'], ['SUPABASE_SERVICE_ROLE_KEY','server-test-key'], ['SPREADSHEET_ID','test-sheet-id']]);
const rpcCalls=[], mockAssignments=new Map();
let failCursor = false, failNetwork = false, lockReleased = 0;
let lockHeld = false, lockAvailable = true, networkHook = null, failFlush = false;
let sessionReads = [], failSessionRead = 0;
const diagnostics = [];
const sessions = Array.from({length:500}, (_,i) => ({
  id:`00000000-0000-4000-8000-${String(i).padStart(12,'0')}`, pid:`P${i}`,
  condition:{code:'t8',cong:'half',label:'mixed',ratio:50,stimulus_version:'test'}, started_at:'2026-11-13'
}));
const events = sessions.map((s,i) => ({id:i+1,session_id:s.id,data:{
  via:'end_button',vote:'B',confidence:6,comments_typed:2,text_selections:3,
  subscribed:false,polls:[{submitted:true,shown_by_identity:{ai:{cong:5,incong:5},human:{cong:5,incong:5}}}]
}}));
const ctx = vm.createContext({
  console:{log:line=>diagnostics.push(JSON.parse(line))},
  ContentService:{MimeType:{JSON:'application/json'},createTextOutput:text=>({text,setMimeType(){return this;}})},
  SpreadsheetApp:{openById:id=>{
    assert.equal(id,'test-sheet-id');
    return {getSheetByName:n=>sheets[n],insertSheet:n=>(sheets[n]=new Sheet())};
  },flush:()=>{if(failFlush){failFlush=false;throw new Error('flush failed');}}},
  PropertiesService:{getScriptProperties:()=>({
    getProperty:k=>props.get(k), setProperty:(k,v)=>{
      if (failCursor) { failCursor=false; throw new Error('cursor failed'); }
      props.set(k,v);
    }
  })},
  LockService:{getScriptLock:()=>({tryLock:wait=>{
    assert(wait<=5000, 'Busy requests must return promptly');
    if(!lockAvailable || lockHeld) return false;
    lockHeld=true;return true;
  },releaseLock:()=>{assert(lockHeld);lockHeld=false;lockReleased++;}})},
  UrlFetchApp:{fetch:(url,options={})=>{
    assert(!lockHeld, 'Remote requests must never hold the shared sheet lock');
    assert(url.length<=2000, 'Reproduces the Apps Script URL length limit');
    assert.equal(options.timeoutSeconds,15);
    if (failNetwork) throw new Error('offline');
    const u = new URL(url);
    if(networkHook){const hook=networkHook;networkHook=null;hook(u);}
    if(u.pathname.includes('/rpc/')){
      const body=JSON.parse(options.payload);rpcCalls.push({name:u.pathname.split('/').pop(),body});
      let result=mockAssignments.get(body.p_pid) || {ok:true,found:false};
      if(u.pathname.endsWith('/assign_condition')){
        if(!result.found){
          result={ok:true,found:true,existing:false,assignment_id:'00000000-0000-4000-8000-000000000001',
            cell:{id:'MIXED_50',group:'mixed',cong:'half',code:'t8'},status:'assigned',is_test:body.p_pid.startsWith('TEST_'),
            assigned_at:'2026-11-13T00:00:00Z',updated_at:'2026-11-13T00:00:00Z'};
          mockAssignments.set(body.p_pid,result);
        }else result={...result,existing:true};
      }else if(u.pathname.endsWith('/set_condition_status') && result.found){
        const rank={consented:1,assigned:2,stimulus:3,returned:4,complete:5};
        const previous=result.status;
        const next=previous==='withdrawn' || (body.p_status!=='withdrawn' &&
          (['complete','screened','attention_fail','technical'].includes(previous) ||
           (rank[body.p_status]||99)<(rank[previous]||0))) ? previous : body.p_status;
        result={...result,status:next,updated_at:new Date(Date.UTC(2026,10,13,0,0,rpcCalls.length)).toISOString()};
        mockAssignments.set(body.p_pid,result);
      }
      return {getResponseCode:()=>200,getContentText:()=>JSON.stringify(result)};
    }
    if(u.pathname.endsWith('/sessions')){
      const ids=u.searchParams.get('id').slice(4,-1).split(',');
      assert(ids.length<=20);
      sessionReads.push(ids);
      if(failSessionRead && sessionReads.length===failSessionRead) throw new Error('session chunk failed');
    }
    const result = u.pathname.endsWith('/events')
      ? events.filter(e => e.id > Number(u.searchParams.get('id').slice(3))).slice(0,100)
      : sessions.filter(s=>u.searchParams.get('id').includes(s.id));
    return {getResponseCode:()=>200,getContentText:()=>JSON.stringify(result)};
  }}
});
for (const file of ['Code.gs','Behavior.gs'])
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../survey/apps-script',file),'utf8'),ctx);
const run = code => vm.runInContext(code,ctx);
failSessionRead=2;
assert.throws(()=>run('syncBehaviorMeasures()'),/Supabase request failed/);
assert.equal(props.get('BEHAVIOR_EVENT_CURSOR'),undefined);
assert.equal(sheets.behavior,undefined, 'Do not write incomplete session batches');
assert(!lockHeld);
failSessionRead=0;sessionReads=[];
for (let i=0;i<5;i++) assert.equal(run('syncBehaviorMeasures().processed'),100);
assert.equal(sessionReads.length,25);
assert.equal(new Set(sessionReads.flat()).size,500);
assert.equal(sheets.behavior.getLastRow(),501);
assert.equal(props.get('BEHAVIOR_EVENT_CURSOR'),'500');
const headers = sheets.behavior.data[0];
const field = (name,row=1) => sheets.behavior.data[row][headers.indexOf(name)];
assert.equal(field('ai_opinions'),10);
assert.equal(field('human_opinions'),10);
assert.equal(field('subscribed'),0);
assert.equal(field('confidence'),6);
assert.equal(run('syncBehaviorMeasures().processed'),0);
assert.equal(sheets.behavior.getLastRow(),501);

events.push({id:501,session_id:sessions[0].id,data:{via:'closed',text_selections:999}});
run('syncBehaviorMeasures()');
assert.equal(field('via'),'end_button');
assert.equal(field('text_selections'),3);
events.push({...events[0],id:502,data:{...events[0].data,text_selections:4}});
failCursor = true;
assert.throws(()=>run('syncBehaviorMeasures()'),/cursor failed/);
assert.equal(props.get('BEHAVIOR_EVENT_CURSOR'),'501');
run('syncBehaviorMeasures()');
assert.equal(props.get('BEHAVIOR_EVENT_CURSOR'),'502');
assert.equal(field('text_selections'),4);
assert.equal(sheets.behavior.getLastRow(),501);

run("purgeBehavior_('P0')");
assert.equal(sheets.behavior.getLastRow(),500);
const response = sheets.responses;
response.getRange(1,1,2,4).setValues([['pid','created_at','updated_at','status'],['P0','','','withdrawn']]);
events.push({...events[0],id:503});
run('syncBehaviorMeasures()');
assert(!sheets.behavior.data.some(r=>r[1]==='P0'));
failNetwork = true;
assert.throws(()=>run('syncBehaviorMeasures()'),/Supabase request failed/);
assert.equal(props.get('BEHAVIOR_EVENT_CURSOR'),'503');
assert(!lockHeld, 'Failures must not leak a sheet lock');
assert.equal(run("cell_('=SUM(A1:A2)')"),"'=SUM(A1:A2)");
props.set('SUPABASE_SERVICE_ROLE_KEY','sb_publishable_test');
assert.throws(()=>run("supabaseRead_('sessions?select=id')"),/server-side/);
props.set('SUPABASE_SERVICE_ROLE_KEY','server-test-key');failNetwork=false;
console.log('PASS: 500 mocked participants, grid expansion, paged sync, deduplication, completion precedence, retry after partial failure, withdrawal, formula escaping, server-key validation');
run("save_({pid:'P1',data:{status:'complete',answer:'retained',nickname:'ChatFan_42'}})");
run("save_({pid:'P1',data:{status:'assigned'}})");
const resultRow = () => sheets.responses.data.find(r=>r[0]==='P1');
const resultField = name => resultRow()[sheets.responses.data[0].indexOf(name)];
assert.equal(resultField('status'),'complete');
assert.equal(resultField('nickname'),'ChatFan_42');
assert.equal(resultField('pid'),'P1');
run("save_({pid:'P1',data:{status:'withdrawn',withdraw:'yes'}})");
assert.equal(resultField('answer'),'');
assert.equal(resultField('nickname'),'');
run("save_({pid:'P1',data:{status:'complete',answer:'must not return'}})");
assert.equal(resultField('status'),'withdrawn');
assert.equal(resultField('answer'),'');
assert(!sheets.behavior.data.some(r=>r[1]==='P1'));
console.log('PASS: late saves cannot roll back completion or resurrect withdrawn answers/behavior');
run("save_({pid:'TERMINAL_MOBILE',data:{status:'mobile'}})");
const terminalBefore = JSON.stringify(sheets.responses.data);
assert.equal(run("save_({pid:'TERMINAL_MOBILE',data:{status:'complete',answer:'must not mix attempts'}})").status,'mobile');
assert.equal(JSON.stringify(sheets.responses.data),terminalBefore);
assert.equal(run("save_({pid:'TERMINAL_MOBILE',data:{status:'consented',is_mobile:0}})").status,'consented');
assert.equal(run("save_({pid:'TERMINAL_MOBILE',data:{status:'complete',is_mobile:0}})").status,'complete');
run("save_({pid:'TERMINAL_SCREENED',data:{status:'screened'}})");
run("save_({pid:'REOPENED_FULL',data:{status:'full',end_reason:'full'}})");
assert.equal(run("save_({pid:'REOPENED_FULL',data:{status:'consented',is_mobile:0}})").status,'consented');
assert.equal(run("save_({pid:'TERMINAL_SCREENED',data:{status:'consented',is_mobile:0}})").status,'screened');
const completion = run("save_({pid:'FRESH_COMPLETE',data:{status:'complete',completed_at:'client supplied'}})");
assert.equal(completion.status,'complete');
const completeRow = sheets.responses.data.find(r=>r[0]==='FRESH_COMPLETE');
const completedIndex = sheets.responses.data[0].indexOf('completed_at');
assert(!Number.isNaN(Date.parse(completeRow[completedIndex])));
assert.notEqual(completeRow[completedIndex],'client supplied');
const completedAt = completeRow[completedIndex];
run("save_({pid:'FRESH_COMPLETE',data:{status:'complete'}})");
assert.equal(sheets.responses.data.find(r=>r[0]==='FRESH_COMPLETE')[completedIndex],completedAt);
console.log('PASS: terminal attempts reject new answers and completion returns authoritative status and stable server time');
const assigned=run("assign_({pid:'REAL_RPC',cells:[{id:'tampered',code:'bad'}],study:'tampered',forceCell:'AI_100'})");
assert.equal(assigned.cell.id,'MIXED_50');
const request=rpcCalls.find(r=>r.name==='assign_condition').body;
assert.equal(request.p_study,'livestream-ai-chat-2026');
assert.equal(request.p_force_cell,null);
assert(!('cells' in request));
const again=run("assign_({pid:'REAL_RPC'})");
assert(again.existing && again.assignment_id===assigned.assignment_id);
assert.equal(sheets.assignments.data.filter(r=>r[0]==='REAL_RPC').length,1);
assert.equal(run("get_({pid:'REAL_RPC'})").assignment_id,assigned.assignment_id);
run("setStatus_('REAL_RPC','returned')");
assert.equal(sheets.assignments.data.find(r=>r[0]==='REAL_RPC')[5],'returned');
console.log('PASS: Apps Script uses trusted database RPCs and mirrors condition/assignment ID without duplicate rows');

// Upgrade an existing 40-column export, including reordered columns and a
// researcher note. Untouched legacy rows must keep blank new measurements.
const previous = sheets.behavior;
const oldHeaders = [...previous.data[0]].slice(0,40);
const legacyHeaders = ['event_id','research_note', ...oldHeaders.reverse().filter(h=>h!=='event_id')];
const legacy = new Sheet(); legacy.cols = legacyHeaders.length;
const oldRecord = sid => {
  const row = previous.data.find(r=>r[previous.data[0].indexOf('session_id')]===sid);
  return Object.fromEntries(previous.data[0].map((h,i)=>[h,row[i]]));
};
const a = oldRecord(sessions[499].id), b = oldRecord(sessions[498].id);
legacy.data = [legacyHeaders,
  legacyHeaders.map(h=>h==='research_note'?'keep A':a[h]),
  legacyHeaders.map(h=>h==='research_note'?'keep B':b[h])];
sheets.behavior = legacy;
events.push({id:504,session_id:sessions[499].id,data:{via:'end_button',nickname:'StandaloneFan',
  behavior_version:'2026-11-14-v1',visible_watch_sec:0,hidden_playback_sec:3,
  visible_postpoll_sec:0,visible_after_end_sec:1.2,next_video_selected:true,
  first_next_video_index:0,first_next_video_latency_ms:3000,
  first_next_video_visible_latency_ms:1000,seen_supported:true,
  seen_by_identity:{ai:{congruent:1,incongruent:0,congruent_ms:1800,incongruent_ms:0},
    human:{congruent:0,incongruent:1,congruent_ms:0,incongruent_ms:1800}}}});
run('syncBehaviorMeasures()');
const upgraded = legacy.data[0];
const migratedRow = sid => legacy.data.find(r=>r[upgraded.indexOf('session_id')]===sid);
const upgradedField = (sid,name) => migratedRow(sid)[upgraded.indexOf(name)];
assert.equal(upgraded.length,60); // 59 exported columns + preserved researcher note.
assert.deepEqual(upgraded.slice(0,41),legacyHeaders.slice(0,41));
assert.equal(upgradedField(sessions[499].id,'research_note'),'keep A');
assert.equal(upgradedField(sessions[499].id,'visible_watch_sec'),0);
assert.equal(upgradedField(sessions[499].id,'first_next_video_index'),0);
assert.equal(upgradedField(sessions[499].id,'next_video_selected'),1);
assert.equal(upgradedField(sessions[499].id,'nickname'),'StandaloneFan');
assert.equal(upgradedField(sessions[499].id,'seen_ai_congruent'),1);
assert.equal(upgradedField(sessions[499].id,'seen_ai_incongruent'),0);
assert.equal(upgradedField(sessions[499].id,'visible_ms_human_incongruent'),1800);
assert.equal(upgradedField(sessions[498].id,'research_note'),'keep B');
assert.equal(upgradedField(sessions[498].id,'visible_watch_sec'),'');
assert.equal(upgradedField(sessions[498].id,'seen_supported'),'');
assert.equal(upgradedField(sessions[498].id,'nickname'),'');
assert(legacy.writes.every(w=>w.c>2 || w.c+w.nc<=2), 'Researcher column must never be rewritten, including formula cells');
events.push({...events[events.length-1],id:505,data:{...events[events.length-1].data,visible_watch_sec:12}});
legacy.failColumn=3;
assert.throws(()=>run('syncBehaviorMeasures()'),/range write failed/);
assert.equal(props.get('BEHAVIOR_EVENT_CURSOR'),'504');
assert.equal(upgradedField(sessions[499].id,'event_id'),505);
assert.equal(upgradedField(sessions[499].id,'visible_watch_sec'),0);
run('syncBehaviorMeasures()');
assert.equal(upgradedField(sessions[499].id,'visible_watch_sec'),12);
assert.equal(upgradedField(sessions[499].id,'research_note'),'keep A');
assert.equal(props.get('BEHAVIOR_EVENT_CURSOR'),'505');
run("purgeBehavior_('P499')");
assert(!legacy.data.some(r=>r[upgraded.indexOf('pid')]==='P499'));
assert.equal(upgradedField(sessions[498].id,'research_note'),'keep B');
console.log('PASS: legacy sheet upgrades by name to 59 exported columns, preserves custom columns, retains zero vs missing values, repairs partial column writes and purges the correct PID');

const nameField = (data,condition={}) => {
  ctx.nicknameEvent={data};ctx.nicknameSession={id:'nick-session',pid:'KEEP_PID',condition};
  return run('behaviorRow_(nicknameEvent,nicknameSession)[BEHAVIOR_HEADERS.indexOf("nickname")]');
};
assert.equal(nameField({nickname:'StandaloneFan'},{nickname:'You'}),'StandaloneFan');
assert.equal(nameField({},{nickname:'SessionFan'}),'SessionFan');
assert.equal(nameField({nickname:''}),'You');
assert.equal(nameField({nickname:{invalid:true}}),'You');
assert.equal(nameField({}),'');
assert.equal(nameField({nickname:'=SUM(A1:A2)'}),"'=SUM(A1:A2)");
console.log('PASS: nickname is saved separately from PID, event names override stale session names, legacy names stay blank, formulas are escaped and withdrawal clears names');

// An unrelated participant can save while another request is waiting on RPC.
networkHook=()=>{
  const reply=JSON.parse(run("doPost({postData:{contents:JSON.stringify({action:'save',pid:'DURING_RPC',data:{answer:'saved while remote request waits'}})}})").text);
  assert(reply.ok);
};
run("save_({pid:'REAL_RPC',data:{status:'complete'}})");
assert.equal(sheets.responses.data.find(r=>r[0]==='DURING_RPC')[sheets.responses.data[0].indexOf('answer')],
  'saved while remote request waits');

failNetwork=true;
const failedReply=JSON.parse(run("doPost({postData:{contents:JSON.stringify({action:'save',pid:'REAL_RPC',data:{status:'complete',answer:'retained after RPC failure'}})}})").text);
assert.equal(failedReply.ok,false, 'Do not acknowledge remote status failure as success');
assert(!lockHeld);
failNetwork=false;
const retryReply=JSON.parse(run("doPost({postData:{contents:JSON.stringify({action:'save',pid:'REAL_RPC',data:{status:'complete',answer:'retained after RPC failure'}})}})").text);
assert.equal(retryReply.status,'complete');
assert.equal(sheets.responses.data.filter(r=>r[0]==='REAL_RPC').length,1);

// A withdrawal arriving during behavior fetch must be seen at commit time.
events.push({...events[1],id:506});
networkHook=()=>run("save_({pid:'P2',data:{status:'withdrawn',withdraw:'yes'}})");
assert.equal(run('syncBehaviorMeasures().processed'),1);
assert(!sheets.behavior.data.some(r=>r[sheets.behavior.data[0].indexOf('pid')]==='P2'));

// Two overlapping fetches cannot advance an obsolete cursor snapshot.
events.push({...events[2],id:507});
networkHook=()=>assert.equal(run('syncBehaviorMeasures().processed'),1);
assert.equal(run('syncBehaviorMeasures().busy'),true);
assert.equal(props.get('BEHAVIOR_EVENT_CURSOR'),'507');

// Flush failures leave the cursor unchanged and a retry repairs the batch.
events.push({...events[2],id:508});
failFlush=true;
assert.throws(()=>run('syncBehaviorMeasures()'),/flush failed/);
assert.equal(props.get('BEHAVIOR_EVENT_CURSOR'),'507');
assert.equal(run('syncBehaviorMeasures().processed'),1);
assert.equal(props.get('BEHAVIOR_EVENT_CURSOR'),'508');

// Returning busy is retryable and never acknowledges an unsaved response.
lockAvailable=false;
const busyReply=JSON.parse(run("doPost({postData:{contents:JSON.stringify({action:'save',pid:'BUSY_SAVE',data:{status:'complete'}})}})").text);
assert.equal(busyReply.ok,false);
assert.equal(busyReply.error,'busy');
assert(!sheets.responses.data.some(r=>r[0]==='BUSY_SAVE'));
events.push({...events[3],id:509});
assert.equal(run('syncBehaviorMeasures().busy'),true);
assert.equal(props.get('BEHAVIOR_EVENT_CURSOR'),'508');
lockAvailable=true;
assert.equal(run('syncBehaviorMeasures().processed'),1);

// A late RPC response cannot overwrite a newer completion/withdrawal mirror.
const current=mockAssignments.get('REAL_RPC');
ctx.staleAssignment={...current,status:'assigned',updated_at:'2026-11-12T00:00:00Z'};
run("mirrorAssignment_('REAL_RPC',staleAssignment)");
assert.equal(sheets.assignments.data.find(r=>r[0]==='REAL_RPC')[5],'complete');
assert(!lockHeld);
assert(diagnostics.some(d=>d.event==='lock_busy'));
assert(diagnostics.some(d=>d.stage==='supabase:rpc/set_condition_status'));
assert(!JSON.stringify(diagnostics).includes('DURING_RPC'));
console.log('PASS: short bounded URL chunks, remote timeout, unlocked RPCs, concurrent withdrawal, overlapping sync snapshots, flush failure, retryable lock contention, stale mirror protection and safe execution diagnostics');

props.delete('SPREADSHEET_ID');
assert.throws(()=>run("sheet_('responses',['pid'])"),/Configure SPREADSHEET_ID/);
console.log('PASS: explicit spreadsheet ID works without an active spreadsheet and missing configuration fails clearly');
