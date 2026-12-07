-- =============================================================================
-- ICPC Hub — 0002_rls.sql
-- الصلاحيات + Row Level Security على كل جدول بدون استثناء
--
-- فلسفة الملف:
--   1) الصلاحيات (GRANT) = أقل صلاحية ممكنة. العميل مالوش وصول لجدول إلا
--      بالأوامر اللي محتاجها فعلًا (مثلًا users: update على 5 أعمدة بس،
--      مش على role — عشان محدش يرقّي نفسه).
--   2) RLS = تصفية الصفوف. الجدول ممكن يكون مقروء للجميع في الـ GRANT
--      وبعدين RLS يخلي كل واحد يشوف صفوفه هو بس.
--   3) العمليات الحساسة (كتابة submissions، قراءة التستات المخفية) مش بتتم
--      من العميل أصلًا — بتتم بمفتاح service_role من السيرفر، والمفتاح ده
--      بيتخطى RLS بحكم إنه مالك الجداول. عشان كده مفيش policy كتابة
--      لـ submissions ولا لـ problem_tests المخفية.
--
-- كل الدوال اللي تحت security definer + search_path = '' :
--   security definer عشان تقرأ الجداول من غير ما تدخل في تكرار لا نهائي مع
--   الـ policies، و search_path = '' عشان محدش يقدر يزرع دالة بنفس الاسم في
--   schema تانية ويتنفذ مكانها (privilege escalation كلاسيكي في Postgres).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1) دوال مساعدة للفحص
-- -----------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.users u
    where u.id = auth.uid() and u.role = 'admin'
  );
$$;

create or replace function public.my_team_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select tm.team_id from public.team_members tm where tm.user_id = auth.uid();
$$;

-- هل أنا وده في نفس الفريق؟
create or replace function public.shares_team_with(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.team_members me
    join public.team_members other on other.team_id = me.team_id
    where me.user_id = auth.uid() and other.user_id = p_user
  );
$$;

-- هل أنا مدرب فريق بيلعب فيه الشخص ده؟
-- شرط الدور هنا مش زيادة: coaches_user هي اللي بتفتح قراءة تسليمات وبروفايل
-- وتقارير تشابه أي حد. قبل الإصلاح أي طالب كان يعمل فريق بنفسه coach_id
-- وتفضل الدالة ترجّع true، فيقرا كود كل المنافسين.
create or replace function public.coaches_user(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.teams t
    join public.team_members tm on tm.team_id = t.id
    where t.coach_id = auth.uid()
      and tm.user_id = p_user
      and exists (
        select 1 from public.users me
        where me.id = auth.uid() and me.role in ('coach', 'admin')
      )
  );
$$;

-- هل أنا مدرب أو أدمن؟ (مش أي حساب بيقدر يبقى coach_id لفريق)
create or replace function public.is_coach()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.users u
    where u.id = auth.uid() and u.role in ('coach', 'admin')
  );
$$;

-- هل الشخص ده مدرب فريقي؟ (عشان الطالب يشوف اسم مدربه في لوحة الفريق)
create or replace function public.is_my_coach(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.teams t
    join public.team_members tm on tm.team_id = t.id
    where tm.user_id = auth.uid() and t.coach_id = p_user
  );
$$;

create or replace function public.is_team_coach(p_team uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.teams t where t.id = p_team and t.coach_id = auth.uid()
  );
$$;

create or replace function public.can_view_contest(p_contest uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.contests c
    where c.id = p_contest
      and (c.is_public or c.created_by = auth.uid() or public.is_admin())
  );
$$;

-- تسليم أشوفه: بتاعي، أو بتاع حد بدرّبه، أو أنا أدمن
create or replace function public.can_view_submission(p_submission uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.submissions s
    where s.id = p_submission
      and (s.user_id = auth.uid() or public.coaches_user(s.user_id) or public.is_admin())
  );
$$;

create or replace function public.owns_submission(p_submission uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.submissions s
    where s.id = p_submission and s.user_id = auth.uid()
  );
