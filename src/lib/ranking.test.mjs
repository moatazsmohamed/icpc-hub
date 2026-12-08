import test from 'node:test';
import assert from 'node:assert/strict';
import {
  problemPoints,
  publicBoardRows,
  rankRows,
  profileSummary,
} from '../../server/src/lib/ranking.js';

/**
 * الترتيب العام — المقياس لازم يبقى مفهوم وثابت:
 *   نقاط المسائل المختلفة (مرة واحدة للمسألة)، والتعادل بعدد الصعب فالمتوسط
 *   فعدد المسائل، وبعدها الـ handle أبجديًا.
 */

const problems = [
  { id: 'p1', points: 100, difficulty: 'Easy' },
  { id: 'p2', points: 200, difficulty: 'Medium' },
  { id: 'p3', points: 400, difficulty: 'Hard' },
  { id: 'p4', points: 100, difficulty: 'Easy' },
];

const users = [
  { id: 'u1', handle: 'mona', name: 'منى' },
  { id: 'u2', handle: 'ali', name: 'علي' },
  { id: 'u3', handle: 'sara', name: 'سارة' },
];

test('نقاط المسألة من عمود points، ولو ناقص نرجع للصعوبة', () => {
  assert.equal(problemPoints({ points: 400 }), 400);
  assert.equal(problemPoints({ difficulty: 'Hard' }), 400);
  assert.equal(problemPoints({ difficulty: 'Easy' }), 100);
  assert.equal(problemPoints({}), 100);
});

test('المسألة بتتحسب مرة واحدة مهما اتسلمت كذا مرة', () => {
  const accepted = [
    { user_id: 'u1', problem_id: 'p3', verdict: 'accepted', judged_at: '2026-01-01T00:00:00Z' },
    { user_id: 'u1', problem_id: 'p3', verdict: 'accepted', judged_at: '2026-01-02T00:00:00Z' },
    { user_id: 'u1', problem_id: 'p1', verdict: 'accepted', judged_at: '2026-01-02T00:00:00Z' },
  ];
  const rows = publicBoardRows({ accepted, problems, users });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].solved, 2);
  assert.equal(rows[0].score, 500);
  assert.equal(rows[0].hard, 1);
  assert.equal(rows[0].easy, 1);
});

test('الترتيب بالنقاط، والتعادل بعدد المسائل الصعبة', () => {
  const accepted = [
    // منى: صعبة واحدة + سهلة = 500
    { user_id: 'u1', problem_id: 'p3', verdict: 'accepted', judged_at: '2026-01-01T00:00:00Z' },
    { user_id: 'u1', problem_id: 'p1', verdict: 'accepted', judged_at: '2026-01-01T00:00:00Z' },
    // علي: متوسطين + سهلة = 500 برضه، لكن مفيش صعبة
    { user_id: 'u2', problem_id: 'p2', verdict: 'accepted', judged_at: '2026-01-01T00:00:00Z' },
    { user_id: 'u2', problem_id: 'p4', verdict: 'accepted', judged_at: '2026-01-01T00:00:00Z' },
    { user_id: 'u2', problem_id: 'p1', verdict: 'accepted', judged_at: '2026-01-01T00:00:00Z' },
  ];
  const rows = publicBoardRows({ accepted, problems, users });
  assert.equal(rows[0].score, 500);
  assert.equal(rows[0].handle, 'mona');
  assert.equal(rows[1].handle, 'ali');
});

test('فترة الأسبوع بتحسب الحلول الجديدة بس', () => {
  const now = Date.parse('2026-02-10T00:00:00Z');
  const accepted = [
    { user_id: 'u1', problem_id: 'p1', verdict: 'accepted', judged_at: '2026-01-01T00:00:00Z' },
    { user_id: 'u1', problem_id: 'p2', verdict: 'accepted', judged_at: '2026-02-08T00:00:00Z' },
  ];
  const all = publicBoardRows({ accepted, problems, users, period: 'all', now });
  const week = publicBoardRows({ accepted, problems, users, period: 'week', now });
  assert.equal(all[0].solved, 2);
  assert.equal(week[0].solved, 1);
  assert.equal(week[0].score, 200);
});

test('مفيش صف لمستخدم من غير بروفايل عام', () => {
  const accepted = [{ user_id: 'ghost', problem_id: 'p1', verdict: 'accepted', judged_at: '2026-01-01T00:00:00Z' }];
  assert.equal(publicBoardRows({ accepted, problems, users }).length, 0);
});

test('التعادل التام بياخد نفس المركز واللي بعده بياخد مركزه الحقيقي', () => {
  const rows = [
    { user_id: 'a', score: 300, hard: 1, medium: 1, solved: 2 },
    { user_id: 'b', score: 300, hard: 1, medium: 1, solved: 2 },
    { user_id: 'c', score: 200, hard: 0, medium: 1, solved: 1 },
  ];
  const ranked = rankRows(rows);
  assert.deepEqual(ranked.map((r) => r.rank), [1, 1, 3]);
});

test('ملخص البروفايل بيجيب المركز والنقاط ومن غير أي بيانات خاصة', () => {
  const accepted = [
    { user_id: 'u1', problem_id: 'p2', verdict: 'accepted', judged_at: '2026-01-05T00:00:00Z' },
    { user_id: 'u2', problem_id: 'p3', verdict: 'accepted', judged_at: '2026-01-06T00:00:00Z' },
  ];
  const boardRows = publicBoardRows({ accepted, problems, users });
  const summary = profileSummary({
    user: { id: 'u1', handle: 'mona', name: 'منى', created_at: '2025-12-01T00:00:00Z', email: 'x@y.z' },
    boardRows,
    recent: [],
  });
  assert.equal(summary.rank, 2);
  assert.equal(summary.score, 200);
  assert.equal(summary.total_ranked, 2);
  assert.equal(summary.user.handle, 'mona');
  assert.equal('email' in summary.user, false);
});
