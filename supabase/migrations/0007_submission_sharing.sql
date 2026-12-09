-- =============================================================================
-- 0007_submission_sharing.sql — مشاركة التسليم مع الزمايل: بإذن صاحبه بس.
--
-- قبل كده: أي زميل في نفس الفريق كان يقدر يفتح أي تسليم ويبعت مراجعة عليه
-- تلقائيًا (can_review كانت بتسأل "بتشاركوه فريق؟" بس). يعني الكود بتاع
-- الطالب كان مفتوح لكل أعضاء فريقه من غير ما حد يسأله.
--
-- القاعدة الجديدة (قرار معتز):
--   • صاحب التسليم هو اللي يسمح — إعداد بيتخزن مع التسليم نفسه في
--     `shared_with_team`، وافتراضيًا مقفول.
--   • من غير إذنه: الزميل مايشوفش الكود ولا يقدر يراجع.
--   • صاحب التسليم والأدمن والمدرب بتاعه: زي ما هما، من غير شرط السماح.
--
-- الترتيب مهم عند النشر: الميجريشن ده لازم يتطبق قبل نشر الـ API الجديد،
-- لأن الكود الجديد بيقرأ `shared_with_team` في كل استعلام تسليم.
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
