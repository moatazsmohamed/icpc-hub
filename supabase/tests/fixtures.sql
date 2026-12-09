-- =============================================================================
-- fixtures.sql — بيانات اختبار الـ RLS (بتتطبق كـ superuser، فبتتخطى RLS)
-- =============================================================================

-- المستخدمين: البروفايل بيتعمل تلقائيًا بتريجر handle_new_user
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'admin@icpc.test',  '{"name":"أدمن المنصة","handle":"admin","role":"coach"}'),
  ('a0000000-0000-4000-8000-000000000002', 'coach1@icpc.test', '{"name":"د. هالة سمير","handle":"coach_hala","role":"coach","university":"عين شمس"}'),
  ('a0000000-0000-4000-8000-000000000003', 'coach2@icpc.test', '{"name":"د. سامي","handle":"coach_samy","role":"coach"}'),
  ('a0000000-0000-4000-8000-000000000011', 's1@icpc.test',     '{"name":"أحمد شريف","handle":"ahmed","role":"student"}'),
  ('a0000000-0000-4000-8000-000000000012', 's2@icpc.test',     '{"name":"مريم عادل","handle":"mariam","role":"student"}'),
  ('a0000000-0000-4000-8000-000000000013', 's3@icpc.test',     '{"name":"يوسف فتحي","handle":"youssef","role":"student"}'),
  ('a0000000-0000-4000-8000-000000000014', 's4@icpc.test',     '{"name":"عمر خالد","handle":"omar","role":"student"}');

-- الأدوار مش بتتحدد من الميتاداتا (ده مقصود): التريجر بيعمل كل حساب student،
-- والترقية بتحصل من الأدمن. هنا بنعملها بـ superuser زي ما الأدمن بيعملها:
update public.users set role = 'coach' where id in (
  'a0000000-0000-4000-8000-000000000002',
  'a0000000-0000-4000-8000-000000000003'
);
update public.users set role = 'admin' where id = 'a0000000-0000-4000-8000-000000000001';

insert into public.teams (id, name, university, coach_id, invite_code) values
  ('c0000000-0000-4000-8000-000000000001', 'Ain Shams Falcons', 'جامعة عين شمس',
   'a0000000-0000-4000-8000-000000000002', 'invite-team-a'),
  ('c0000000-0000-4000-8000-000000000002', 'Cairo Titans', 'جامعة القاهرة',
   'a0000000-0000-4000-8000-000000000003', 'invite-team-b');

insert into public.team_members (team_id, user_id, role) values
  ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000011', 'captain'),
  ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000012', 'member'),
  ('c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000013', 'member');

insert into public.problems
  (id, slug, code, title, topic, difficulty, statement_ar, input_format, output_format,
   constraints, points, source, is_published)
values
  ('b0000000-0000-4000-8000-000000000001', 'power-grid', 'A', 'أقصر مسار في شبكة الكهرباء',
   'Graphs', 'Medium',
   'شركة الكهرباء عندها N محطة موزعة على المدينة ومربوطة بكابلات بتكلفة صيانة، والمطلوب أقل تكلفة توصيل الكهرباء من المحطة 1 للمحطة N.',
   'السطر الأول N و M وبعدهم M سطور كل سطر u v w', 'سطر فيه أقل تكلفة أو -1',
   array['2 ≤ N ≤ 100000'], 300, 'ECPC 2024', true),
  ('b0000000-0000-4000-8000-000000000002', 'draft-problem', 'Z', 'مسألة مسودة',
   'DP', 'Hard', 'مسألة لسه مش منشورة، المفروض متظهرش لأي طالب مهما كان.',
   'مدخل', 'مخرج', array['N ≤ 10'], 600, 'تدريب داخلي', false);

insert into public.problem_tests (problem_id, ordinal, input, expected_output, is_sample) values
  ('b0000000-0000-4000-8000-000000000001', 1, '5 6
1 2 4
1 3 2
3 2 1
2 5 7
3 4 3
4 5 2', '9', true),
  ('b0000000-0000-4000-8000-000000000001', 2, '3 1
1 2 5', '-1', false),
  ('b0000000-0000-4000-8000-000000000001', 3, '2 1
1 2 1000000', '1000000', false),
  ('b0000000-0000-4000-8000-000000000002', 1, '1', '1', true);

insert into public.problem_hints (problem_id, level, title, text, penalty_pct) values
  ('b0000000-0000-4000-8000-000000000001', 1, 'فكّر في نوع المسألة',
   'أقصر مسار بأوزان موجبة: محتاج خوارزمية بتحافظ على أرخص مسافة معروفة لكل محطة.', 0),
  ('b0000000-0000-4000-8000-000000000001', 2, 'الخوارزمية', 'Dijkstra مع Priority Queue.', 10);

insert into public.problem_solutions (problem_id, language, code, is_published) values
  ('b0000000-0000-4000-8000-000000000001', 'cpp', 'int main(){return 0;}', false),
  ('b0000000-0000-4000-8000-000000000002', 'python', 'print(1)', true);

insert into public.contests (id, slug, name, start_time, end_time, is_public) values
  ('d0000000-0000-4000-8000-000000000001', 'cairo-practice-3', 'محاكاة جولة القاهرة #3',
   now() - interval '3 hours', now() - interval '1 hour', true),
  ('d0000000-0000-4000-8000-000000000002', 'private-mock', 'محاكاة خاصة',
   now() + interval '1 day', now() + interval '2 days', false);

insert into public.contest_problems (contest_id, problem_id, code, ordinal) values
  ('d0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'A', 1);

insert into public.submissions
  (id, user_id, problem_id, contest_id, language, code, verdict, runtime_ms, tests_total, tests_passed, points)
values
  ('e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000011',
   'b0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
   'cpp', '#include <bits/stdc++.h>
int main(){ /* حل أحمد */ return 0; }', 'accepted', 31, 3, 3, 300),
  ('e0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000012',
   'b0000000-0000-4000-8000-000000000001', null,
   'cpp', 'int main(){ /* حل مريم */ return 0; }', 'wrong_answer', 12, 3, 1, 0),
  ('e0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000013',
   'b0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
   'python', 'print(9)  # حل يوسف', 'accepted', 44, 3, 3, 300),
  ('e0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000014',
   'b0000000-0000-4000-8000-000000000001', null,
   'java', 'class Main { public static void main(String[] a){} }', 'accepted', 60, 3, 3, 300);

insert into public.reviews (id, submission_id, reviewer_id, comment, rating) values
  ('f0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000012', 'حل نظيف، بس ممكن تستخدم dist أقل.', 4);

-- المشاركة مع الزمايل: تسليم أحمد (e…001) مفتوح — عشان كده مريم قدرت تراجعه فوق.
-- تسليم مريم (e…002) مقفول (الافتراضي) — الاختبارات بتستخدمه لحالة "زميل بس مفيش سماح".
update public.submissions set shared_with_team = true, shared_at = now()
  where id = 'e0000000-0000-4000-8000-000000000001';

insert into public.submission_similarity
  (id, problem_id, contest_id, submission_a, submission_b, text_score, structure_score, combined_score)
values
  ('f0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001',
   'd0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001',
   'e0000000-0000-4000-8000-000000000003', 88.50, 91.00, 89.75);

insert into public.audit_log (user_id, action, target, meta) values
  ('a0000000-0000-4000-8000-000000000011', 'submission.created',
   'e0000000-0000-4000-8000-000000000001', '{"language":"cpp"}');
