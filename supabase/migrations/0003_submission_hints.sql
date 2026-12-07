-- =============================================================================
-- 0003_submission_hints.sql
-- ربط التلميحات بالتسليم: الطالب بيبعت أعلى تلميح وصله، والنقاط بتتحسب في
-- السيرفر من problem_hints.penalty_pct. العميل عمره ما بيبعت نقاط.
--
-- ليه عمود هنا مش جدول جديد؟ لأن السؤال اللي بيتسأل بعدين هو "التسليم ده كان
-- بعد كام تلميح؟" — سؤال على صف التسليم نفسه، وده بيخلي حساب النقاط والمراجعة
-- في مكان واحد.
-- =============================================================================

alter table public.submissions
  add column if not exists hint_level integer not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'submissions_hint_level_rng'
  ) then
    alter table public.submissions
      add constraint submissions_hint_level_rng check (hint_level between 0 and 5);
  end if;
end $$;

comment on column public.submissions.hint_level is
  'أعلى مستوى تلميح اتفتح قبل التسليم (0 = بدون). النقاط بتتحسب في السيرفر من problem_hints.penalty_pct.';
