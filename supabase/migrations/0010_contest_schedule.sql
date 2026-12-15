-- جدولة المسابقات: تتبّع الإشعارات + سجل محاولات الإرسال.
-- المسابقة بتفتح وتقفل بالوقت (start_time / end_time)؛ الأعمدة دي بتخلي
-- الـcron يعرف إن التذكير/النتيجة اتبعتوا مرة واحدة بس.

alter table public.contests
  add column if not exists reminder_sent_at timestamptz,
  add column if not exists result_sent_at   timestamptz;

create table if not exists public.contest_notifications (
  id          uuid primary key default gen_random_uuid(),
  contest_id  uuid not null references public.contests (id) on delete cascade,
  user_id     uuid references public.users (id) on delete set null,
  kind        text not null check (kind in ('reminder', 'result')),
  status      text not null default 'pending'
                check (status in ('pending', 'sent', 'dry_run', 'skipped', 'error')),
  recipient   text,
  error       text,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz
);

create index if not exists contest_notifications_contest_idx
  on public.contest_notifications (contest_id, kind, created_at desc);

alter table public.contest_notifications enable row level security;
-- مفيش أي policy عن قصد: الجدول بيتقرا ويتكتب بس بمفتاح service_role
-- من السيرفر، زي باقي الجداول الحساسة.
