-- =============================================================================
-- 0011_duels.sql — التحدي المباشر (Live Duel)
--
-- ميزة "التحدي المباشر": اتنين متسابقين على نفس المسألة في نفس الوقت، وأول
-- واحد يحل صح بيكسب.
--
-- ملاحظة مهمة: الملف ده **مش متطبق** على قاعدة الإنتاج. الـ API بيكتب ويقرا
-- من الجدول ده، ولو الجدول مش موجود بينزل تلقائيًا لتخزين في ذاكرة العملية
-- (مع تحذير في اللوج) عشان الموقع ما يكسرش. أول ما الملف ده يتطبق، التخزين
-- يبقى دائم ومشترك بين كل نسخ السيرفر — من غير أي تغيير في الكود.
--
-- الحسم مش مخزّن هنا: الفايز بيتحسب من جدول submissions (verdict = accepted)
-- جوه نافذة [started_at, ends_at]. الأعمدة result/winner_id/finished_reason
-- بتتكتب بس لما النتيجة تتثبت أو يكون فيه انسحاب (حالة مش بتظهر من التسليمات).
-- =============================================================================

begin;

create table if not exists public.duels (
  id              uuid primary key default gen_random_uuid(),
  problem_id      uuid not null references public.problems (id) on delete cascade,
  host_id         uuid not null references public.users (id) on delete cascade,
  guest_id        uuid references public.users (id) on delete set null,

  status          text not null default 'waiting',
  duration_seconds integer not null default 900,

  created_at      timestamptz not null default now(),
  started_at      timestamptz,
  ends_at         timestamptz,
  finished_at     timestamptz,

  winner_id       uuid references public.users (id) on delete set null,
  result          text,
  finished_reason text,

  constraint duels_status_chk check (status in ('waiting', 'active', 'finished', 'cancelled')),
  constraint duels_result_chk check (result is null or result in ('host', 'guest', 'draw')),
  constraint duels_reason_chk check (
    finished_reason is null or finished_reason in ('solved', 'timeout', 'forfeit', 'cancelled')
  ),
  -- نفس الحدود اللي في الفاليديشن على السيرفر: 3 دقايق لحد ساعة
  constraint duels_duration_chk check (duration_seconds between 180 and 3600),
  -- مفيش تحدي ضد النفس
  constraint duels_no_self_chk check (guest_id is null or guest_id <> host_id),
  -- التحدي الشغال لازم يكون له بداية ونهاية
  constraint duels_active_window_chk check (
    status <> 'active' or (started_at is not null and ends_at is not null and ends_at > started_at)
  )
);

comment on table public.duels is
  'التحدي المباشر: اتنين على نفس المسألة، وأول قبول بيكسب. الفايز بيتحسب من submissions مش من العميل.';

-- القايمة العامة بتقرا التحديات المستنية/الشغالة الأحدث، والتايمر بيلف على الشغالة.
create index if not exists duels_status_created_idx on public.duels (status, created_at desc);
create index if not exists duels_active_ends_idx on public.duels (ends_at) where status = 'active';
create index if not exists duels_host_idx on public.duels (host_id, created_at desc);
create index if not exists duels_guest_idx on public.duels (guest_id, created_at desc);

-- -----------------------------------------------------------------------------
-- RLS: مفيش سياسة لأي دور غير service_role.
--
-- كل قراءة وكتابة في الجدول ده بتمر من الـ API (اللي بيحسب الصلاحيات ويحسم
-- الفايز). لو حطينا سياسة "الكل يقرا" كان أي حد بالـ anon key يشوف صفوف
-- التحديات ويتلاعب فيها مباشرة من المتصفح. القفل الكامل أنضف.
-- -----------------------------------------------------------------------------
alter table public.duels enable row level security;
revoke all on public.duels from anon, authenticated;

commit;
