/**
 * اختبارات وضع الفريق — الجزء اللي فيه قرارات، مش الـ HTTP.
 *
 * المطلوب إثباته:
 *   • الترتيب بيحسب صح بقواعد ICPC (محلولة + عقوبة 20 دقيقة للمحاولة الغلط).
 *   • المحاولات بعد القبول مش بتتحسب، والمسائل اللي مش في المسابقة مش بتتحسب.
 *   • كل أعضاء الفريق بيظهروا حتى اللي مابعتوش حاجة.
 *   • مقارنة المواضيع بتكشف الموضوع اللي مفيهوش حد حلّ فيه.
 *   • مسابقة الفريق خاصة دايمًا، وحدود الـ schema بتتمنع في السيرفر.
 *   • مسائل مسابقة الفريق بتتقفل على أعضائه بس، مش على المنصة كلها.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { buildTeamContestBoard, compareTeamTopics, contestCodes, teamContestStatus } from '../src/lib/teamMode.js';
import { teamContestSchema, parse } from '../src/lib/validate.js';
import { contestAccessDecision } from '../src/lib/contestAccess.js';
import { sealedProblemIdsForViewer } from '../src/lib/contestSeal.js';

const contest = {
  id: 'c1',
  start_time: '2026-12-15T12:00:00.000Z',
  end_time: '2026-12-15T14:00:00.000Z',
};

const problems = [
  { problem_id: 'p1', code: 'A', topic: 'DP' },
  { problem_id: 'p2', code: 'B', topic: 'Graphs' },
];

const members = [
  { user_id: 'u1', name: 'منة' },
  { user_id: 'u2', name: 'أحمد' },
  { user_id: 'u3', name: 'سلمى' },
];

const at = (minutes) => new Date(Date.parse(contest.start_time) + minutes * 60000).toISOString();

test('حالة المسابقة: قبل البداية، شغالة، خلصت', () => {
  const before = new Date('2026-12-15T11:00:00.000Z');
  const during = new Date('2026-12-15T13:00:00.000Z');
  const after = new Date('2026-12-15T15:00:00.000Z');
  assert.equal(teamContestStatus(contest, before), 'upcoming');
  assert.equal(teamContestStatus(contest, during), 'live');
  assert.equal(teamContestStatus(contest, after), 'ended');
  assert.equal(teamContestStatus({}, during), 'ended');
});

test('حروف المسائل: A و B و C، وبحد أقصى 12', () => {
  assert.deepEqual(contestCodes(3), ['A', 'B', 'C']);
  assert.equal(contestCodes(50).length, 12);
  assert.equal(contestCodes(0).length, 0);
});

test('ترتيب الأعضاء: محلولة الأول، وبعدها العقوبة، وكل الأعضاء ظاهرين', () => {
  const board = buildTeamContestBoard({
    contest,
    problems,
    members,
    submissions: [
      { user_id: 'u1', problem_id: 'p1', verdict: 'wrong_answer', created_at: at(5) },
      { user_id: 'u1', problem_id: 'p1', verdict: 'accepted', created_at: at(12) },
      { user_id: 'u2', problem_id: 'p2', verdict: 'accepted', created_at: at(3) },
    ],
  });

  assert.deepEqual(board.columns, ['A', 'B']);
  assert.deepEqual(
    board.rows.map((row) => [row.user_id, row.rank, row.solved, row.penalty]),
    [
      ['u2', 1, 1, 3],
      ['u1', 2, 1, 32],
      ['u3', 3, 0, 0],
    ],
  );
  assert.equal(board.rows[1].cells.A.status, 'solved');
  assert.equal(board.rows[1].cells.A.minutes, 12);
  assert.equal(board.rows[1].cells.B.status, 'untried');
  assert.equal(board.rows[0].cells.B.minutes, 3);
});

test('مفيش حساب للمحاولات بعد القبول، ولا لمسائل برّه المسابقة، ولا لـ pending', () => {
  const board = buildTeamContestBoard({
    contest,
    problems,
    members: [members[0]],
    submissions: [
      { user_id: 'u1', problem_id: 'p1', verdict: 'accepted', created_at: at(10) },
      { user_id: 'u1', problem_id: 'p1', verdict: 'wrong_answer', created_at: at(11) },
      { user_id: 'u1', problem_id: 'p9', verdict: 'accepted', created_at: at(12) },
      { user_id: 'u1', problem_id: 'p2', verdict: 'pending', created_at: at(13) },
    ],
  });

  assert.equal(board.rows[0].solved, 1);
  assert.equal(board.rows[0].penalty, 10);
  // attempts = إجمالي التسليمات المحسومة في المسابقة (المحاولة بعد القبول محسوبة
  // في الإحصاء بس، مش في العقوبة).
  assert.equal(board.rows[0].attempts, 2);
  assert.equal(board.rows[0].cells.B.status, 'untried');
});

test('مقارنة المواضيع: الموضوع اللي محدش حلّ فيه بيطلع gap', () => {
  const topics = compareTeamTopics({
    problems,
    members,
    submissions: [
      { user_id: 'u1', problem_id: 'p1', verdict: 'accepted', created_at: at(10) },
      { user_id: 'u2', problem_id: 'p2', verdict: 'wrong_answer', created_at: at(11) },
    ],
  });

  assert.deepEqual(topics.gaps, ['Graphs']);
  const dp = topics.rows.find((row) => row.topic === 'DP');
  assert.equal(dp.problems_solved, 1);
  assert.equal(dp.coverage, 100);
  const graphs = topics.rows.find((row) => row.topic === 'Graphs');
  assert.equal(graphs.cells.find((cell) => cell.user_id === 'u2').attempts, 1);
  assert.equal(graphs.cells.find((cell) => cell.user_id === 'u2').solved, 0);
  assert.equal(graphs.coverage, 0);
});

test('schema مسابقة الفريق: الحقول الزيادة والحدود مرفوضة', () => {
  const base = {
    name: 'جولة الفريق',
    start_time: '2026-12-15T14:00:00.000Z',
    duration_minutes: 90,
    problem_ids: ['11111111-1111-4111-8111-111111111111'],
  };
  assert.deepEqual(parse(teamContestSchema, base), base);
  assert.throws(() => parse(teamContestSchema, { ...base, team_id: 'x' }), 'team_id مش من العميل');
  assert.throws(() => parse(teamContestSchema, { ...base, is_public: true }), 'is_public مش من العميل');
  assert.throws(() => parse(teamContestSchema, { ...base, duration_minutes: 5 }), 'مدة قصيرة');
  assert.throws(() => parse(teamContestSchema, { ...base, duration_minutes: 301 }), 'مدة طويلة');
  assert.throws(() => parse(teamContestSchema, { ...base, problem_ids: [] }), 'من غير مسائل');
  assert.throws(() => parse(teamContestSchema, { ...base, start_time: 'مش تاريخ' }), 'تاريخ غلط');
  assert.throws(
    () =>
      parse(teamContestSchema, {
        ...base,
        problem_ids: Array.from({ length: 13 }, (_, i) => `1111111${i}-1111-4111-8111-111111111111`),
      }),
    'أكتر من 12 مسألة',
  );
});

test('الوصول: عضو الفريق بيدخل مسابقة فريقه، وطالب برّه الفريق لأ', () => {
  const teamContest = { id: 'tc1', is_public: false, team_id: 't1', created_by: 'coach-1' };
  assert.equal(contestAccessDecision({ user: { id: 'u1' }, contest: teamContest }), false);
  assert.equal(contestAccessDecision({ user: { id: 'u1' }, contest: teamContest, isTeamMember: true }), true);
  assert.equal(contestAccessDecision({ user: { id: 'coach-1' }, contest: teamContest, isCreator: true }), true);
  assert.equal(contestAccessDecision({ user: { id: 'a1' }, contest: teamContest, isAdminUser: true }), true);
});

test('قفل المسائل: مسائل مسابقة الفريق بتتقفل على أعضائه بس', () => {
  const now = Date.parse('2026-12-15T10:00:00.000Z');
  const contests = [
    { id: 'public-upcoming', start_time: '2026-12-15T12:00:00.000Z', team_id: null },
    { id: 'team-a-upcoming', start_time: '2026-12-15T12:00:00.000Z', team_id: 't-a' },
    { id: 'team-b-upcoming', start_time: '2026-12-15T12:00:00.000Z', team_id: 't-b' },
  ];
  const contestProblems = [
    { contest_id: 'public-upcoming', problem_id: 'p-public' },
    { contest_id: 'team-a-upcoming', problem_id: 'p-team-a' },
    { contest_id: 'team-b-upcoming', problem_id: 'p-team-b' },
  ];

  const memberOfA = sealedProblemIdsForViewer({
    contests,
    contestProblems,
    viewerTeamIds: new Set(['t-a']),
    now,
  });
  assert.deepEqual([...memberOfA].sort(), ['p-public', 'p-team-a']);

  const outsider = sealedProblemIdsForViewer({ contests, contestProblems, viewerTeamIds: new Set(), now });
  assert.deepEqual([...outsider], ['p-public'], 'مسائل فرق تانية مش بتتقفل على اللي برّه الفريق');
});
