// Execute the actual migration/functions in isolated PostgreSQL (PGlite).
// No live database, credentials, sheets or participant data are used.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {PGlite} = require(process.env.PGLITE_MODULE || path.resolve('.qa-tools/pg-rls/node_modules/@electric-sql/pglite'));
const study = 'livestream-ai-chat-2026';

(async()=>{
  const db = new PGlite();
  try {
    await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
    await db.exec(fs.readFileSync('supabase_assignment.sql','utf8'));
    await db.exec(fs.readFileSync('supabase_mobile_resume.sql','utf8'));
    const migration=fs.readFileSync('supabase_response_queue.sql','utf8');
    await db.exec(migration); await db.exec(migration);
    await db.exec("update public.study_assignment_settings set enrollment_open=true;");
    const record=async(pid,data={},action='save',s=study)=>(await db.query(
      'select public.record_survey_response($1,$2::jsonb,$3,$4) result',[pid,JSON.stringify(data),s,action])).rows[0].result;
    const assign=async pid=>(await db.query('select public.assign_condition($1) result',[pid])).rows[0].result;
    const state=async pid=>(await db.query('select * from public.survey_response_states where study_id=$1 and pid=$2',[study,pid])).rows[0];
    const events=async pid=>(await db.query('select * from public.survey_response_queue where study_id=$1 and pid=$2 order by id',[study,pid])).rows;
    await assign('P1');
    const first=await record('P1',{status:'consented',answer:'first'});
    assert.equal(first.status,'consented');
    assert.equal((await record('P1',{status:'consented',answer:'first'})).event_id,first.event_id);
    assert.equal((await events('P1')).length,1);
    assert.equal(new Date((await events('P1'))[0].payload.created_at).getTime(),
      new Date((await state('P1')).created_at).getTime());
    await record('P1',{status:'complete',completed_at:'1900-01-01',answer:'last'});
    const completed=(await state('P1')).completed_at;
    assert(completed && !String(completed).startsWith('1900'));
    assert.equal((await record('P1',{status:'assigned'})).status,'complete');
    assert.equal((await record('P1',{status:'attention_fail'})).status,'complete');
    assert.equal(String((await state('P1')).completed_at),String(completed));
    assert.equal((await db.query("select status from study_assignments where pid='P1'")).rows[0].status,'complete');
    assert.equal(new Date((await events('P1')).at(-1).payload.created_at).getTime(),
      new Date((await state('P1')).created_at).getTime());
    console.log('PASS: durable commits, retry deduplication, atomic assignment completion and stable server completion time');

    await record('P1',{status:'withdrawn',withdraw:'yes',answer:'must not persist'});
    await record('P1',{status:'complete',answer:'must not return'});
    assert.equal((await state('P1')).status,'withdrawn');
    const withdrawn=await events('P1');
    assert(withdrawn.every(r=>!JSON.stringify(r.payload).includes('first')&&!JSON.stringify(r.payload).includes('must not')));
    assert(withdrawn.filter(r=>r.processed_at===null).every(r=>r.payload.withdraw==='yes'));
    assert.equal((await db.query("select status from study_assignments where pid='P1'")).rows[0].status,'withdrawn');
    await record('PHONE',{status:'mobile'});
    assert.equal((await record('PHONE',{status:'complete',is_mobile:1})).status,'mobile');
    assert.equal((await record('PHONE',{status:'consented',is_mobile:0})).status,'consented');
    await record('SCREEN',{status:'screened'});
    assert.equal((await record('SCREEN',{status:'complete',answer:'must not persist'})).status,'screened');
    assert(!(await events('SCREEN')).some(r=>r.payload.answer));
    console.log('PASS: withdrawal redacts old/new payloads; terminal attempts and mobile desktop resume stay protected');

    await db.query('select bootstrap_survey_response_states($1::jsonb)',[JSON.stringify([
      {pid:'LEGACY',status:'complete',created_at:'2026-12-03T01:00:00Z',updated_at:'2026-12-03T02:00:00Z',completed_at:'2026-12-03T02:00:00Z'},
      {pid:'LEGACY_WITHDRAW',status:'withdrawn',created_at:'2026-12-03T01:00:00Z',updated_at:'2026-12-03T02:00:00Z'}
    ])]);
    assert.equal((await record('LEGACY',{status:'assigned'})).status,'complete');
    assert.equal(new Date((await state('LEGACY')).completed_at).toISOString(),'2026-12-03T02:00:00.000Z');
    assert.equal((await record('LEGACY_WITHDRAW',{answer:'must not return'})).status,'withdrawn');
    await db.query('select bootstrap_survey_response_states($1::jsonb)',[JSON.stringify([
      {pid:'LEGACY',status:'assigned',created_at:'2026-12-03T01:00:00Z',updated_at:'2099-01-01T00:00:00Z'}
    ])]);
    assert.equal((await state('LEGACY')).status,'complete','Bootstrap cannot overwrite accepted live saves');
    const mirror=await record('P1',{},'mirror');
    assert.equal((await events('P1')).at(-1).kind,'mirror');
    const ids=(await events('P1')).filter(r=>!r.processed_at).map(r=>Number(r.id));
    await db.query('select ack_survey_response_queue($1::bigint[])',[ids]);
    assert((await events('P1')).every(r=>r.processed_at));
    assert(mirror.event_id);
    console.log('PASS: legacy status bootstrap, mirror events and exact acknowledged IDs preserve unrelated pending work');

    for(const role of ['anon','authenticated']) {
      await db.exec('set role '+role);
      await assert.rejects(()=>db.query('select * from public.survey_response_queue'),{code:'42501'});
      await assert.rejects(()=>db.query('select * from public.survey_response_states'),{code:'42501'});
      await assert.rejects(()=>record('DENIED',{status:'complete'}),{code:'42501'});
      await assert.rejects(()=>db.query('select ack_survey_response_queue(array[1]::bigint[])'),{code:'42501'});
      await db.exec('reset role');
    }
    await db.exec('set role service_role');
    assert.equal((await record('SERVICE',{status:'consented'})).status,'consented');
    await db.exec('reset role');
    const before=(await events('SERVICE')).length;
    await assert.rejects(()=>record('SERVICE',{status:'not_a_status'}),{code:'22023'});
    assert.equal((await events('SERVICE')).length,before);
    await assert.rejects(()=>record('invalid@email',{}),{code:'22023'});
    const many=await Promise.all(Array.from({length:500},(_,i)=>record('LOAD_'+i,{status:'consented',answer:i})));
    assert.equal(new Set(many.map(r=>r.event_id)).size,500);
    assert.equal((await db.query("select count(*)::int n from survey_response_queue where pid like 'LOAD_%' and processed_at is null")).rows[0].n,500);
    console.log('PASS: private RLS/RPC permissions, invalid-request rollback and 500 retained requests (not a live concurrency benchmark)');
  } finally { await db.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
