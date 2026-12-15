-- =============================================================================
-- ICPC Hub — 0013_editorials.sql
-- شروحات المسائل (editorials): الفكرة، الحل، التعقيد، والأخطاء الشائعة.
--
-- ليه جدول منفصل بدل أعمدة على problems؟
--   • نص الشرح أطول بكتير من باقي حقول المسألة، وبيتقرأ في صفحة المسألة بس.
--     جلبه مع كل صف في بنك المسائل (قائمة فيها 1000 مسألة) كان هيضخّم الرد.
--   • الشروحات بتتكتب دفعات في الريبو (tools/bank/editorials/*.json) وبتتزرع
--     هنا، فالفصل بيخلي الزرع idempotent: صف واحد لكل مسألة بمفتاح problem_id.
--
-- القواعد اللي الجدول بيفرضها بنفسه:
--   • صف واحد لكل مسألة (primary key على problem_id) — إعادة الزرع بتحدّث مش بتكرر.
--   • حذف المسألة بيشيل شرحها معاها (on delete cascade).
--   • pitfalls مصفوفة JSON دايمًا، عشان الواجهة تطمّن على شكلها من غير فحص.
--
-- RLS: مفيش سياسة قراءة للمتصفح. الشرح بيخرج من الـ API بمفتاح السيرفر بعد ما
-- يتأكد إن المسألة منشورة ومش مقفولة في مسابقة لسه مابدأتش (نفس منطق
-- problemSeal في routes/problems.js)، فالشرح مش هيسبق المسابقة.
-- =============================================================================

create table if not exists public.editorials (
  problem_id uuid primary key references public.problems (id) on delete cascade,
  idea text not null,
  solution text not null,
  time_complexity text,
  memory_complexity text,
  pitfalls jsonb not null default '[]'::jsonb,
  source_file text,
  updated_at timestamptz not null default now(),
  constraint editorials_idea_len check (char_length(idea) between 1 and 2000),
  constraint editorials_solution_len check (char_length(solution) between 1 and 6000),
  constraint editorials_pitfalls_array check (jsonb_typeof(pitfalls) = 'array')
);

comment on table public.editorials is
  'شروحات المسائل: صف واحد لكل مسألة، بيتزرع من tools/bank/editorials/*.json. القراءة من الـ API بالـservice role بس.';

comment on column public.editorials.idea is
  'الفكرة الأساسية في سطرين — ليه الحل ده هو الصح، من غير كود.';
comment on column public.editorials.solution is
  'خطوات الحل بالتفصيل، بالعربي، من غير كود كامل.';
comment on column public.editorials.pitfalls is
  'أخطاء شائعة بتوقّع الحل — مصفوفة نصوص.';

alter table public.editorials enable row level security;

-- الاستعلام الوحيد: شرح مسألة واحدة بالـproblem_id (المفتاح الأساسي بيغطيه).
