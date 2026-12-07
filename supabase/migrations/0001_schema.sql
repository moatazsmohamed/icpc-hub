-- =============================================================================
-- ICPC Hub — 0001_schema.sql
-- المخطط الأساسي لقاعدة البيانات (Postgres / Supabase)
--
-- الجداول الثمانية اللي في خطة المشروع:
--   users, problems, submissions, teams, team_members, contests,
--   contest_problems, reviews
--
-- جداول ناقصة في الخطة الأصلية واتضافت هنا (شرحها في supabase/README.md):
--   problem_tests, problem_hints, problem_solutions   ← بنك المسائل محتاجها
--   submission_similarity, audit_log                  ← المرحلة 3 (كشف التشابه + اللوج)
--
-- القاعدة: كل جدول عليه RLS من أول يوم (شوف 0002_rls.sql). الجداول هنا مالهاش
-- أي صلاحية للعميل بشكل افتراضي — الصلاحيات بتتحدد في 0002 بالاسم.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0) الأنواع
-- -----------------------------------------------------------------------------

-- دور المستخدم: طالب / مدرب / أدمن. الأدمن مش بيتحدد من الميتاداتا أبدًا،
-- بيتحدد يدويًا من لوحة Supabase بس (شوف handle_new_user في آخر الملف).
create type public.user_role as enum ('student', 'coach', 'admin');

create type public.problem_difficulty as enum ('Easy', 'Medium', 'Hard');

-- النتائج اللي بيحددها محرك التصحيح. أي حاجة تانية خطأ في السيرفر مش في كود الطالب.
create type public.submission_verdict as enum (
  'pending',           -- اتسجلت ولسه في الطابور
  'accepted',          -- عدّت كل التستات
  'wrong_answer',      -- مخرجات غلط
  'time_limit',        -- تعدّت الوقت المسموح
  'memory_limit',      -- تعدّت الذاكرة المسموحة
  'runtime_error',     -- كراش أو خروج بكود خطأ
  'compilation_error', -- الكود نفسه مش بيتكومبايل
  'internal_error'     -- مشكلة في محرك التصحيح نفسه (مش ذنب الطالب)
);

-- -----------------------------------------------------------------------------
-- 1) users — المستخدم ودوره
--    الـ id مربوط بـ auth.users(id): Supabase Auth هو مصدر الهوية الوحيد،
--    وإحنا مش بنخزّن باسورد ولا توكن في الجدول ده.
-- -----------------------------------------------------------------------------
create table public.users (
  id          uuid primary key references auth.users (id) on delete cascade,
  handle      text not null,
  name        text not null,
  role        public.user_role not null default 'student',
  university  text,
  faculty     text,
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),

  constraint users_handle_format check (handle ~ '^[a-z0-9_]{3,32}$'),
  constraint users_name_len      check (char_length(name) between 1 and 80),
  constraint users_university_len check (university is null or char_length(university) <= 120),
  constraint users_avatar_is_https check (avatar_url is null or avatar_url ~ '^https://')
);

create unique index users_handle_key on public.users (handle);

comment on table public.users is
  'بروفايل المستخدم. الهوية من auth.users، والجدول ده بيخزّن الدور والجامعة والاسم المعروض بس.';

-- -----------------------------------------------------------------------------
-- 2) problems — بنك المسائل
--    الشكل متفق عليه مع كاتب بنك المسائل:
--    problems(id, slug, title, topic, difficulty, statement_ar, input_format,
--             output_format, constraints, points, source)
-- -----------------------------------------------------------------------------
create table public.problems (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null,
  code            text,
  title           text not null,
  title_en        text,
  topic           text not null,
  difficulty      public.problem_difficulty not null,
  statement_ar    text not null,
  input_format    text,
  output_format   text,
  constraints     text[] not null default '{}',
  points          integer not null default 100,
  source          text,
  tags            text[] not null default '{}',
  time_limit_ms   integer not null default 2000,
  memory_limit_mb integer not null default 256,
  is_published    boolean not null default false,
  created_by      uuid references public.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  constraint problems_slug_format check (slug ~ '^[a-z0-9-]{3,64}$'),
  constraint problems_code_format check (code is null or code ~ '^[A-Z]{1,3}$'),
  constraint problems_title_len   check (char_length(title) between 3 and 200),
  constraint problems_topic_len   check (char_length(topic) between 2 and 40),
  constraint problems_points_rng  check (points between 0 and 10000),
  constraint problems_time_rng    check (time_limit_ms between 100 and 15000),
  constraint problems_mem_rng     check (memory_limit_mb between 16 and 1024),
  constraint problems_statement_len check (char_length(statement_ar) between 10 and 20000)
);

