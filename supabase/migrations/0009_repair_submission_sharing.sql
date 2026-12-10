-- =============================================================================
-- 0009_repair_submission_sharing.sql — إصلاح: ميجريشن المشاركة (0007) لسه
-- متطبقش على داتابيز الإنتاج.
--
-- اللي حصل: كود 0007 اتنشر على الـ API (main) قبل ما الميجريشن يتطبق، والـ API
-- بقى بيقرأ `shared_with_team` في كل استعلام تسليم. النتيجة على الإنتاج:
-- GET /api/submissions/:id بيرجع 500 internal_error لكل تسليم (وكمان لكل id
-- مش موجود، لأن الفشل بيحصل في الـ select نفسه قبل أي فحص)، وصفحة المسألة
-- بتقول «حصل خطأ في السيرفر» رغم إن التسليم اتقبل 6/6.
--
-- الملف ده هو نفس جسم 0007 بالحرف، ومكتوب idempotent:
--   • add column if not exists  → مش هيكسر حاجة لو العمود موجود.
--   • create or replace function → بتستبدل النسخة القديمة من 0002.
--   • drop policy if exists + create policy → نفس الـ policy اللي في 0007.
-- يعني على داتابيز طبّقت 0007 خلاص، الملف ده no-op تمامًا.
--
-- الترتيب الصحيح للنشر (زي ما 0007 نفسه بيقول): الميجريشن الأول، بعدين أي
-- نشر للـ API. الكود دلوقتي فيه حزام أمان (schemaDrift) عشان الصفحة متقعش
-- لو حصل العكس تاني، بس ده مش بديل عن تطبيق الميجريشن.
-- =============================================================================

alter table public.submissions
  add column if not exists shared_with_team boolean not null default false;

alter table public.submissions
  add column if not exists shared_at timestamptz;

comment on column public.submissions.shared_with_team is
  'صاحب التسليم سمح لزمايله في الفريق يشوفوا الكود ويراجعوه. افتراضيًا false، والتغيير من الـ API بس (PATCH /api/submissions/:id/sharing).';

comment on column public.submissions.shared_at is
  'وقت ما صاحب التسليم فتح المشاركة. null = مقفول.';

-- -----------------------------------------------------------------------------
-- can_view_submission: بتزيد حالة "زميل في الفريق وصاحب التسليم سمح"
-- -----------------------------------------------------------------------------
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
      and (
        s.user_id = auth.uid()
        or public.coaches_user(s.user_id)
        or public.is_admin()
        or (s.shared_with_team and public.shares_team_with(s.user_id))
      )
  );
$$;

-- -----------------------------------------------------------------------------
-- can_review: المراجعة بقت محتاجة السماح كمان، مش العضوية في الفريق بس.
-- -----------------------------------------------------------------------------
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
    where s.id = p_submission
      and s.user_id <> auth.uid()
      and s.shared_with_team
      and public.shares_team_with(s.user_id)
  );
$$;

-- الدوال دي بتتنفذ بصلاحية المالك؛ الـ create or replace بيحافظ على الصلاحيات
-- اللي اتعملت في 0002، بس بنكررها صراحةً عشان ما تتوسعش بالغلط.
revoke all on function public.can_view_submission(uuid) from public;
revoke all on function public.can_review(uuid) from public;
grant execute on function public.can_view_submission(uuid) to authenticated;
grant execute on function public.can_review(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- RLS على submissions: القراءة المباشرة من العميل بتمشي على نفس القاعدة.
-- (مفيش policy كتابة — التسليم بيتكتب من السيرفر بمفتاح السيرفر، فمحدش يقدر
--  يفتح المشاركة بنفسه من المتصفح.)
-- -----------------------------------------------------------------------------
drop policy if exists submissions_select_own_or_coach on public.submissions;
create policy submissions_select_own_or_coach
  on public.submissions for select to authenticated
  using (
    user_id = auth.uid()
    or public.coaches_user(user_id)
    or public.is_admin()
    or (shared_with_team and public.shares_team_with(user_id))
  );
