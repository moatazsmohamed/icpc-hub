/**
 * «محاكاة التجربة الأخيرة»: اختيار ١٢ مسألة بتوزيع جولة ICPC، والتحليل بعدها.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  REHEARSAL,
  createPracticeSession,
  pickRehearsalProblems,
  practiceBreakdown,
  problemCode,
  scorePractice,
} from './practice.js';

function makeBank({ easy = 6, medium = 8, hard = 6, topicsPerLevel = 4 } = {}) {
  const topics = ['Math', 'DP', 'Graphs', 'Greedy', 'Strings'];
  const out = [];
  const push = (level, n) => {
    for (let i = 0; i < n; i += 1) {
      out.push({
        id: `${level}-${i}`,
        slug: `${level.toLowerCase()}-${i}`,
        title: `${level} ${i}`,
        difficulty: level,
        topic: topics[i % Math.max(1, Math.min(topicsPerLevel, topics.length))],
      });
    }
  };
  push('Easy', easy);
  push('Medium', medium);
  push('Hard', hard);
  return out;
}

test('التجربة الأخيرة: ١٢ مسألة بتوزيع ٣ سهل و٥ متوسط و٤ صعب', () => {
  const picked = pickRehearsalProblems(makeBank(), { seed: 11 });
  assert.equal(picked.length, REHEARSAL.count);
  const count = (level) => picked.filter((p) => p.difficulty === level).length;
  assert.equal(count('Easy'), REHEARSAL.spread.Easy);
  assert.equal(count('Medium'), REHEARSAL.spread.Medium);
  assert.equal(count('Hard'), REHEARSAL.spread.Hard);
});

test('الترتيب بيمشي من السهل للصعب والحروف A–L متسلسلة', () => {
  const picked = pickRehearsalProblems(makeBank(), { seed: 3 });
  assert.deepEqual(
    picked.map((p) => p.code),
    Array.from({ length: REHEARSAL.count }, (_, i) => problemCode(i)),
  );
  assert.equal(picked[picked.length - 1].code, 'L');
  const rank = { Easy: 0, Medium: 1, Hard: 2 };
  const ranks = picked.map((p) => rank[p.difficulty]);
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
});

test('نفس الـseed = نفس المسائل، وseed مختلف = جولة مختلفة', () => {
  const a = pickRehearsalProblems(makeBank(), { seed: 42 }).map((p) => p.slug);
  const b = pickRehearsalProblems(makeBank(), { seed: 42 }).map((p) => p.slug);
  const c = pickRehearsalProblems(makeBank(), { seed: 43 }).map((p) => p.slug);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
});

test('تنويع المواضيع: مفيش موضوع متكرر جوه نفس المستوى لو البنك يسمح', () => {
  const picked = pickRehearsalProblems(makeBank({ topicsPerLevel: 5 }), { seed: 5 });
  for (const level of ['Easy', 'Medium', 'Hard']) {
    const topics = picked.filter((p) => p.difficulty === level).map((p) => p.topic);
    assert.equal(new Set(topics).size, topics.length, `موضوع مكرر في مستوى ${level}`);
  }
});

test('لو مستوى ناقص في البنك، الجولة بتكمّل من الباقي', () => {
  const picked = pickRehearsalProblems(makeBank({ easy: 1, medium: 2, hard: 12 }), { seed: 9 });
  assert.equal(picked.length, REHEARSAL.count);
  assert.ok(picked.filter((p) => p.difficulty === 'Hard').length > REHEARSAL.spread.Hard);
  const keys = new Set(picked.map((p) => p.id));
  assert.equal(keys.size, picked.length, 'مسألة مكررة في الجولة');
});

test('بنك أصغر من ١٢ بيرجع كل اللي موجود من غير تكرار', () => {
  const picked = pickRehearsalProblems(makeBank({ easy: 1, medium: 2, hard: 3 }), { seed: 9 });
  assert.equal(picked.length, 6);
  assert.equal(new Set(picked.map((p) => p.id)).size, 6);
});

test('بنك فاضي بيرجع جولة فاضية من غير ما يرمي', () => {
  assert.deepEqual(pickRehearsalProblems([], { seed: 1 }), []);
  assert.deepEqual(pickRehearsalProblems(null, { seed: 1 }), []);
});

test('التحليل بعد الجولة بيحسب كل مستوى وكل موضوع واللي فاضل', () => {
  const problems = pickRehearsalProblems(makeBank(), { seed: 21 });
  const session = createPracticeSession({
    problems,
    durationMinutes: REHEARSAL.durationMinutes,
    now: Date.parse('2026-12-15T10:00:00Z'),
    mode: 'rehearsal',
  });
  assert.equal(session.mode, 'rehearsal');
  assert.equal(session.durationMinutes, 300);

  const first = session.problems[0];
  const second = session.problems[1];
  const submissions = [
    { problem_id: first.id, verdict: 'accepted', created_at: '2026-12-15T10:20:00Z' },
    { problem_id: second.id, verdict: 'wrong_answer', created_at: '2026-12-15T10:30:00Z' },
  ];
  const score = scorePractice({ session, submissions });
  assert.equal(score.solved, 1);

  const breakdown = practiceBreakdown(score.rows);
  const easy = breakdown.byDifficulty.find((item) => item.key === 'Easy');
  assert.equal(easy.total, REHEARSAL.spread.Easy);
  assert.equal(easy.solved, 1);
  assert.equal(breakdown.unsolved.length, REHEARSAL.count - 1);
  assert.equal(
    breakdown.byTopic.reduce((sum, item) => sum + item.total, 0),
    REHEARSAL.count,
  );
  assert.ok(score.rows.every((row) => typeof row.topic === 'string' && row.topic.length > 0));
});