create unique index problems_slug_key on public.problems (slug);
create index problems_topic_idx      on public.problems (topic) where is_published;
create index problems_difficulty_idx on public.problems (difficulty) where is_published;

comment on table public.problems is
  'بيان المسألة بس. التستات والحلول المرجعية في جداول منفصلة عشان الصلاحيات تتقسم: الطالب يشوف العينة، التستات المخفية للأدمن/السيرفر فقط.';

-- -----------------------------------------------------------------------------
-- 3) problem_tests — تستات التصحيح (عينة + مخفية)
--    ده الجدول اللي كان ناقص في الخطة. من غيره الـ judge مالوش حاجة يصحح عليها.
-- -----------------------------------------------------------------------------
create table public.problem_tests (
  id              uuid primary key default gen_random_uuid(),
  problem_id      uuid not null references public.problems (id) on delete cascade,
  ordinal         integer not null,
  input           text not null default '',
  expected_output text not null,
  is_sample       boolean not null default false,
  created_at      timestamptz not null default now(),

  constraint problem_tests_ordinal_rng check (ordinal between 1 and 500),
  constraint problem_tests_size check (
    octet_length(input) <= 262144 and octet_length(expected_output) <= 262144
  )
);

create unique index problem_tests_problem_ordinal_key on public.problem_tests (problem_id, ordinal);
create index problem_tests_samples_idx on public.problem_tests (problem_id) where is_sample;

comment on table public.problem_tests is
  'تستات التصحيح. is_sample = true يعني بتظهر للطالب في بيان المسألة، والباقي مخفي وبيتقرأ بس بمفتاح السيرفر (service_role).';

-- -----------------------------------------------------------------------------
-- 4) problem_hints — التلميحات المتدرجة (المرحلة 4)
-- -----------------------------------------------------------------------------
create table public.problem_hints (
  id           uuid primary key default gen_random_uuid(),
  problem_id   uuid not null references public.problems (id) on delete cascade,
  level        integer not null,
  title        text not null,
  text         text not null,
  penalty_pct  integer not null default 0,
  created_at   timestamptz not null default now(),

  constraint problem_hints_level_rng   check (level between 1 and 5),
  constraint problem_hints_penalty_rng check (penalty_pct between 0 and 100),
  constraint problem_hints_text_len    check (char_length(text) between 10 and 4000)
);

create unique index problem_hints_problem_level_key on public.problem_hints (problem_id, level);

-- -----------------------------------------------------------------------------
-- 5) problem_solutions — الحلول المرجعية (مش بتظهر إلا بعد النشر/الحل)
-- -----------------------------------------------------------------------------
create table public.problem_solutions (
  id           uuid primary key default gen_random_uuid(),
  problem_id   uuid not null references public.problems (id) on delete cascade,
  language     text not null,
  code         text not null,
  is_published boolean not null default false,
  created_at   timestamptz not null default now(),

  constraint problem_solutions_language check (language in ('cpp', 'python', 'java')),
  constraint problem_solutions_size     check (octet_length(code) between 1 and 65536)
);

create unique index problem_solutions_problem_language_key
  on public.problem_solutions (problem_id, language);

comment on table public.problem_solutions is
  'الحل المرجعي لكل لغة. is_published = false يعني مخفي — مينفعش يظهر قبل ما الطالب يحل، وإلا المسألة بتبقى بلا معنى.';

-- -----------------------------------------------------------------------------
-- 6) teams — الفرق
-- -----------------------------------------------------------------------------
create table public.teams (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  university  text,
  coach_id    uuid not null references public.users (id) on delete restrict,
  invite_code text not null default encode(gen_random_bytes(6), 'hex'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),

  constraint teams_name_len check (char_length(name) between 2 and 80)
);

create index teams_coach_idx on public.teams (coach_id);
create unique index teams_invite_code_key on public.teams (invite_code);

-- -----------------------------------------------------------------------------
-- 7) team_members — ربط الطلبة بفرقهم
-- -----------------------------------------------------------------------------
create table public.team_members (
  team_id   uuid not null references public.teams (id) on delete cascade,
  user_id   uuid not null references public.users (id) on delete cascade,
  role      text not null default 'member',
  joined_at timestamptz not null default now(),

  primary key (team_id, user_id),
  constraint team_members_role check (role in ('member', 'captain'))
);

create index team_members_user_idx on public.team_members (user_id);

comment on table public.team_members is
  'عضوية الفرق. كل الفحص في RLS بيدور حوالين الجدول ده: الفريق هو وحدة الخصوصية في المنصة.';

