/* Durable participant saves: Postgres accepts requests; one background worker
 * projects them onto the existing sheets. The public API never waits for sheets.
 * Deploy all three .gs files together. Run enableDurableResponses after the SQL
 * migration and after old-version invocations have drained (at least 7 minutes).
 */

function responseStudy_() {
  return PropertiesService.getScriptProperties().getProperty('ASSIGNMENT_STUDY_ID') || 'livestream-ai-chat-2026';
}

function responseStatusSnapshot_() {
  const rows = sheet_(SH_RESP,['pid','created_at','updated_at','status']).getDataRange().getValues();
  const h = index_(rows[0]);
  return rows.slice(1).filter(r => PID_RE.test(String(r[h.pid])) && r[h.created_at] && r[h.updated_at])
    .map(r => ({pid:String(r[h.pid]),status:String(r[h.status] || ''),
      created_at:new Date(r[h.created_at]).toISOString(),updated_at:new Date(r[h.updated_at]).toISOString(),
      completed_at:r[h.completed_at] ? new Date(r[h.completed_at]).toISOString() : ''}));
}

function enableDurableResponses() {
  installResponseSync();
  if (durableResponsesEnabled_()) return {ok:true,already_enabled:true};
  const snapshot = withSheetLock_('queue_bootstrap_read',responseStatusSnapshot_);
  assignmentRpc_('bootstrap_survey_response_states',{p_rows:snapshot});
  const ready = withSheetLock_('queue_activate', () => {
    if (JSON.stringify(responseStatusSnapshot_()) !== JSON.stringify(snapshot)) return false;
    // Any v7 request already waiting on the sheet lock rechecks this flag after
    // acquiring it and redirects to the durable path instead of writing sheets.
    PropertiesService.getScriptProperties().setProperty('DURABLE_RESPONSES','true');
    return true;
  });
  if (!ready) throw new Error('Responses changed during bootstrap; run enableDurableResponses again.');
  console.log(JSON.stringify({component:'survey_backend',event:'durable_enabled',rows:snapshot.length}));
  return {ok:true,rows:snapshot.length};
}

function installResponseSync() {
  // Never delete an existing trigger or advance the export cursor during setup.
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction()==='syncSurveyResponses'))
    ScriptApp.newTrigger('syncSurveyResponses').timeBased().everyMinutes(1).create();
}

function syncSurveyResponses() {
  if (!durableResponsesEnabled_()) return {ok:true,disabled:true};
  const props = PropertiesService.getScriptProperties();
  const generationKey = 'SURVEY_EXPORT_GENERATION_' + responseStudy_();
  const generation = props.getProperty(generationKey) || '0';
  const started = Date.now();
  trace_('response_export','start',started);
  try {
    const batch = supabaseRead_('survey_response_queue?select=id,pid,kind,payload,assignment,status,completed_at,created_at' +
      '&study_id=eq.' + encodeURIComponent(responseStudy_()) + '&processed_at=is.null&order=id.asc&limit=500');
    if (!batch.length) return {ok:true,processed:0};
    // A participant's successive page saves need one sheet write, not one write
    // per question/page. Bound work to 50 participants and leave the rest pending.
    const grouped = Object.create(null), selected = [];
    batch.forEach(event => {
      if (!grouped[event.pid] && selected.length >= 50) return;
      if (!grouped[event.pid]) { grouped[event.pid]={ids:[],data:Object.create(null),save:null,assignment:null}; selected.push(event.pid); }
      const item = grouped[event.pid];
      item.ids.push(event.id);
      if (event.kind==='save') { Object.assign(item.data,event.payload); item.save=event; }
      if (event.assignment && event.assignment.found) item.assignment=event.assignment;
    });
    const ids = selected.flatMap(pid => grouped[pid].ids);
    const result = withSheetLock_('response_export_write', () => {
      if ((props.getProperty(generationKey)||'0') !== generation) return {ok:false,busy:true};
      selected.forEach(pid => {
        const item = grouped[pid];
        if (item.save) saveResponseLocked_({pid:pid,data:item.data},item.save);
        if (item.assignment) mirrorAssignmentLocked_(pid,item.assignment);
      });
      // Export checkpoint follows a confirmed flush. Ambiguous/failed writes
      // remain replayable; a slow worker can never hold up participant saves.
      SpreadsheetApp.flush();
      props.setProperty(generationKey,String(Number(generation)+1));
      return {ok:true,processed:ids.length,participants:selected.length};
    });
    if (result.ok) assignmentRpc_('ack_survey_response_queue',{p_ids:ids});
    return result;
  } catch (err) {
    trace_('response_export',err.code==='busy'?'busy':'error',started);
    if (err.code==='busy') return {ok:false,busy:true};
    throw err;
  } finally { trace_('response_export','end',started); }
}
