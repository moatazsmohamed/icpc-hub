-- =============================================================================
-- seed تجريبي للتطوير فقط — مسألة واحدة بسيطة عشان تقدر تجرب الـ API من أول يوم.
-- متشغّلوش على قاعدة الإنتاج. بنك المسائل الحقيقي بيتستورد بـ:
--   cd server && npm run import:problems -- --file <path.json>
-- =============================================================================

insert into public.problems
  (slug, code, title, title_en, topic, difficulty, statement_ar,
   input_format, output_format, constraints, points, source, tags, is_published)
values
  ('demo-a-plus-b', 'A', 'مجموع عددين', 'A + B', 'Math', 'Easy',
   'اكتب برنامج بيقرا عددين صحيحين من المدخلات ويطبع مجموعهم. المسألة دي موجودة عشان تقدر تجرب التسليم والتصحيح من أول تشغيل.',
   'سطر واحد فيه عددين a و b مفصولين بمسافة.',
   'سطر واحد فيه a + b.',
   array['1 ≤ a, b ≤ 10^9'], 100, 'تدريب داخلي', array['Math'], true)
on conflict (slug) do nothing;

with p as (select id from public.problems where slug = 'demo-a-plus-b')
insert into public.problem_tests (problem_id, ordinal, input, expected_output, is_sample)
select p.id, v.ordinal, v.input, v.expected_output, v.is_sample
from p, (values
  (1, '2 3', '5', true),
  (2, '1000000000 1000000000', '2000000000', false),
  (3, '0 0', '0', false)
) as v(ordinal, input, expected_output, is_sample)
on conflict (problem_id, ordinal) do nothing;

with p as (select id from public.problems where slug = 'demo-a-plus-b')
insert into public.problem_hints (problem_id, level, title, text, penalty_pct)
select p.id, v.level, v.title, v.text, v.penalty_pct
from p, (values
  (1, 'اقرا المدخلات الأول', 'المدخلات سطر واحد فيه عددين. اقراهم كـ long long عشان المجموع ممكن يعدي حدود int.', 0),
  (2, 'اطبع المجموع', 'بعد ما تقرا العددين، اطبع مجموعهم في سطر واحد وبس.', 10)
) as v(level, title, text, penalty_pct)
on conflict (problem_id, level) do nothing;

with p as (select id from public.problems where slug = 'demo-a-plus-b')
insert into public.problem_solutions (problem_id, language, code, is_published)
select p.id, 'cpp',
'#include <bits/stdc++.h>
int main(){ long long a,b; std::cin>>a>>b; std::cout<<a+b<<std::endl; }',
false
from p
on conflict (problem_id, language) do nothing;
