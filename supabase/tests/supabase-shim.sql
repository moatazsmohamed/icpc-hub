-- =============================================================================
-- supabase-shim.sql — للاختبار المحلي فقط (مش بيتطبق على Supabase الحقيقي)
--
-- Supabase بيوفّر: schema اسمه auth فيه جدول users ودالة auth.uid()،
-- والأدوار anon / authenticated / service_role.
-- الملف ده بيبني نفس الحاجات على أي Postgres عادي عشان نقدر نشغّل
-- الـ migrations واختبارات الـ RLS على اللابتوب أو في CI من غير مشروع Supabase.
-- =============================================================================

create extension if not exists pgcrypto;

create schema if not exists auth;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end
$$;

grant usage on schema auth to anon, authenticated, service_role;

create table if not exists auth.users (
  id                 uuid primary key default gen_random_uuid(),
  email              text unique,
  encrypted_password text,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at         timestamptz not null default now()
);

-- نسخة مبسّطة من auth.uid() الأصلية: بتقرأ الـ sub من claims الجلسة.
create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
  )::uuid;
$$;

grant execute on function auth.uid() to anon, authenticated, service_role;
