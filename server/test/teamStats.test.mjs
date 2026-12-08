import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTeamDashboard, memberStatus, AR_DAYS } from '../src/lib/teamStats.js';

const members = [
  { user_id: 'u1', name: 'أحمد شريف', handle: 'ahmed', role: 'member', joined_at: '2026-01-01' },
  { user_id: 'u2', name: 'مريم عادل', handle: 'mariam', role: 'member', joined_at: '2026-01-01' },
  { user_id: 'u3', name: 'عضو جديد', handle: 'newbie', role: 'member', joined_at: '2026-01-01' },
];
const problems = [
  { id: 'p1', topic: 'DP' },
  { id: 'p2', topic: 'Graphs' },
];

test('حالة العضو من آخر نشاط', () => {
  const now = new Date('2026-12-07T12:00:00Z');
  assert.equal(memberStatus(null, now), 'stopped');
  assert.equal(memberStatus('2026-12-07T10:00:00Z', now), 'active');
  assert.equal(memberStatus('2026-12-04T10:00:00Z', now), 'idle');
  assert.equal(memberStatus('2026-11-01T10:00:00Z', now), 'stopped');
});

test('أرقام كل عضو محسوبة من تسليماته الفعلية', () => {
  const now = new Date();
  const submissions = [
    { user_id: 'u1', problem_id: 'p1', verdict: 'accepted', created_at: now.toISOString() },
    { user_id: 'u1', problem_id: 'p1', verdict: 'wrong_answer', created_at: now.toISOString() },
    { user_id: 'u1', problem_id: 'p2', verdict: 'accepted', created_at: now.toISOString() },
    { user_id: 'u2', problem_id: 'p2', verdict: 'wrong_answer', created_at: now.toISOString() },
  ];

  const dashboard = buildTeamDashboard({ members, submissions, problems, now });
  const u1 = dashboard.members.find((m) => id(m) === 'u1');
  const u2 = dashboard.members.find((m) => id(m) === 'u2');
  const u3 = dashboard.members.find((m) => id(m) === 'u3');

  function id(m) {
    return m.id;
  }

  assert.equal(u1.solved, 2);
  assert.equal(u1.attempts, 3);
  assert.equal(u1.acceptance, 67);
  assert.equal(u1.status, 'active');
  assert.equal(u1.daily[6], 2); // النهاردة آخر خانة في شريط الـ 7 أيام
  assert.equal(u1.mastery.DP, 50); // مسألة محلولة من محاولتين
  assert.equal(u1.mastery.Graphs, 100);

  assert.equal(u2.solved, 0);
  assert.equal(u2.acceptance, 0);
  assert.equal(u2.mastery.Graphs, 0);

  assert.equal(u3.solved, 0);
  assert.equal(u3.attempts, 0);
  assert.equal(u3.status, 'stopped');
  assert.equal(u3.last_active_at, null);
});

test('المواضيع بتترتب حسب شغل الفريق عليها', () => {
  const now = new Date();
  const submissions = [
    { user_id: 'u1', problem_id: 'p1', verdict: 'accepted', created_at: now.toISOString() },
    { user_id: 'u2', problem_id: 'p1', verdict: 'wrong_answer', created_at: now.toISOString() },
    { user_id: 'u2', problem_id: 'p1', verdict: 'wrong_answer', created_at: now.toISOString() },
    { user_id: 'u1', problem_id: 'p2', verdict: 'accepted', created_at: now.toISOString() },
  ];
  const dashboard = buildTeamDashboard({ members, submissions, problems, now });
  assert.deepEqual(dashboard.topics, ['DP', 'Graphs']);
});

test('نشاط الأسبوع: 7 أيام بأسماء عربية', () => {
  const now = new Date();
  const submissions = [
    { user_id: 'u1', problem_id: 'p1', verdict: 'accepted', created_at: now.toISOString() },
  ];
  const dashboard = buildTeamDashboard({ members, submissions, problems, now });
  assert.equal(dashboard.weekly_activity.length, 7);
  assert.ok(dashboard.weekly_activity.every((d) => AR_DAYS.includes(d.day)));
  assert.equal(dashboard.weekly_activity.reduce((sum, d) => sum + d.solved, 0), 1);
  assert.equal(dashboard.totals.solved, 1);
  assert.equal(dashboard.totals.active, 1);
});

test('تسليمات عضو مش في الفريق بتتجاهل', () => {
  const now = new Date();
  const submissions = [
    { user_id: 'ghost', problem_id: 'p1', verdict: 'accepted', created_at: now.toISOString() },
  ];
  const dashboard = buildTeamDashboard({ members, submissions, problems, now });
  assert.equal(dashboard.totals.solved, 0);
});

test('teamStats: خط زمني 14 يوم لكل عضو وإحصاء كل موضوع مرتب من الأضعف', () => {
  const at = new Date('2026-12-08T12:00:00+02:00');
  const subs = [
    { user_id: 'u1', problem_id: 'p1', verdict: 'accepted', created_at: '2026-12-08T09:00:00+02:00' },
    { user_id: 'u1', problem_id: 'p1', verdict: 'wrong_answer', created_at: '2026-12-08T08:00:00+02:00' },
    { user_id: 'u2', problem_id: 'p2', verdict: 'wrong_answer', created_at: '2026-12-01T08:00:00+02:00' },
  ];
  const dashboard = buildTeamDashboard({ members, submissions: subs, problems, now: at });
  const first = dashboard.members.find((m) => m.id === 'u1');
  assert.equal(first.timeline.length, 14);
  assert.equal(first.timeline[13].attempts, 2);
  assert.equal(first.timeline[13].accepted, 1);
  assert.equal(first.timeline[6].attempts, 0);
  const second = dashboard.members.find((m) => m.id === 'u2');
  assert.equal(second.timeline[6].attempts, 1); // 2026-12-01 = قبل 7 أيام
  assert.equal(second.timeline[6].accepted, 0);

  const dp = dashboard.topic_stats.find((tp) => tp.topic === 'DP');
  assert.equal(dp.mastery, 50);
  assert.equal(dp.attempts, 2);
  assert.equal(dp.members_attempted, 1);
  assert.equal(dp.members_under_60, 1);
  assert.equal(dashboard.topic_stats[0].topic, 'Graphs'); // 0% = الأضعف
});
