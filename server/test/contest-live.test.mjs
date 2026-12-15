import test from 'node:test';
import assert from 'node:assert/strict';
import {
  balloonQueue,
  balloonColorFor,
  problemStats,
  trapProblem,
  captainBoard,
} from '../src/lib/contestLive.js';

const T0 = '2026-12-16T16:00:00.000Z';
const at = (m) => new Date(new Date(T0).getTime() + m * 60000).toISOString();

const SUB = (id, user, problem, verdict, minute, team = null) => ({
  id,
  user_id: user,
  team_id: team,
  problem_id: problem,
  verdict,
  created_at: at(minute),
});

test('لون البالون ثابت لكل مسألة', () => {
  assert.equal(balloonColorFor(0), balloonColorFor(0));
  assert.notEqual(balloonColorFor(0), balloonColorFor(1));
  assert.equal(balloonColorFor(7), balloonColorFor(0));
});

test('بالون واحد لكل فريق/مسألة — أول قبول بس', () => {
  const subs = [
    SUB('s1', 'u1', 'p1', 'wrong_answer', 5),
    SUB('s2', 'u1', 'p1', 'accepted', 10),
    SUB('s3', 'u1', 'p1', 'accepted', 12), // إعادة إرسال مقبولة — مش بالون تاني
    SUB('s4', 'u2', 'p1', 'accepted', 20),
  ];
  const queue = balloonQueue(subs, { problemOrder: ['p1', 'p2'] });
  assert.equal(queue.length, 2);
  assert.equal(queue[0].submission_id, 's2');
  assert.equal(queue[0].status, 'pending');
  assert.equal(queue[1].team_id, 'u2');
});

test('البالون المتسلّم بيظهر بحالته', () => {
  const subs = [SUB('s1', 'u1', 'p1', 'accepted', 10)];
  const queue = balloonQueue(subs, { delivered: new Set(['u1|p1']) });
  assert.equal(queue[0].status, 'delivered');
});

test('فريق بيتعامل كوحدة واحدة لو فيه team_id', () => {
  const subs = [
    SUB('s1', 'u1', 'p1', 'accepted', 10, 't1'),
    SUB('s2', 'u2', 'p1', 'accepted', 15, 't1'),
  ];
  const queue = balloonQueue(subs);
  assert.equal(queue.length, 1);
  assert.equal(queue[0].team_id, 't1');
});

test('إحصاء المسائل ونسبة الحل', () => {
  const stats = problemStats([
    SUB('s1', 'u1', 'p1', 'wrong_answer', 1),
    SUB('s2', 'u2', 'p1', 'accepted', 2),
    SUB('s3', 'u3', 'p1', 'wrong_answer', 3),
    SUB('s4', 'u4', 'p1', 'wrong_answer', 4),
  ]);
  assert.equal(stats[0].attempts, 4);
  assert.equal(stats[0].accepted, 1);
  assert.equal(stats[0].solve_rate, 0.25);
});

test('المسألة المصيدة: أقل نسبة حل ومحاولات كفاية', () => {
  const subs = [
    ...['u1', 'u2', 'u3', 'u4', 'u5'].map((u, i) => SUB(`a${i}`, u, 'p1', 'wrong_answer', i)),
    ...['u1', 'u2', 'u3', 'u4'].map((u, i) => SUB(`b${i}`, u, 'p2', 'accepted', 10 + i)),
  ];
  const trap = trapProblem(subs, { minAttempts: 4 });
  assert.equal(trap.problem_id, 'p1');
  assert.equal(trap.solve_rate, 0);
});

test('مفيش مصيدة لو المحاولات قليلة', () => {
  const subs = [SUB('s1', 'u1', 'p1', 'wrong_answer', 1)];
  assert.equal(trapProblem(subs, { minAttempts: 4 }), null);
});

test('لوحة القائد: مين واقف على إيه، ومين مش شغال', () => {
  const members = [
    { id: 'u1', name: 'أحمد' },
    { id: 'u2', name: 'منى' },
    { id: 'u3', name: 'كريم' },
  ];
  const subs = [
    SUB('s1', 'u1', 'p1', 'wrong_answer', 1),
    SUB('s2', 'u2', 'p2', 'accepted', 2),
    SUB('s3', 'u3', 'p1', 'wrong_answer', 3),
  ];
  const board = captainBoard(subs, {
    now: new Date(at(20)).getTime(),
    activeWindowMinutes: 25,
    members,
  });
  const byId = new Map(board.members.map((m) => [m.member_id, m]));
  assert.equal(byId.get('u1').on, 'p1');
  assert.equal(byId.get('u2').on, 'p2');
  assert.equal(byId.get('u1').active, true);
  assert.ok(board.advice.some((a) => /نفس المسألة/.test(a)));
});

test('عضو سايب من زمان بيتحسب مش شغال', () => {
  const members = [{ id: 'u1', name: 'أحمد' }];
  const subs = [SUB('s1', 'u1', 'p1', 'wrong_answer', 0)];
  const board = captainBoard(subs, { now: new Date(at(90)).getTime(), activeWindowMinutes: 25, members });
  assert.equal(board.members[0].active, false);
  assert.ok(board.advice.some((a) => /مش شغال/.test(a)));
});

test('توزيع متوازن مفيش فيه اقتراح تغيير', () => {
  const members = [{ id: 'u1', name: 'أ' }, { id: 'u2', name: 'ب' }];
  const subs = [SUB('s1', 'u1', 'p1', 'wrong_answer', 1), SUB('s2', 'u2', 'p2', 'wrong_answer', 2)];
  const board = captainBoard(subs, { now: new Date(at(10)).getTime(), members });
  assert.deepEqual(board.advice, ['التوزيع الحالي متوازن — مفيش اقتراح تغيير.']);
});
