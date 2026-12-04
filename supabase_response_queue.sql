-- Additive migration. Existing assignments, settings, sessions and events are preserved.
-- Deploy Code.gs + Behavior.gs + Queue.gs before activating DURABLE_RESPONSES.
begin;

create table if not exists public.survey_response_states (
  study_id text not null references public.study_assignment_settings(study_id),
  pid text not null check (pid ~ '^[A-Za-z0-9_-]{1,64}$'),
  status text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  last_event_id bigint,
  last_hash text,
  primary key(study_id,pid)
);
create table if not exists public.survey_response_queue (
  id bigserial primary key,
  study_id text not null references public.study_assignment_settings(study_id),
  pid text not null,
  kind text not null check (kind in ('save','mirror')),
  payload jsonb not null,
  assignment jsonb,
  status text not null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
create index if not exists survey_response_pending_idx
  on public.survey_response_queue(study_id,id) where processed_at is null;
create index if not exists survey_response_participant_idx
  on public.survey_response_queue(study_id,pid);
alter table public.survey_response_states enable row level security;
alter table public.survey_response_queue enable row level security;
revoke all on public.survey_response_states,public.survey_response_queue from public,anon,authenticated;
grant select,insert,update on public.survey_response_states,public.survey_response_queue to service_role;
grant usage,select on sequence public.survey_response_queue_id_seq to service_role;

create or replace function public.record_survey_response(
  p_pid text, p_data jsonb default '{}'::jsonb,
  p_study text default 'livestream-ai-chat-2026', p_action text default 'save'
) returns jsonb language plpgsql volatile security invoker set search_path = '' as $$
declare
  prior public.survey_response_states%rowtype;
  assigned jsonb;
  old_status text;
  next_status text;
  wanted text;
  body jsonb;
  ts timestamptz;
  completed timestamptz;
  event_id bigint;
  fingerprint text;
  resumed boolean;
  ranks text[] := array['consented','assigned','stimulus','returned','complete'];
begin
  if p_pid is null or p_pid !~ '^[A-Za-z0-9_-]{1,64}$' or p_study is null or
     p_action is null or p_action not in ('save','mirror') or
     p_data is null or jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 200000 then
    raise exception 'Invalid response request' using errcode='22023';
  end if;
  -- Same lock/order as assign_condition and set_condition_status. No sheet lock.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_study,20261113));
  ts := clock_timestamp();
  assigned := public.get_condition_assignment(p_pid,p_study);
  if p_action = 'mirror' then
    if not coalesce((assigned->>'found')::boolean,false) then
      raise exception 'Unknown assignment' using errcode='22023';
    end if;
    insert into public.survey_response_queue(study_id,pid,kind,payload,assignment,status,created_at)
      values(p_study,p_pid,'mirror','{}'::jsonb,assigned,assigned->>'status',ts) returning id into event_id;
    return jsonb_build_object('ok',true,'event_id',event_id,'status',assigned->>'status');
  end if;

  insert into public.survey_response_states(study_id,pid) values(p_study,p_pid) on conflict do nothing;
  select * into prior from public.survey_response_states where study_id=p_study and pid=p_pid for update;
  old_status := prior.status;
  -- Preserve legacy terminal attempts even if an old web-app invocation finished
  -- after the status bootstrap. Ordinary assignment progress is a separate state.
  if assigned->>'status' in ('withdrawn','complete','screened','attention_fail','technical') and
     old_status <> 'withdrawn' then old_status := assigned->>'status'; end if;
  wanted := p_data->>'status';
  if wanted is not null and wanted not in
     ('consented','assigned','stimulus','returned','complete','withdrawn','screened','attention_fail','technical','full','mobile','declined') then
    raise exception 'Unknown response status' using errcode='22023';
  end if;
  if p_data->>'withdraw' = 'yes' then wanted := 'withdrawn'; end if;
  resumed := (old_status='full' or (old_status='mobile' and p_data->>'is_mobile'='0')) and wanted=any(ranks);
  next_status := coalesce(wanted,nullif(old_status,''),'');
  if old_status='withdrawn' or (wanted is distinct from 'withdrawn' and
       (old_status='complete' or
        (old_status in ('screened','attention_fail','technical','full','mobile','declined') and not resumed) or
        (array_position(ranks,old_status) is not null and array_position(ranks,wanted) is not null and
         array_position(ranks,old_status) > array_position(ranks,wanted)))) then
    next_status := old_status;
  end if;
  fingerprint := md5(p_data::text || ':' || next_status);
  if prior.last_event_id is not null and prior.last_hash = fingerprint then
    return jsonb_build_object('ok',true,'event_id',prior.last_event_id,'status',next_status,'duplicate',true);
  end if;
  completed := prior.completed_at;
  if next_status='complete' then completed := coalesce(completed,ts); end if;
  body := p_data - array['pid','created_at','updated_at','completed_at'];
  if resumed then body := body || jsonb_build_object('end_reason','','end_at',''); end if;
  if next_status='withdrawn' then
    -- Redact accepted-but-not-yet-exported answers immediately. Keep an audit
    -- identity/status only; the worker also purges legacy sheet/log/behavior rows.
    update public.survey_response_queue set payload='{}'::jsonb,processed_at=coalesce(processed_at,ts)
      where study_id=p_study and pid=p_pid;
    body := jsonb_build_object('withdraw','yes');
  elsif old_status in ('screened','attention_fail','technical','full','mobile','declined') and not resumed then
    body := '{}'::jsonb;
  end if;
  body := body || jsonb_build_object('pid',p_pid,'status',next_status,
    'created_at',prior.created_at,'updated_at',ts);
  if completed is not null and next_status='complete' then body := body || jsonb_build_object('completed_at',completed); end if;
  if (assigned->>'found')::boolean and next_status <> '' then
    assigned := public.set_condition_status(p_pid,case when next_status='declined' then 'withdrawn' else next_status end,p_study);
  end if;
  insert into public.survey_response_queue(study_id,pid,kind,payload,assignment,status,completed_at,created_at)
    values(p_study,p_pid,'save',body,assigned,next_status,completed,ts) returning id into event_id;
  update public.survey_response_states set status=next_status,updated_at=ts,completed_at=completed,
    last_event_id=event_id,last_hash=fingerprint where study_id=p_study and pid=p_pid;
  return jsonb_build_object('ok',true,'event_id',event_id,'status',next_status);
