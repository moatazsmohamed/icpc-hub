-- =============================================================================
-- seed تجريبي للمحاكاة الحية (تطوير فقط — متشغّلوش على الإنتاج)
--
-- بيعمل مسابقة شغالة "دلوقتي": بدأت من ساعتين وهتقفل بعد 3 ساعات، وفيها 5
-- مسائل من بنك المسائل. الهدف إن التايمر والـ scoreboard في صفحة المحاكاة
-- يبقوا حقيقيين من أول تشغيل، من غير أي بيانات وهمية في الواجهة.
--
-- الترتيب: استورد بنك المسائل الأول، بعدين شغّل الملف ده:
--   cd server && npm run import:problems -- --file ../content/problems.json
--   psql "$DATABASE_URL" -f supabase/seed/0002_demo_contest.sql
--
-- الـ slug ثابت، فلو شغّلته تاني مش هيعمل نسخة جديدة.
-- =============================================================================

insert into public.contests (slug, name, start_time, end_time, freeze_minutes, is_public)
values (
  'demo-round-3',
  'محاكاة جولة القاهرة التجريبية #3',
  now() - interval '2 hours',
  now() + interval '3 hours',
  60,
  true
)
on conflict (slug) do nothing;

with c as (
  select id from public.contests where slug = 'demo-round-3'
),
p as (
  select id, slug from public.problems
  where slug in (
    'electricity-bill',
    'training-sessions',
    'study-plan',
    'attendance-record',
    'palindrome-permutation'
  )
)
insert into public.contest_problems (contest_id, problem_id, code, ordinal)
select c.id, p.id, v.code, v.ordinal
from c, p, (values
  ('electricity-bill', 'A', 1),
  ('training-sessions', 'B', 2),
  ('study-plan', 'C', 3),
  ('attendance-record', 'D', 4),
  ('palindrome-permutation', 'E', 5)
) as v(slug, code, ordinal)
where p.slug = v.slug
on conflict (contest_id, problem_id) do nothing;
