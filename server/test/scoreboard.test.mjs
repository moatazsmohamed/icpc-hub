import test from 'node:test';
import assert from 'node:assert/strict';
import { computeScoreboard, formatMinutes } from '../src/lib/scoreboard.js';

const contest = {
  start_time: '2026-12-16T19:30:00Z',
  end_time: '2026-12-17T00:30:00Z',
  freeze_minutes: 60,
};

const problems = [
  { code: 'A', problem_id: 'p1' },
  { code: 'B', problem_id: 'p2' },
];

const teams = [
  { id: 't1', name: 'Cairo Titans', university: 'القاهرة' },
  { id: 't2', name: 'Ain Shams Falcons', university: 'عين شمس' },
];

const members = [
  { team_id: 't1', user_id: 'u1' },
  { team_id: 't2', user_id: 'u2' },
];

const at = (minutes) => new Date(Date.parse('2026-12-16T19:30:00Z') + minutes * 60000).toISOString();

test('الترتيب بالمحلول ثم العقوبة', () => {
  const rows = computeScoreboard({
    contest,
    problems,
    teams,
    members,
    submissions: [
      { user_id: 'u1', problem_id: 'p1', verdict: 'accepted', created_at: at(18) },
      { user_id: 'u1', problem_id: 'p2', verdict: 'accepted', created_at: at(47) },
      { user_id: 'u2', problem_id: 'p1', verdict: 'accepted', created_at: at(14) },
    ],
    now: new Date('2026-12-17T01:00:00Z'),
  });

  assert.equal(rows[0].team, 'Cairo Titans');
  assert.equal(rows[0].solved, 2);
  assert.equal(rows[0].penalty, 18 + 47);
  assert.equal(rows[1].solved, 1);
  assert.equal(rows[1].cells.A.status, 'solved');
  assert.equal(rows[1].cells.A.time, 14);
});

test('المحاولات الغلط قبل القبول بتضيف 20 دقيقة', () => {
  const rows = computeScoreboard({
    contest,
    problems,
    teams,
    members,
    submissions: [
      { user_id: 'u1', problem_id: 'p1', verdict: 'wrong_answer', created_at: at(10) },
      { user_id: 'u1', problem_id: 'p1', verdict: 'wrong_answer', created_at: at(15) },
      { user_id: 'u1', problem_id: 'p1', verdict: 'accepted', created_at: at(20) },
    ],
    now: new Date('2026-12-17T01:00:00Z'),
  });
  const row = rows.find((r) => r.team === 'Cairo Titans');
  assert.equal(row.solved, 1);
  assert.equal(row.penalty, 20 + 40);
  assert.equal(row.cells.A.attempts, 3);
});

test('بعد القبول مفيش محاولات بتتحسب', () => {
  const rows = computeScoreboard({
    contest,
    problems,
    teams,
    members,
    submissions: [
      { user_id: 'u1', problem_id: 'p1', verdict: 'accepted', created_at: at(10) },
      { user_id: 'u1', problem_id: 'p1', verdict: 'wrong_answer', created_at: at(30) },
    ],
    now: new Date('2026-12-17T01:00:00Z'),
  });
  const row = rows.find((r) => r.team === 'Cairo Titans');
  assert.equal(row.penalty, 10);
});

test('الـ freeze بيخفي التسليمات الأخيرة أثناء المسابقة', () => {
  const submissions = [
    { user_id: 'u1', problem_id: 'p1', verdict: 'accepted', created_at: at(60) },
    { user_id: 'u2', problem_id: 'p1', verdict: 'accepted', created_at: at(295) },
  ];
  const during = computeScoreboard({
    contest, problems, teams, members, submissions,
    now: new Date('2026-12-16T23:50:00Z'), // قبل النهاية، جوه الـ freeze
  });
  const titans = during.find((r) => r.team === 'Cairo Titans');
  const falcons = during.find((r) => r.team === 'Ain Shams Falcons');
  assert.equal(titans.solved, 1);
  assert.equal(falcons.solved, 0, 'تسليم جوه الـ freeze مايظهرش');

  const after = computeScoreboard({
    contest, problems, teams, members, submissions,
    now: new Date('2026-12-17T01:00:00Z'),
  });
  assert.equal(after.find((r) => r.team === 'Ain Shams Falcons').solved, 1);

  const admin = computeScoreboard({
    contest, problems, teams, members, submissions, isAdmin: true,
    now: new Date('2026-12-16T23:50:00Z'),
  });
  assert.equal(admin.find((r) => r.team === 'Ain Shams Falcons').solved, 1, 'الأدمن بيشوف كل حاجة');
});

test('تنسيق الدقايق', () => {
  assert.equal(formatMinutes(5), '00:05');
  assert.equal(formatMinutes(125), '02:05');
  assert.equal(formatMinutes(null), null);
});

test('مشارك فردي (من غير فريق) بيظهر في الترتيب باسمه', () => {
  const rows = computeScoreboard({
    contest,
    problems,
    teams: [],
    members: [],
    submissions: [
      { user_id: 'solo1', problem_id: 'p1', verdict: 'accepted', created_at: at(12) },
      { user_id: 'solo1', problem_id: 'p2', verdict: 'wrong_answer', created_at: at(15) },
    ],
    users: [{ id: 'solo1', name: 'منة', handle: 'menna' }],
    now: new Date('2026-12-17T01:00:00Z'),
  });

  assert.equal(rows.length, 1);
  assert.equal(rows[0].team, 'منة');
  assert.equal(rows[0].solo, true);
  assert.equal(rows[0].solved, 1);
  assert.equal(rows[0].cells.A.status, 'solved');
});

test('مشارك من غير اسم بيتسمى بـhandle، ومن غير الاتنين «مشارك فردي»', () => {
  const rows = computeScoreboard({
    contest,
    problems,
    teams: [],
    members: [],
    submissions: [
      { user_id: 'u9', problem_id: 'p1', verdict: 'accepted', created_at: at(5) },
      { user_id: 'u8', problem_id: 'p1', verdict: 'wrong_answer', created_at: at(6) },
    ],
    users: [{ id: 'u9', name: null, handle: 'nour' }],
    now: new Date('2026-12-17T01:00:00Z'),
  });
  const names = rows.map((r) => r.team).sort();
  assert.deepEqual(names, ['@nour', 'مشارك فردي'].sort());
});
