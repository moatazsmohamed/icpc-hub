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
-- الـ slug ثابت: إعادة تنفيذ الملف بتحدّث نافذة الوقت (start/end) على المسابقة
-- الموجودة بدل ما تعمل نسخة جديدة — ده اللي بيخلي المحاكاة ترجع «جارية الآن»
-- قبل أي ديمو من غير ما تمسح أي تسليمات.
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
on conflict (slug) do update set
  start_time = excluded.start_time,
  end_time = excluded.end_time,
  freeze_minutes = excluded.freeze_minutes,
  name = excluded.name,
  is_public = excluded.is_public;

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
