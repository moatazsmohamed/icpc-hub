-- حدود الاستخدام الدائمة (Rate limiting + login lockout) بدل الذاكرة.
--
-- ليه؟ على Vercel كل نسخة serverless عندها ذاكرة لوحدها، فمهاجم بيوزّع
-- طلباته على نسخ مختلفة بياخد حد جديد من كل نسخة. الجداول والدوال دي بتخلي
-- العدّاد واحد لكل النسخ. التطبيق بيقرأ RATE_LIMIT_STORE (db افتراضي).
--
-- كل الدوال SECURITY DEFINER ومحصورة في search_path = public، وبتتنفّذ من
-- السيرفر بمفتاح الخدمة بس (مش مكشوفة للواجهة).

create table if not exists public.rate_limit_hits (
  bucket text not null,
  key text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (bucket, key, window_start)
);
create index if not exists rate_limit_hits_window_idx on public.rate_limit_hits (window_start);

create or replace function public.rate_limit_hit(p_bucket text, p_key text, p_window_ms integer)
returns table (hits integer, reset_at timestamptz)
language plpgsql security definer set search_path = public
as $$
declare
  v_start timestamptz;
  v_hits integer;
begin
  v_start := to_timestamp(floor(extract(epoch from clock_timestamp()) * 1000 / p_window_ms) * p_window_ms / 1000.0);
  insert into public.rate_limit_hits (bucket, key, window_start, hits)
  values (p_bucket, p_key, v_start, 1)
  on conflict (bucket, key, window_start) do update set hits = public.rate_limit_hits.hits + 1
  returning public.rate_limit_hits.hits into v_hits;
  return query select v_hits, v_start + (p_window_ms || ' milliseconds')::interval;
end;
$$;

create or replace function public.rate_limit_peek(p_bucket text, p_key text, p_window_ms integer)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_start timestamptz;
  v_hits integer;
begin
  v_start := to_timestamp(floor(extract(epoch from clock_timestamp()) * 1000 / p_window_ms) * p_window_ms / 1000.0);
  select coalesce(hits, 0) into v_hits from public.rate_limit_hits
   where bucket = p_bucket and key = p_key and window_start = v_start;
  return coalesce(v_hits, 0);
end;
$$;

create or replace function public.rate_limit_clear(p_bucket text, p_key text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  delete from public.rate_limit_hits where bucket = p_bucket and key = p_key;
end;
$$;

create table if not exists public.login_attempts (
  id bigserial primary key,
  throttle_key text not null,
  created_at timestamptz not null default now()
);
create index if not exists login_attempts_key_time_idx on public.login_attempts (throttle_key, created_at);

create table if not exists public.login_lockouts (
  throttle_key text primary key,
  locked_until timestamptz not null
);

create or replace function public.login_attempt(p_key text, p_window_ms integer, p_max integer, p_lockout_ms integer)
returns table (locked boolean, retry_after_ms integer)
language plpgsql security definer set search_path = public
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_count integer;
  v_until timestamptz;
begin
  select locked_until into v_until from public.login_lockouts where throttle_key = p_key;
  if v_until is not null and v_until > v_now then
    return query select true, ceil(extract(epoch from (v_until - v_now)) * 1000)::integer;
    return;
  end if;

  delete from public.login_attempts
   where throttle_key = p_key and created_at < v_now - (p_window_ms || ' milliseconds')::interval;

  insert into public.login_attempts (throttle_key) values (p_key);
  select count(*) into v_count from public.login_attempts where throttle_key = p_key;

  if v_count >= p_max then
    insert into public.login_lockouts (throttle_key, locked_until)
    values (p_key, v_now + (p_lockout_ms || ' milliseconds')::interval)
    on conflict (throttle_key) do update set locked_until = excluded.locked_until;
    delete from public.login_attempts where throttle_key = p_key;
    return query select true, p_lockout_ms;
    return;
  end if;

  return query select false, 0;
end;
$$;

create or replace function public.login_check(p_key text)
returns table (locked boolean, retry_after_ms integer)
language plpgsql security definer set search_path = public
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_until timestamptz;
begin
  select locked_until into v_until from public.login_lockouts where throttle_key = p_key;
  if v_until is not null and v_until > v_now then
    return query select true, ceil(extract(epoch from (v_until - v_now)) * 1000)::integer;
    return;
  end if;
  return query select false, 0;
end;
$$;

create or replace function public.login_reset(p_key text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  delete from public.login_attempts where throttle_key = p_key;
  delete from public.login_lockouts where throttle_key = p_key;
end;
$$;

-- تنظيف دوري: صفوف النوافذ القديمة والقفلات اللي خلصت.
create or replace function public.rate_limit_sweep(p_older_than_ms integer default 86400000)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_deleted integer;
begin
  delete from public.rate_limit_hits where window_start < clock_timestamp() - (p_older_than_ms || ' milliseconds')::interval;
  get diagnostics v_deleted = row_count;
  delete from public.login_attempts where created_at < clock_timestamp() - (p_older_than_ms || ' milliseconds')::interval;
  delete from public.login_lockouts where locked_until < clock_timestamp();
  return v_deleted;
end;
$$;