$$;

-- مراجعة زميل: مسموحة على حل مش بتاعي وصاحبه في فريقي بس.
-- (لو حبينا نفتح مراجعة عامة بعد المسابقة، لازم الأول نفتح للطالب رؤية الحل
--  بشكل مجهول الهوية — غير كده المراجعة بتبقى على العميان.)
create or replace function public.can_review(p_submission uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.submissions s
    left join public.contests c on c.id = s.contest_id
    where s.id = p_submission
      and s.user_id <> auth.uid()
      and public.shares_team_with(s.user_id)
  );
$$;

-- الدوال دي بتنفّذ بصلاحية المالك، فمينفعش تبقى متاحة للعالم.
revoke all on function public.is_admin() from public;
revoke all on function public.is_coach() from public;
revoke all on function public.my_team_ids() from public;
revoke all on function public.shares_team_with(uuid) from public;
revoke all on function public.coaches_user(uuid) from public;
revoke all on function public.is_my_coach(uuid) from public;
revoke all on function public.is_team_coach(uuid) from public;
revoke all on function public.can_view_contest(uuid) from public;
revoke all on function public.can_view_submission(uuid) from public;
revoke all on function public.owns_submission(uuid) from public;
revoke all on function public.can_review(uuid) from public;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_coach() to authenticated;
grant execute on function public.my_team_ids() to authenticated;
grant execute on function public.shares_team_with(uuid) to authenticated;
grant execute on function public.coaches_user(uuid) to authenticated;
grant execute on function public.is_my_coach(uuid) to authenticated;
grant execute on function public.is_team_coach(uuid) to authenticated;
grant execute on function public.can_view_contest(uuid) to authenticated;
grant execute on function public.can_view_submission(uuid) to authenticated;
grant execute on function public.owns_submission(uuid) to authenticated;
grant execute on function public.can_review(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 2) تشغيل RLS على كل الجداول
-- -----------------------------------------------------------------------------
alter table public.users               enable row level security;
alter table public.problems            enable row level security;
alter table public.problem_tests       enable row level security;
alter table public.problem_hints       enable row level security;
alter table public.problem_solutions   enable row level security;
alter table public.teams               enable row level security;
alter table public.team_members        enable row level security;
alter table public.contests            enable row level security;
alter table public.contest_problems    enable row level security;
alter table public.submissions         enable row level security;
alter table public.reviews             enable row level security;
alter table public.submission_similarity enable row level security;
alter table public.audit_log           enable row level security;

-- -----------------------------------------------------------------------------
-- 3) الصلاحيات (GRANT) — أقل صلاحية ممكنة
--    Supabase بيدي authenticated كل الصلاحيات افتراضيًا على schema public،
--    فالسطرين اللي تحت بيلغوا ده كله وبنعيد المنح بالاسم. من غيرهم أي جدول
--    جديد هيتفتح للعميل تلقائيًا — وده أشهر سبب لتسريب بيانات في Supabase.
-- -----------------------------------------------------------------------------
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- أي جدول/دالة هتتعمل بعد كده بنفس الدور تبقى مقفولة افتراضيًا كمان
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from public;

grant usage on schema public to anon, authenticated;

-- users: قراءة + تعديل أعمدة البروفايل بس (role مش منهم)
grant select on public.users to authenticated;
grant insert (id, handle, name, university, faculty) on public.users to authenticated;
grant update (handle, name, university, faculty, avatar_url) on public.users to authenticated;

-- بنك المسائل: قراءة للجميع، والكتابة بتتحكم فيها RLS (أدمن بس)
grant select on public.problems          to authenticated;
grant select on public.problem_tests     to authenticated;
grant select on public.problem_hints     to authenticated;
grant select on public.problem_solutions to authenticated;
grant insert, update, delete on public.problems          to authenticated;
grant insert, update, delete on public.problem_tests     to authenticated;
grant insert, update, delete on public.problem_hints     to authenticated;
grant insert, update, delete on public.problem_solutions to authenticated;