-- -----------------------------------------------------------------------------
-- 8) contests — مسابقات المحاكاة
-- -----------------------------------------------------------------------------
create table public.contests (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null,
  name           text not null,
  start_time     timestamptz not null,
  end_time       timestamptz not null,
  freeze_minutes integer not null default 60,
  is_public      boolean not null default false,
  created_by     uuid references public.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),

  constraint contests_slug_format check (slug ~ '^[a-z0-9-]{3,64}$'),
  constraint contests_window      check (end_time > start_time),
  constraint contests_freeze_rng  check (freeze_minutes between 0 and 1440)
);

create unique index contests_slug_key on public.contests (slug);

-- -----------------------------------------------------------------------------
-- 9) contest_problems — مسائل كل مسابقة (وترتيبها وحرفها)
-- -----------------------------------------------------------------------------
create table public.contest_problems (
  contest_id  uuid not null references public.contests (id) on delete cascade,
  problem_id  uuid not null references public.problems (id) on delete cascade,
  code        text not null,
  ordinal     integer not null default 1,
  created_at  timestamptz not null default now(),

  primary key (contest_id, problem_id),
  constraint contest_problems_code_format check (code ~ '^[A-Z]{1,3}$'),
  constraint contest_problems_ordinal_rng check (ordinal between 1 and 100)
);

create unique index contest_problems_code_key on public.contest_problems (contest_id, code);

-- -----------------------------------------------------------------------------
-- 10) submissions — كل محاولة حل
--     الجدول ده بيتكتب من السيرفر بس (مفتاح service_role).
--     العميل مالوش insert policy خالص — لأن verdict لازم يتحدد من الـ judge
--     مش من المتصفح. شوف 0002_rls.sql.
-- -----------------------------------------------------------------------------
create table public.submissions (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.users (id) on delete cascade,
  problem_id     uuid not null references public.problems (id) on delete cascade,
  contest_id     uuid references public.contests (id) on delete set null,
  language       text not null,
  code           text not null,
  verdict        public.submission_verdict not null default 'pending',
  runtime_ms     integer,
  memory_kb      integer,
  tests_passed   integer,
  tests_total    integer,
  points         integer not null default 0,
  compile_output text,
  -- ملخص نتائج التستات اللي بيتعرض للطالب: العينة بس بتفاصيلها،
  -- والمخفي بيبقى "نجح/فشل" من غير أي بيانات من التست نفسه.
  test_summary   jsonb,
  client_ip      inet,
  judged_at      timestamptz,
  created_at     timestamptz not null default now(),

  constraint submissions_language    check (language in ('cpp', 'python', 'java')),
  constraint submissions_code_size   check (octet_length(code) between 1 and 65536),
  constraint submissions_points_rng  check (points between 0 and 10000),
  constraint submissions_runtime_rng check (runtime_ms is null or runtime_ms between 0 and 120000),
  constraint submissions_memory_rng  check (memory_kb is null or memory_kb between 0 and 1048576),
  constraint submissions_tests_rng   check (
    (tests_passed is null and tests_total is null) or
    (tests_total between 1 and 500 and tests_passed between 0 and tests_total)
  )
);

create index submissions_user_idx    on public.submissions (user_id, created_at desc);
create index submissions_problem_idx on public.submissions (problem_id, created_at desc);
create index submissions_contest_idx on public.submissions (contest_id) where contest_id is not null;
create index submissions_accepted_idx on public.submissions (problem_id, user_id) where verdict = 'accepted';

comment on table public.submissions is
  'التسليمات. verdict و runtime_ms و points بيتكتبوا من السيرفر بس — مفيش insert/update policy للعميل عمدًا.';

-- -----------------------------------------------------------------------------
-- 11) reviews — مراجعات المجتمع للحلول
-- -----------------------------------------------------------------------------
create table public.reviews (
  id            uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id) on delete cascade,
  reviewer_id   uuid not null references public.users (id) on delete cascade,
  comment       text not null,
  rating        smallint not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  constraint reviews_rating_rng  check (rating between 1 and 5),
  constraint reviews_comment_len check (char_length(comment) between 1 and 2000)
);

create unique index reviews_one_per_reviewer on public.reviews (submission_id, reviewer_id);

comment on table public.reviews is
  'مراجعة زميل لحل زميل. منع مراجعة حل نفسك متطبّق في RLS (with check) وفي API كمان.';