end;
$$;

create or replace function public.bootstrap_survey_response_states(
  p_rows jsonb, p_study text default 'livestream-ai-chat-2026'
) returns jsonb language plpgsql volatile security invoker set search_path = '' as $$
declare item jsonb;
begin
  if jsonb_typeof(p_rows)<>'array' then raise exception 'Invalid bootstrap'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_study,20261113));
  for item in select value from jsonb_array_elements(p_rows) loop
    insert into public.survey_response_states(study_id,pid,status,created_at,updated_at,completed_at)
    values(p_study,item->>'pid',coalesce(item->>'status',''),(item->>'created_at')::timestamptz,
      (item->>'updated_at')::timestamptz,nullif(item->>'completed_at','')::timestamptz)
    on conflict(study_id,pid) do update set status=excluded.status,updated_at=excluded.updated_at,
      completed_at=excluded.completed_at
      where survey_response_states.last_event_id is null and survey_response_states.updated_at<=excluded.updated_at;
  end loop;
  return jsonb_build_object('ok',true,'rows',jsonb_array_length(p_rows));
end;
$$;

create or replace function public.ack_survey_response_queue(
  p_ids bigint[], p_study text default 'livestream-ai-chat-2026'
) returns jsonb language sql volatile security invoker set search_path = '' as $$
  with done as (update public.survey_response_queue set processed_at=clock_timestamp()
    where study_id=p_study and id=any(p_ids) and processed_at is null returning id)
  select jsonb_build_object('ok',true,'processed',count(*)) from done;
$$;
revoke all on function public.record_survey_response(text,jsonb,text,text) from public,anon,authenticated;
revoke all on function public.bootstrap_survey_response_states(jsonb,text) from public,anon,authenticated;
revoke all on function public.ack_survey_response_queue(bigint[],text) from public,anon,authenticated;
grant execute on function public.record_survey_response(text,jsonb,text,text) to service_role;
grant execute on function public.bootstrap_survey_response_states(jsonb,text) to service_role;
grant execute on function public.ack_survey_response_queue(bigint[],text) to service_role;
commit;