-- الفرق
grant select on public.teams to authenticated;
grant insert, update, delete on public.teams to authenticated;
-- العضوية: قراءة بس. كل الكتابة من الـ API بمفتاح service_role
-- (/api/teams/join و /api/teams/leave). شوف بند 6 تحت.
grant select on public.team_members to authenticated;

-- المسابقات
grant select on public.contests         to authenticated;
grant select on public.contest_problems to authenticated;
grant insert, update, delete on public.contests         to authenticated;
grant insert, update, delete on public.contest_problems to authenticated;

-- التسليمات: قراءة بس. الكتابة للسيرفر (service_role) حصريًا.
grant select on public.submissions to authenticated;

-- المراجعات
grant select on public.reviews to authenticated;
grant insert, update, delete on public.reviews to authenticated;

-- كشف التشابه: قراءة بس
grant select on public.submission_similarity to authenticated;

-- audit_log: مفيش أي grant. لا قراءة ولا كتابة. بيتقرأ من لوحة Supabase أو السيرفر.

-- -----------------------------------------------------------------------------
-- 4) users
-- -----------------------------------------------------------------------------
create policy users_select_self_or_team
  on public.users for select to authenticated
  using (
    id = auth.uid()
    or public.shares_team_with(id)
    or public.coaches_user(id)
    or public.is_my_coach(id)
    or public.is_admin()
  );

-- المستخدم بيعمل صفّه بنفسه لو التريجر ما اشتغلش (مثلًا تسجيل من API خارجي)
create policy users_insert_self
  on public.users for insert to authenticated
  with check (id = auth.uid());

-- التعديل على صفّه هو بس. الأعمدة المسموح تعديلها محددة في GRANT فوق،
-- فحتى لو حاول يبعت role = 'admin' الـ Postgres بيرفض العملية نفسها.
create policy users_update_self
  on public.users for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- -----------------------------------------------------------------------------
-- 5) problems / problem_tests / problem_hints / problem_solutions
-- -----------------------------------------------------------------------------
create policy problems_select_published
  on public.problems for select to authenticated
  using (is_published or public.is_admin());

create policy problems_admin_write
  on public.problems for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- أهم policy في الملف: التستات المخفية مش بتخرج من السيرفر أبدًا.
create policy problem_tests_select_samples_only
  on public.problem_tests for select to authenticated
  using (
    public.is_admin()
    or (
      is_sample
      and exists (
        select 1 from public.problems p
        where p.id = problem_tests.problem_id and p.is_published
      )
    )
  );

create policy problem_tests_admin_write
  on public.problem_tests for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy problem_hints_select_published
  on public.problem_hints for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.problems p
      where p.id = problem_hints.problem_id and p.is_published
    )
  );

create policy problem_hints_admin_write
  on public.problem_hints for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- الحل المرجعي مايظهرش غير لما الطالب يحل المسألة بنفسه (أو أدمن).
-- قبل الإصلاح: أي طالب مسجّل كان يقرا الحل بـ REST مباشرة على Supabase
-- (?select=code from problem_solutions) من غير ما يحل حاجة، والـ API كان
-- بيمنع ده — يعني الحماية كانت في مكان واحد بس.
create policy problem_solutions_select_solved
  on public.problem_solutions for select to authenticated
  using (
    public.is_admin()
    or (
      is_published
      and exists (
        select 1 from public.submissions s
        where s.problem_id = problem_solutions.problem_id
          and s.user_id = auth.uid()
          and s.verdict = 'accepted'
      )
    )
  );

create policy problem_solutions_admin_write
  on public.problem_solutions for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- 6) teams / team_members
-- -----------------------------------------------------------------------------
create policy teams_select_mine
  on public.teams for select to authenticated
  using (
    coach_id = auth.uid()
    or id in (select public.my_team_ids())
    or public.is_admin()
  );

