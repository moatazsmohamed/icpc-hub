/**
 * اختبارات الوصول للمسابقات وعرض بيانات الفرق.
 *
 * الثغرة اللي بتتقفل هنا:
 *   • أي مستخدم كان يبعت تسليم على مسابقة خاصة مش بتاعته لو معاه الـ id.
 *   • ترتيب أي مسابقة كان بيوري كل فرق المنصة، حتى اللي مالهاش أي تسليم فيها.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  contestAccessDecision,
  participatingTeamIds,
  onlyParticipatingTeams,
} from '../src/lib/contestAccess.js';
import { computeScoreboard } from '../src/lib/scoreboard.js';

const publicContest = { id: 'c1', is_public: true, created_by: 'coach-1' };
const privateContest = { id: 'c2', is_public: false, created_by: 'coach-1' };
const me = { id: 'student-1' };

test('مسابقة عامة: أي حد مسجل يدخلها', () => {
  assert.equal(contestAccessDecision({ user: me, contest: publicContest }), true);
});

test('مسابقة خاصة: صاحبها والمدرب بتاعها بس', () => {
  assert.equal(contestAccessDecision({ user: me, contest: privateContest }), false, 'طالب برّه الفريق');
  assert.equal(
    contestAccessDecision({ user: { id: 'coach-1' }, contest: privateContest, isCreator: true }),
    true,
    'اللي أنشأها',
  );
  assert.equal(
    contestAccessDecision({ user: me, contest: privateContest, isAdminUser: true }),
    true,
    'الأدمن',
  );
  assert.equal(
    contestAccessDecision({ user: me, contest: privateContest, isCoachTeamMember: true }),
    true,
    'عضو فريق المدرب صاحب المسابقة',
  );
});

test('مسابقة مش موجودة أو زائر على مسابقة خاصة: ممنوع', () => {
  assert.equal(contestAccessDecision({ user: me, contest: null }), false);
  assert.equal(contestAccessDecision({ user: null, contest: privateContest }), false);
  assert.equal(contestAccessDecision({ user: null, contest: publicContest }), true);
});

test('الترتيب: الفرق اللي عندها تسليم في المسابقة بس', () => {
  const teams = [
    { id: 't1', name: 'Alpha', university: 'Cairo' },
    { id: 't2', name: 'Beta', university: 'Giza' },
    { id: 't3', name: 'Gamma', university: 'Alex' },
  ];
  const members = [
    { team_id: 't1', user_id: 'u1' },
    { team_id: 't2', user_id: 'u2' },
    { team_id: 't3', user_id: 'u3' },
  ];
  // تسليم واحد بس من فريق t1 في المسابقة دي
  const submissions = [{ user_id: 'u1', problem_id: 'p1', verdict: 'accepted', created_at: '2026-12-01T10:10:00Z' }];

  const ids = participatingTeamIds({ members, submissions });
  assert.deepEqual([...ids], ['t1']);

  const visible = onlyParticipatingTeams({ teams, members, submissions });
  assert.deepEqual(
    visible.map((t) => t.id),
    ['t1'],
    'فرق مالهاش تسليم ماينفعش تظهر في الترتيب',
  );
});

test('الترتيب ما بيسرّبش بيانات فريق برّه المسابقة', () => {
  const contest = {
    start_time: '2026-12-01T10:00:00Z',
    end_time: '2026-12-01T13:00:00Z',
    freeze_minutes: 0,
  };
  const problems = [{ code: 'A', problem_id: 'p1' }];
  const teams = [
    { id: 't1', name: 'Alpha', university: 'Cairo' },
    { id: 't2', name: 'Beta', university: 'Giza' },
  ];
  const members = [
    { team_id: 't1', user_id: 'u1' },
    { team_id: 't2', user_id: 'u2' },
  ];
  const submissions = [
    // تسليم واحد بس، من الفريق الأول. الفريق التاني مالوش أي تسليم في المسابقة.
    { user_id: 'u1', problem_id: 'p1', verdict: 'accepted', created_at: '2026-12-01T10:10:00Z' },
  ];

  const rows = computeScoreboard({
    contest,
    problems,
    teams: onlyParticipatingTeams({ teams, members, submissions }),
    members,
    submissions,
    now: new Date('2026-12-01T12:00:00Z'),
  });

  assert.equal(rows.length, 1);
  assert.equal(rows[0].team, 'Alpha');
  assert.equal(rows[0].solved, 1);
  assert.equal(
    rows.some((row) => row.team === 'Beta'),
    false,
    'فريق مش مشارك ظهر في الترتيب',
  );
});
