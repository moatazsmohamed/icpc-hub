-- Opt-in distributed judge queue. Existing submissions remain the durable jobs;
-- new private tables keep ownership and capacity out of student-readable rows.
-- This migration does not activate workers or change existing submission data.
create table public.judge_queue_control (
  singleton boolean primary key default true check (singleton),
  max_active integer not null default 6 check (max_active between 1 and 12)
);
insert into public.judge_queue_control (singleton, max_active) values (true, 6);

create table public.judge_leases (
  submission_id uuid primary key references public.submissions(id) on delete cascade,
  token uuid not null unique,
  expires_at timestamptz not null
);
create index judge_leases_expires_idx on public.judge_leases (expires_at);
create index submissions_pending_queue_idx on public.submissions (created_at, id) where verdict = 'pending';

alter table public.judge_queue_control enable row level security;
alter table public.judge_leases enable row level security;
revoke all on table public.judge_queue_control, public.judge_leases from public, anon, authenticated, service_role;

-- All claim/renew/finalize operations use the same transaction advisory lock.
-- Thus even if several processes see spare capacity, only one can reserve it.
-- The lock is held for the short DB transaction, never while judging code.
-- DB time and a UUID fence avoid client-clock races and stale writes.
create function public.claim_judge_job(p_submission_id uuid default null)
returns table(job_id uuid, token uuid, expires_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  v_now timestamptz;
  v_limit integer;
  v_active bigint;
  v_id uuid;
  v_token uuid;
  v_until timestamptz;
begin
  perform pg_catalog.pg_advisory_xact_lock(1734910030, 1);
  v_now := pg_catalog.clock_timestamp();
  select c.max_active into strict v_limit from public.judge_queue_control c where c.singleton;
  select count(*) into v_active
    from public.judge_leases l join public.submissions s on s.id = l.submission_id
    where s.verdict = 'pending' and l.expires_at > v_now;
  if v_active >= v_limit then return; end if;

  select s.id into v_id
    from public.submissions s
    left join public.judge_leases l on l.submission_id = s.id
    where s.verdict = 'pending'
      and (p_submission_id is null or s.id = p_submission_id)
      and (
        (l.submission_id is null and (s.judged_at is null or s.judged_at <= v_now - interval '120 seconds'))
        or l.expires_at <= v_now
      )
    order by s.created_at, s.id
    limit 1
    for update of s skip locked;
  if v_id is null then return; end if;

  v_token := pg_catalog.gen_random_uuid();
  v_until := v_now + interval '120 seconds';
  insert into public.judge_leases (submission_id, token, expires_at)
    values (v_id, v_token, v_until)
    on conflict (submission_id) do update
      set token = excluded.token, expires_at = excluded.expires_at;
  -- Preserve the existing pending-row timestamp contract for older readers.
  update public.submissions s set judged_at = v_now where s.id = v_id;
  return query select v_id, v_token, v_until;
end;
$$;

create function public.renew_judge_job(p_submission_id uuid, p_token uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_now timestamptz;
begin
  perform pg_catalog.pg_advisory_xact_lock(1734910030, 1);
  v_now := pg_catalog.clock_timestamp();
  update public.judge_leases l set expires_at = v_now + interval '120 seconds'
    where l.submission_id = p_submission_id and l.token = p_token and l.expires_at > v_now
      and exists (select 1 from public.submissions s where s.id = p_submission_id and s.verdict = 'pending');
  if not found then return false; end if;
  update public.submissions s set judged_at = v_now where s.id = p_submission_id and s.verdict = 'pending';
  return true;
end;
$$;

create function public.finish_judge_job(p_submission_id uuid, p_token uuid, p_result jsonb)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_now timestamptz;
  v_verdict public.submission_verdict;
begin
  if p_result is null or pg_catalog.jsonb_typeof(p_result) <> 'object'
     or p_result->>'verdict' is null then
    raise exception 'Terminal verdict required';
  end if;
  v_verdict := (p_result->>'verdict')::public.submission_verdict;
  if v_verdict = 'pending' then raise exception 'Terminal verdict required'; end if;

  perform pg_catalog.pg_advisory_xact_lock(1734910030, 1);
  v_now := pg_catalog.clock_timestamp();
  -- Deliberately whitelist result columns; neither user identity nor code nor
  -- order/contest access can be changed through this RPC.
  update public.submissions s set
    verdict = v_verdict,
    runtime_ms = case when p_result ? 'runtime_ms' then (p_result->>'runtime_ms')::integer else s.runtime_ms end,
    memory_kb = case when p_result ? 'memory_kb' then (p_result->>'memory_kb')::integer else s.memory_kb end,
    tests_passed = case when p_result ? 'tests_passed' then (p_result->>'tests_passed')::integer else s.tests_passed end,
    tests_total = case when p_result ? 'tests_total' then (p_result->>'tests_total')::integer else s.tests_total end,
    points = case when p_result ? 'points' then (p_result->>'points')::integer else s.points end,
    compile_output = case when p_result ? 'compile_output' then p_result->>'compile_output' else s.compile_output end,
    test_summary = case when p_result ? 'test_summary' then nullif(p_result->'test_summary', 'null'::jsonb) else s.test_summary end,
    judged_at = v_now
    where s.id = p_submission_id and s.verdict = 'pending'
      and exists (
        select 1 from public.judge_leases l
          where l.submission_id = s.id and l.token = p_token and l.expires_at > v_now
      );
  if not found then return false; end if;
  delete from public.judge_leases l where l.submission_id = p_submission_id and l.token = p_token;
  return true;
end;
$$;

-- Aggregate-only telemetry; the existing status endpoint requires its token.
create function public.judge_queue_stats()
returns jsonb
language sql security definer set search_path = ''
as $$
  with t as (select pg_catalog.clock_timestamp() as now_at),
  pending as (
    select s.created_at, s.judged_at, l.submission_id as leased_id, l.expires_at
    from public.submissions s left join public.judge_leases l on l.submission_id = s.id
    where s.verdict = 'pending'
  )
  select pg_catalog.jsonb_build_object(
    'pending', count(*),
    'active_leases', count(*) filter (where p.expires_at > t.now_at),
    'recoverable', count(*) filter (where
      (p.leased_id is null and (p.judged_at is null or p.judged_at <= t.now_at - interval '120 seconds'))
      or p.expires_at <= t.now_at
    ),
    'oldest_pending_age_s', coalesce(greatest(0, floor(extract(epoch from ((select now_at from t) - min(p.created_at)))))::bigint, 0),
    'global_limit', (select c.max_active from public.judge_queue_control c where c.singleton)
  )
  from pending p cross join t;
$$;

revoke all on function public.claim_judge_job(uuid), public.renew_judge_job(uuid, uuid),
  public.finish_judge_job(uuid, uuid, jsonb), public.judge_queue_stats() from public, anon, authenticated;
grant usage on schema public to service_role;
grant execute on function public.claim_judge_job(uuid), public.renew_judge_job(uuid, uuid),
  public.finish_judge_job(uuid, uuid, jsonb), public.judge_queue_stats() to service_role;