-- المدرب بيكوّن فريق باسمه. مينفعش يعمل فريق ويسجّل حد تاني مدرب عليه.
-- وشرط الدور: أي طالب كان بيعمل فريق بنفسه coach_id، وبعدها coaches_user
-- بتفتح له تسليمات وبروفايلات وتقارير تشابه أي حد يضيفه للفريق.
create policy teams_insert_own
  on public.teams for insert to authenticated
  with check (coach_id = auth.uid() and public.is_coach());

create policy teams_update_own
  on public.teams for update to authenticated
  using (coach_id = auth.uid())
  with check (coach_id = auth.uid());

create policy teams_delete_own
  on public.teams for delete to authenticated
  using (coach_id = auth.uid() or public.is_admin());

create policy team_members_select_my_team
  on public.team_members for select to authenticated
  using (
    user_id = auth.uid()
    or team_id in (select public.my_team_ids())
    or public.is_team_coach(team_id)
    or public.is_admin()
  );

-- مفيش أي policy كتابة على team_members للعميل، والصلاحية نفسها مسحوبة
-- (revoke insert/update/delete فوق). السبب: أي policy هنا لازم تسمح لـ
-- "مين" يضيف "مين"، وأي شرط على user_id اللي بيتضاف كان بيسمح للمدرب يضيف
-- أي حد من غير موافقته — وده اللي كان بيفتح قراءة تسليماته.
-- الانضمام والخروج من الـ API بمفتاح service_role:
--   POST /api/teams/join   (كود الدعوة)
--   POST /api/teams/leave  (المستخدم يشيل نفسه)

-- -----------------------------------------------------------------------------
-- 7) contests / contest_problems
-- -----------------------------------------------------------------------------
create policy contests_select_visible
  on public.contests for select to authenticated
  using (is_public or created_by = auth.uid() or public.is_admin());

create policy contests_admin_write
  on public.contests for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy contest_problems_select_visible
  on public.contest_problems for select to authenticated
  using (public.can_view_contest(contest_id));

create policy contest_problems_admin_write
  on public.contest_problems for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- 8) submissions — قراءة بس، ومفيش policy كتابة إطلاقًا
--    لو حاول حد يعمل INSERT من المتصفح بمفتاح anon، Postgres هيرفض:
--    "new row violates row-level security policy". verdict مش بيتكتب من
--    العميل في أي حالة.
-- -----------------------------------------------------------------------------
create policy submissions_select_own_or_coach
  on public.submissions for select to authenticated
  using (
    user_id = auth.uid()
    or public.coaches_user(user_id)
    or public.is_admin()
  );

-- -----------------------------------------------------------------------------
-- 9) reviews
-- -----------------------------------------------------------------------------
create policy reviews_select_visible
  on public.reviews for select to authenticated
  using (
    reviewer_id = auth.uid()
    or public.owns_submission(submission_id)
    or public.can_view_submission(submission_id)
    or public.is_admin()
  );

create policy reviews_insert_own
  on public.reviews for insert to authenticated
  with check (
    reviewer_id = auth.uid()
    and public.can_review(submission_id)
  );

create policy reviews_update_own
  on public.reviews for update to authenticated
  using (reviewer_id = auth.uid())
  with check (reviewer_id = auth.uid());

create policy reviews_delete_own
  on public.reviews for delete to authenticated
  using (reviewer_id = auth.uid() or public.is_admin());

-- -----------------------------------------------------------------------------
-- 10) submission_similarity — أدمن، أو مدرب أحد الطرفين
-- -----------------------------------------------------------------------------
create policy similarity_select_admin_or_coach
  on public.submission_similarity for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.submissions s
      where s.id in (submission_similarity.submission_a, submission_similarity.submission_b)
        and public.coaches_user(s.user_id)
    )
  );

-- -----------------------------------------------------------------------------
-- 11) audit_log — RLS مفعّل ومفيش أي policy = مفيش وصول للعميل
--     (ده مقصود: أي policy كانت هتفتح باب. القراءة للسيرفر بس.)
-- -----------------------------------------------------------------------------