-- -----------------------------------------------------------------------------
-- 12) submission_similarity — نتيجة كشف التشابه (المرحلة 3)
--     بيتكتب من السيرفر بس، وبيتقري للأدمن/المدرب المسؤول.
-- -----------------------------------------------------------------------------
create table public.submission_similarity (
  id              uuid primary key default gen_random_uuid(),
  problem_id      uuid not null references public.problems (id) on delete cascade,
  contest_id      uuid references public.contests (id) on delete set null,
  submission_a    uuid not null references public.submissions (id) on delete cascade,
  submission_b    uuid not null references public.submissions (id) on delete cascade,
  text_score      numeric(5, 2) not null,
  structure_score numeric(5, 2) not null,
  combined_score  numeric(5, 2) not null,
  method          text not null default 'winnowing+structure-v1',
  created_at      timestamptz not null default now(),

  constraint similarity_pair_order check (submission_a < submission_b),
  constraint similarity_scores_rng check (
    text_score between 0 and 100 and
    structure_score between 0 and 100 and
    combined_score between 0 and 100
  )
);

create unique index similarity_pair_key on public.submission_similarity (submission_a, submission_b);
create index similarity_problem_idx on public.submission_similarity (problem_id, combined_score desc);

-- -----------------------------------------------------------------------------
-- 13) audit_log — سجل أمني (المرحلة 3، بند 7 في دليل الأمان)
--     مفيش أي policy عليه: العميل مش بيشوفه ولا بيكتب فيه أبدًا.
-- -----------------------------------------------------------------------------
create table public.audit_log (
  id         bigserial primary key,
  user_id    uuid,
  action     text not null,
  target     text,
  client_ip  inet,
  meta       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),

  constraint audit_action_len check (char_length(action) between 3 and 64)
);

create index audit_log_created_idx on public.audit_log (created_at desc);
create index audit_log_user_idx    on public.audit_log (user_id, created_at desc);
create index audit_log_action_idx  on public.audit_log (action, created_at desc);

comment on table public.audit_log is
  'سجل محاولات التسليم والدخول والأحداث الأمنية. للقراءة التحقيقية بس — مفيش وصول للعميل.';

-- -----------------------------------------------------------------------------
-- 14) updated_at تلقائي
-- -----------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger users_touch    before update on public.users    for each row execute function public.touch_updated_at();
create trigger teams_touch    before update on public.teams    for each row execute function public.touch_updated_at();
create trigger problems_touch before update on public.problems for each row execute function public.touch_updated_at();
create trigger contests_touch before update on public.contests for each row execute function public.touch_updated_at();
create trigger reviews_touch  before update on public.reviews  for each row execute function public.touch_updated_at();

-- -----------------------------------------------------------------------------
-- 15) إنشاء بروفايل تلقائي مع كل مستخدم جديد في Supabase Auth
--     ملاحظة أمنية: الدور بيتقرأ من الميتاداتا كـ student أو coach بس.
--     'admin' مستحيل يتحدد من هنا — لو حد عدّل الميتاداتا بنفسه، أسوأ حاجة
--     يعملها إنه يبقى coach، ومش بياخد أي صلاحية إدارية.
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_handle text;
  v_name   text;
  v_role   public.user_role;
begin
  v_name := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'name', '')), '');
  if v_name is null then
    v_name := coalesce(split_part(new.email, '@', 1), 'مستخدم');
  end if;
  v_name := left(v_name, 80);

  -- الدور من الميتاداتا كان بيسمح لأي حد عنده الـ anon key (وهو في الفرونت
  -- إند) يعمل حساب "مدرب" بنداء signUp مباشر على Supabase. المدرب بقى
  -- ترقية من الأدمن في الداتابيز بس.
  v_role := 'student'::public.user_role;

  v_handle := lower(coalesce(new.raw_user_meta_data ->> 'handle', ''));
  if v_handle !~ '^[a-z0-9_]{3,32}$' then
    v_handle := 'u' || substr(replace(new.id::text, '-', ''), 1, 12);
  end if;

  begin
    insert into public.users (id, handle, name, role, university, faculty)
    values (
      new.id,
      v_handle,
      v_name,
      v_role,
      nullif(btrim(coalesce(new.raw_user_meta_data ->> 'university', '')), ''),
      nullif(btrim(coalesce(new.raw_user_meta_data ->> 'faculty', '')), '')
    );
  exception when unique_violation then
    -- الـ handle محجوز: نرجع لمعرّف فريد مبني على الـ id بدل ما التسجيل يفشل.
    insert into public.users (id, handle, name, role, university, faculty)
    values (
      new.id,
      'u' || substr(replace(new.id::text, '-', ''), 1, 12),
      v_name,
      v_role,
      nullif(btrim(coalesce(new.raw_user_meta_data ->> 'university', '')), ''),
      nullif(btrim(coalesce(new.raw_user_meta_data ->> 'faculty', '')), '')
    );
  end;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
