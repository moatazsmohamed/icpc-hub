-- =============================================================================
-- ICPC Hub — 0011_team_mode.sql
-- وضع الفريق: مسابقة داخلية بين أعضاء الفريق الواحد.
--
-- ليه مسابقة عادية + عمود team_id بدل جدول جديد؟
--   • التسليم والتصحيح والقفل قبل البداية كلهم مبنيين على contests/contest_problems
--     و submissions.contest_id. جدول جديد كان هيحتاج نسخة تانية من كل ده.
--   • الترتيب هنا مش ترتيب فرق: هو ترتيب *أعضاء* فريق واحد. ده بيتحسب في
--     السيرفر (lib/teamMode.js) من نفس التسليمات، فمفيش تعارض مع ترتيب
--     المسابقات العامة اللي بيجمّع بالأعضاء على مستوى الفريق.
--
-- القواعد اللي الجدول بيفرضها بنفسه:
--   • مسابقة فريق لازم تكون خاصة (is_public = false). لو حد نسي، الـ check
--     بيرفض الصف بدل ما مسابقة داخلية تظهر لكل المنصة.
--   • الحذف بيتسلسل: فريق اتحذف = مسابقاته راحت معاه.
-- =============================================================================

alter table public.contests
  add column team_id uuid references public.teams (id) on delete cascade;

comment on column public.contests.team_id is
  'مسابقة داخلية لفريق (وضع الفريق). null = مسابقة عادية. مسابقة الفريق خاصة دايمًا وبتتشال مع الفريق.';

alter table public.contests
  add constraint contests_team_contest_private
  check (team_id is null or is_public = false);

-- الاستعلام الأشهر: مسابقات الفريق مرتبة بالأحدث.
create index contests_team_idx
  on public.contests (team_id, start_time desc)
  where team_id is not null;

-- RLS زي ما هي: مسابقة الفريق is_public = false، فمحدش بيقراها من المتصفح
-- غير اللي أنشأها (المدرب) والأدمن. الأعضاء بيقروها من الـ API بمفتاح
-- السيرفر بعد فحص العضوية (routes/teamContests.js)، والمسائل نفسها بتفضل
-- مقفولة عليهم قبل البداية عن طريق contestSeal.
