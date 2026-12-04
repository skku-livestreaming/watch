// Actual Apps Script routing/worker with a stalled sheet, dropped acknowledgements
// and overlapping workers. Database state rules are tested with real SQL separately.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const original=fs.readFileSync('tests/check_behavior.cjs','utf8');
const props=new Map([['DURABLE_RESPONSES','true'],['SUPABASE_URL','https://test.supabase.co'],
  ['SUPABASE_SERVICE_ROLE_KEY','server-test-key'],['SPREADSHEET_ID','test-sheet']]);
const sheets={},queue=[],acks=[],diagnostics=[];
let held=false,available=true,openCount=0,failSheet=false,failFlush=false,failAck=false,networkHook=null,nextId=1;
const ctx=vm.createContext({assert,console:{log:s=>diagnostics.push(JSON.parse(s))},
  ContentService:{MimeType:{JSON:'application/json'},createTextOutput:text=>({text,setMimeType(){return this;}})},
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>props.get(k),setProperty:(k,v)=>props.set(k,v)})},
  SpreadsheetApp:{openById:()=>{openCount++;if(failSheet)throw Error('sheet stalled');return{
    getSheetByName:n=>sheets[n],insertSheet:n=>(sheets[n]=vm.runInContext('new Sheet()',ctx))};},
    flush:()=>{if(failFlush){failFlush=false;throw Error('flush failed');}}},
  LockService:{getScriptLock:()=>({tryLock:()=>{if(!available||held)return false;held=true;return true;},releaseLock:()=>{held=false;}})},
  UrlFetchApp:{fetch:(url,opt)=>{
    assert(!held,'Network requests must never hold the shared sheet lock');
    const name=new URL(url).pathname.split('/').pop(),body=opt.payload?JSON.parse(opt.payload):{};
    let result;
    if(name==='record_survey_response'){
      const id=nextId++;const status=body.p_data.status||'consented';
      queue.push({id,pid:body.p_pid,kind:body.p_action||'save',payload:body.p_data,status,
        assignment:null,created_at:'2026-12-04T06:00:00Z',completed_at:status==='complete'?'2026-12-04T06:00:00Z':null});
      result={ok:true,event_id:id,status};
    }else if(name==='ack_survey_response_queue'){
      if(failAck){failAck=false;throw Error('ack lost');}
      acks.push(...body.p_ids);body.p_ids.forEach(id=>{const q=queue.find(r=>r.id===id);if(q)q.processed_at='done';});
      result={ok:true};
    }else if(name==='assign_condition'||name==='get_condition_assignment'){
      result={ok:true,found:true,assignment_id:'test-id',status:'assigned',cell:{id:'AI_100',code:'q7',group:'ai',cong:'all'}};
    }else if(name==='survey_response_queue')result=queue.filter(q=>!q.processed_at).slice(0,500).map(q=>structuredClone(q));
    else throw Error('Unexpected request '+name);
    if(networkHook){const fn=networkHook;networkHook=null;fn();}
    return{getResponseCode:()=>200,getContentText:()=>JSON.stringify(result)};
  }}
});
vm.runInContext(original.slice(original.indexOf('class Sheet'),original.indexOf('const sheets')),ctx);
for(const name of ['Code.gs','Behavior.gs','Queue.gs'])vm.runInContext(fs.readFileSync('survey/apps-script/'+name,'utf8'),ctx);
const run=code=>vm.runInContext(code,ctx);
const save=(pid,data)=>{ctx.req={pid,data};return run('save_(req)');};
available=false;failSheet=true;
assert.equal(save('P1',{status:'complete',answer:7}).status,'complete');
assert.equal(openCount,0,'A stuck sheet must never be opened by the durable public save path');
assert.equal(run("assign_({pid:'ASSIGN'})").found,true);
assert.equal(run("get_({pid:'ASSIGN'})").found,true);
assert.equal(openCount,0,'Assignment/reconnect APIs must also bypass sheets');
assert.equal(run('syncSurveyResponses().busy'),true);
assert.equal(acks.length,0);
available=true;failSheet=false;
assert.equal(run('syncSurveyResponses().processed'),3);
assert.equal(sheets.responses.data[1][sheets.responses.data[0].indexOf('answer')],7);
assert.equal(sheets.responses.data[1][sheets.responses.data[0].indexOf('completed_at')],'2026-12-04T06:00:00Z');
console.log('PASS: a held sheet lock/stalled service does not block saves, assignment or reconnect; export stays retryable');

for(let i=0;i<120;i++)save('COALESCE',{status:'returned',['answer_'+i]:i});
const writesBefore=sheets.responses.writes.length;
assert.equal(run('syncSurveyResponses().processed'),120);
assert(sheets.responses.writes.length-writesBefore<10,'Repeated page saves should coalesce into one participant row');
const row=()=>sheets.responses.data.find(r=>r[0]==='COALESCE');
assert.equal(row()[sheets.responses.data[0].indexOf('answer_119')],119);
save('COALESCE',{status:'complete',last_answer:'retained'});
failFlush=true;
assert.throws(()=>run('syncSurveyResponses()'),/flush failed/);
assert(queue.some(q=>!q.processed_at),'A failed flush cannot acknowledge database work');
assert.equal(run('syncSurveyResponses().processed'),1);
save('COALESCE',{status:'complete',retry_answer:'retained'});
failAck=true;
assert.throws(()=>run('syncSurveyResponses()'),/Supabase request failed/);
assert(queue.some(q=>!q.processed_at));
assert.equal(run('syncSurveyResponses().processed'),1);
assert.equal(row()[sheets.responses.data[0].indexOf('retry_answer')],'retained');
console.log('PASS: page saves coalesce, confirmed timestamps survive export, failed flush/ack safely replay');

save('OVERLAP',{status:'complete',answer:1});
networkHook=()=>assert.equal(run('syncSurveyResponses().processed'),1);
assert.equal(run('syncSurveyResponses().busy'),true,'An older fetched snapshot cannot overwrite a newer worker');
assert(!held);
save('__proto__',{status:'complete',answer:'safe'});
save('constructor',{status:'complete',answer:'safe'});
assert.equal(run('syncSurveyResponses().participants'),2);
assert(sheets.responses.data.some(r=>r[0]==='__proto__'));
assert(diagnostics.some(x=>x.event==='lock_busy'));
assert(!JSON.stringify(diagnostics).includes('last_answer'));
console.log('PASS: overlapping workers reject stale snapshots and diagnostics contain no participant answers');
