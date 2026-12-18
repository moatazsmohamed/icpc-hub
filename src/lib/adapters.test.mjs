import test from 'node:test';
import assert from 'node:assert/strict';

import {
  verdictKey,
  problemFromApiDetail,
  problemListFromApi,
  statsFrom,
  contestFromApi,
  teamFromApi,
  minutesToClock,
  contestClock,
  profileFromApi,
  cairoDayKey,
  previousDayKey,
  streakFrom,
} from './adapters.js';

/**
 * اختبارات المحوّلات — الجزء اللي مش ممكن نتأكد منه بصريًا من غير مشروع
 * Supabase شغال. البُنى هنا مأخوذة من ردود الـ API اللي في server/src/routes.
 */

const statementAr = `## المسألة
شركة الكهرباء عندها N محطة موزّعة على المدينة، والمحطات مربوطة بكابلات.

## المدخلات
السطر الأول فيه N و M، وبعدهم M سطور كل سطر u v w.

## المخرجات
سطر واحد فيه أقل تكلفة، أو -1.

## القيود
2 ≤ N ≤ 100000
0 ≤ M ≤ 200000

## أمثلة
**شرح:** أرخص مسار بيمر بالمحطة 3 ثم 4.`;

const problemDetail = {
  id: 'uuid-p1',
  slug: 'electricity-bill',
  code: 'A',
  title: 'أقصر مسار في شبكة الكهرباء',
  title_en: 'Power Grid',
  topic: 'Graphs',
  difficulty: 'Medium',
  points: 300,
  source: 'ECPC 2024',
  time_limit_ms: 2000,
  memory_limit_mb: 256,
  statement_ar: statementAr,
  constraints: ['2 ≤ N ≤ 100000', '0 ≤ M ≤ 200000'],
  samples: [{ input: '5 6\n1 2 4', output: '9' }],
  hints: [
    { level: 1, title: 'فكّر في نوع المسألة', text: 'أقصر مسار بأوزان موجبة.', penalty_pct: 0 },
    { level: 2, title: 'الخوارزمية', text: 'Dijkstra مع priority queue.', penalty_pct: 10 },
  ],
  acceptance_rate: 62,
};

test('verdictKey بيحوّل أكواد الـ judge لشكل الصفحة', () => {
  assert.equal(verdictKey('accepted'), 'Accepted');
  assert.equal(verdictKey('wrong_answer'), 'Wrong Answer');
  assert.equal(verdictKey('time_limit'), 'Time Limit');
  assert.equal(verdictKey('memory_limit'), 'Memory Limit');
  assert.equal(verdictKey('runtime_error'), 'Runtime Error');
  assert.equal(verdictKey('compilation_error'), 'Compilation Error');
  assert.equal(verdictKey('pending'), 'Pending');
  assert.equal(verdictKey('internal_error'), 'Judging unavailable');
  assert.equal(verdictKey('حاجة_غريبة'), 'Unknown');
});

test('problemFromApiDetail بيفك بيان المسألة من الماركداون', () => {
  const p = problemFromApiDetail(problemDetail);

  assert.equal(p.slug, 'electricity-bill');
  assert.equal(p.code, 'A');
  assert.equal(p.points, 300);
  assert.equal(p.solveRate, 62);
  assert.equal(p.timeLimitMs, 2000);
  assert.equal(p.memoryLimitMb, 256);

  assert.ok(Array.isArray(p.statement.intro), 'intro لازم يكون مصفوفة فقرات');
  assert.ok(p.statement.intro.length >= 1);
  assert.match(p.statement.intro[0], /الكهرباء/);
  assert.match(p.statement.input, /N و M/);
  assert.match(p.statement.output, /أقل تكلفة/);
  assert.deepEqual(p.statement.constraints, ['2 ≤ N ≤ 100000', '0 ≤ M ≤ 200000']);

  assert.equal(p.statement.samples.length, 1);
  assert.equal(p.statement.samples[0].output, '9');
  assert.match(p.statement.samples[0].note, /أرخص مسار/);

  assert.deepEqual(
    p.hints.map((h) => [h.level, h.penalty]),
    [
      [1, 0],
      [2, 10],
    ],
  );
});

test('problemListFromApi بيحسب المحلول من التسليمات المقبولة', () => {
  const list = {
    items: [
      { id: 'a', slug: 'a', title: 'A', topic: 'DP', difficulty: 'Easy', points: 100, solved: true },
      { id: 'b', slug: 'b', title: 'B', topic: 'DP', difficulty: 'Hard', points: 300, solved: false },
    ],
  };
  const mine = {
    items: [
      { problem_id: 'a', verdict: 'accepted', points: 90, created_at: new Date().toISOString() },
      { problem_id: 'b', verdict: 'wrong_answer', points: 0, created_at: new Date().toISOString() },
    ],
  };

  const data = problemListFromApi({ list, mine, board: { me: { rank: 12 }, total_users: 500 } });
  assert.equal(data.stats.solved, 1);
  assert.equal(data.stats.total, 2);
  assert.equal(data.stats.acceptance, 50);
  assert.equal(data.stats.rank, 12);
  assert.equal(data.stats.rankTotal, 500);
  assert.equal(data.items[0].slug, 'a');
});

test('statsFrom على تسليمات فاضية ما بيخترعش أرقام', () => {
  const stats = statsFrom({ items: [] }, null, [{}, {}]);
  assert.equal(stats.solved, 0);
  assert.equal(stats.attempts, 0);
  assert.equal(stats.acceptance, 0);
  assert.equal(stats.rank, null);
});

test('contestFromApi بيبني صفوف اللوحة والتغذية من رد الـ API', () => {
  const contest = {
    id: 'c1',
    slug: 'demo-round-3',
    name: 'محاكاة القاهرة التجريبية #3',
    start_time: '2026-12-07T18:00:00.000Z',
    end_time: '2026-12-07T23:00:00.000Z',
    freeze_minutes: 60,
  };

  const { slug, freeze_minutes, ...scoreboardContest } = contest;
  const data = contestFromApi({
    detail: { contest, problems: [{ code: 'A', title: 'أقصر مسار' }] },
    board: {
      contest: scoreboardContest,
      frozen: false,
      columns: ['A', 'B'],
      rows: [
        {
          rank: 1,
          team: 'Ain Shams Falcons',
          team_id: 't1',
          university: 'عين شمس',
          solved: 1,
          penalty: 18,
          cells: {
            A: { status: 'solved', attempts: 1, time: 18, display: '00:18' },
            B: { status: 'untried' },
          },
        },
        {
          rank: 2,
          team: 'Cairo Titans',
          team_id: 't2',
          solved: 0,
          penalty: 0,
          cells: { A: { status: 'attempted', attempts: 2 }, B: { status: 'untried' } },
        },
      ],
    },
    feed: {
      items: [
        { team: 'Ain Shams Falcons', code: 'A', verdict: 'accepted', is_first: true, minutes: 18 },
        { team: 'Cairo Titans', code: 'A', verdict: 'wrong_answer', is_first: false, minutes: 20 },
      ],
    },
    myTeamId: 't1',
  });

  assert.equal(data.slug, 'demo-round-3');
  assert.equal(data.durationMinutes, 300);
  assert.equal(data.freezeAfterMinutes, 240);
  assert.equal(data.frozen, false);
  assert.equal(data.teams, 2);
  assert.equal(data.boardAvailable, true, 'اللوحة موجودة = الحالة الفاضية تقول مفيش فرق مش سجّل الدخول');
  assert.equal(data.feedAvailable, true);

  const [first, second] = data.rows;
  assert.equal(first.me, true);
  assert.equal(second.me, false);
  assert.deepEqual(Object.keys(first.cells), ['A'], 'الخلايا اللي ما اتلمستش مش بتتسرّب للوحة');
  assert.equal(first.cells.A.time, '00:18');
  assert.equal(second.cells.A.status, 'attempted');
  assert.equal(second.cells.A.time, null);

  assert.equal(data.problemList[0].code, 'A');
  assert.equal(data.problemList[0].title, 'أقصر مسار');
  assert.equal(data.problemList[0].solvedBy, 1);
  assert.equal(data.problemList[0].first.team, 'Ain Shams Falcons');

  assert.equal(data.feed[0].kind, 'first');
  assert.match(data.feed[0].text, /أول حل/);
  assert.equal(data.feed[1].kind, 'bad');
});

test('teamFromApi بيبني لوحة المدرب من /api/teams/mine', () => {
  const data = teamFromApi({
    team: { id: 't1', name: 'Ain Shams Falcons', university: 'عين شمس', coach_name: 'حالة سمير' },
    totals: { rank: 3, rank_total: 24 },
    topics: ['DP', 'Graphs'],
    members: [
      {
        id: 'u1',
        name: 'أحمد شريف',
        solved: 168,
        acceptance: 62,
        status: 'active',
        last_active_at: new Date().toISOString(),
        mastery: { DP: 38, Graphs: 84 },
        daily: [1, 2, 3],
      },
      {
        id: 'u2',
        name: 'نور الدين حسن',
        solved: 122,
        acceptance: 64,
        status: 'idle',
        last_active_at: null,
        mastery: { DP: 31, Graphs: 44 },
      },
    ],
    weekly_activity: [
      { day: 'السبت', solved: 34 },
      { day: 'الأحد', solved: 41 },
    ],
  });

  assert.equal(data.team.name, 'Ain Shams Falcons');
  assert.equal(data.team.rank, 3);
  assert.equal(data.team.rankTotal, 24);
  assert.equal(data.members.length, 2);
  assert.equal(data.members[0].initials.length > 0, true);
  assert.deepEqual(data.members[0].trend, [1, 2, 3]);
  assert.equal(data.members[1].idleDays, 0);

  assert.equal(data.stats.active, 1);
  assert.equal(data.stats.totalSolved, 290);
  assert.equal(data.stats.avgAcceptance, 63);
  assert.equal(data.stats.weekTotal, 75);

  assert.deepEqual(data.mastery.u1, [38, 84]);
  assert.ok(data.alerts.length <= 3);
  assert.equal(data.weeklyActivity.length, 2);
});

test('minutesToClock بيرجّع دقايق بصيغة ساعة:دقيقة', () => {
  assert.equal(minutesToClock(0), '00:00');
  assert.equal(minutesToClock(18), '00:18');
  assert.equal(minutesToClock(125), '02:05');
});

test('teamFromApi بينقل الخط الزمني وإحصاء المواضيع', () => {
  const data = teamFromApi({
    team: { id: 't1', name: 'فريق', university: 'عين شمس', coach_name: 'مدرب' },
    members: [
      {
        id: 'm1',
        name: 'أحمد',
        solved: 4,
        acceptance: 50,
        last_active_at: new Date().toISOString(),
        timeline: [{ date: '2026-12-08', day: 'الثلاثاء', attempts: 2, accepted: 1 }],
      },
    ],
    topics: ['DP'],
    topic_stats: [
      { topic: 'DP', attempts: 9, accepted: 3, mastery: 33, members_attempted: 2, members_under_60: 2 },
    ],
    weekly_activity: [{ day: 'السبت', solved: 1 }],
    totals: {},
  });
  assert.equal(data.members[0].timeline[0].attempts, 2);
  assert.equal(data.topicStats[0].mastery, 33);
  assert.equal(data.topicStats[0].membersUnder60, 2);
});

test('contestFromApi: زائر مش مسجل — المسائل بتيجي من تفاصيل المسابقة مش من اللوحة', () => {
  const contest = {
    id: 'c1',
    slug: 'demo-round-3',
    name: 'محاكاة القاهرة التجريبية #3',
    start_time: '2026-12-07T18:00:00.000Z',
    end_time: '2026-12-07T23:00:00.000Z',
    freeze_minutes: 60,
  };

  // نفس اللي بيحصل مع زائر: /scoreboard و /feed بيرجعوا 401، فبتبقى null.
  const data = contestFromApi({
    detail: {
      contest,
      problems: [
        { code: 'A', title: 'فاتورة الكهرباء' },
        { code: 'B', title: 'جدول التدريبات' },
      ],
    },
    board: null,
    feed: null,
    myTeamId: null,
  });

  assert.deepEqual(data.problems, ['A', 'B'], 'المسائل بتظهر حتى من غير لوحة نتائج');
  assert.equal(data.problemList.length, 2);
  assert.equal(data.problemList[1].title, 'جدول التدريبات');
  assert.equal(data.problemList[0].solvedBy, 0);
  assert.equal(data.teams, 0);
  assert.equal(data.rows.length, 0);
  assert.equal(data.boardAvailable, false);
  assert.equal(data.feedAvailable, false);
});

test('problemFromApiDetail بيستخدم الترجمة الإنجليزية لما اللغة إنجليزي', () => {
  const p = problemFromApiDetail(
    {
      ...problemDetail,
      title_en: 'Cheapest Path in the Power Grid',
      statement_en: `## Problem
The city grid story in English.

## Input
The first line holds N and M.

## Output
One line with the cheapest cost, or -1.

## Examples
**Explanation:** The cheapest path costs 9.`,
      input_format_en: 'The first line holds N and M.',
      output_format_en: 'One line with the cheapest cost, or -1.',
      constraints_en: ['2 ≤ N ≤ 100000', '0 ≤ M ≤ 200000'],
      samples: [{ input: '5 6\n1 2 4', output: '9', explanation_en: 'The cheapest path costs 9.' }],
    },
    'en',
  );

  assert.equal(p.lang, 'en');
  assert.equal(p.bilingual.en, true);
  assert.equal(p.title, 'Cheapest Path in the Power Grid');
  assert.match(p.statement.intro.join(' '), /grid story in English/);
  assert.equal(p.statement.input, 'The first line holds N and M.');
  assert.deepEqual(p.statement.constraints, ['2 ≤ N ≤ 100000', '0 ≤ M ≤ 200000']);
  assert.equal(p.statement.samples[0].note, 'The cheapest path costs 9.');
});

test('problemFromApiDetail بيرجع للعربي لو الترجمة لسه ماجتش', () => {
  const p = problemFromApiDetail({ ...problemDetail, title_en: 'Power Grid' }, 'en');

  assert.equal(p.lang, 'ar');
  assert.equal(p.bilingual.en, false);
  assert.equal(p.title, problemDetail.title);
  assert.match(p.statement.input, /N و M/);
  assert.match(p.statement.samples[0].note, /أرخص مسار/);
});

test('contestClock بيقرا بتوقيت القاهرة مهما كان توقيت الجهاز', () => {
  // 16:00 UTC = 18:00 في القاهرة، وده وقت بداية محاكاة الهاكاثون.
  assert.equal(contestClock('2026-12-16T16:00:00+00:00'), '6:00 م');
  assert.equal(contestClock('2026-12-16T16:00:00Z'), '6:00 م');
  // 05:30 UTC = 07:30 ص في القاهرة (صيف/شتا مصر +02:00).
  assert.equal(contestClock('2026-12-16T05:30:00Z'), '7:30 ص');
  // نص مش تاريخ → شرطة، مش Invalid Date.
  assert.equal(contestClock('مش تاريخ'), '—');
  assert.equal(contestClock(null), '—');
});

/* ============ عدّاد «محلولة»: من كل المسائل مش آخر ١٠٠ تسليم ============ */

test('البروفايل: «مسائل محلولة» من كل المسائل مش آخر ١٠٠ تسليم', () => {
  const list = {
    total: 3,
    items: [
      { id: 'p1', slug: 'p1', title: 'P1', solved: true },
      { id: 'p2', slug: 'p2', title: 'P2', solved: true },
      { id: 'p3', slug: 'p3', title: 'P3', solved: true },
    ],
  };
  const mine = { items: [{ problem_id: 'p1', verdict: 'accepted' }, { problem_id: 'p2', verdict: 'accepted' }] };
  const out = profileFromApi({ profile: { name: 'Moataz' }, mine, list, board: null, team: null });
  assert.equal(out.stats.solved, 3);
  assert.deepEqual(out.solvedProblems.map((p) => p.id).sort(), ['p1', 'p2', 'p3']);
});

test('statsFrom: قايمة جزئية أو من غير إجمالي بترجع لتسليمات الطالب', () => {
  const items = [{ id: 'p1', solved: true }, { id: 'p2', solved: false }];
  const mine = { items: [{ problem_id: 'p1', verdict: 'accepted' }, { problem_id: 'p7', verdict: 'accepted' }] };
  assert.equal(statsFrom(mine, null, items, 1048).solved, 2, 'صفحة جزئية');
  assert.equal(statsFrom(mine, null, items).solved, 2, 'من غير إجمالي');
  assert.equal(statsFrom(mine, null, items, 2).solved, 1, 'قايمة كاملة');
});

test('مفتاح اليوم بتوقيت القاهرة مش بتوقيت الجهاز', () => {
  // ٢٢:٣٠ UTC يوم ١٦ = ٠٠:٣٠ يوم ١٧ في القاهرة.
  assert.equal(cairoDayKey('2026-12-16T22:30:00Z'), '2026-12-17');
  assert.equal(cairoDayKey('2026-12-16T20:00:00Z'), '2026-12-16');
  assert.equal(cairoDayKey('مش تاريخ'), null);
  assert.equal(previousDayKey('2026-03-01'), '2026-02-28');
  assert.equal(previousDayKey('2026-01-01'), '2025-12-31');
});

test('السلسلة بتتحسب بأيام القاهرة', () => {
  const now = new Date('2026-12-17T09:00:00Z');
  const subs = [
    // حلّين في نفس يوم القاهرة (١٧) رغم اختلاف يوم UTC.
    { verdict: 'accepted', created_at: '2026-12-16T22:30:00Z' },
    { verdict: 'accepted', created_at: '2026-12-17T06:00:00Z' },
    { verdict: 'accepted', created_at: '2026-12-16T20:00:00Z' }, // ١٦ في القاهرة
  ];
  assert.equal(streakFrom(subs, now), 2, '١٧ و١٦ متواصلين، و١٥ مقطوع');
  assert.equal(streakFrom([], now), 0);
});

test('statsFrom: النقاط مش بتتحسب مرتين لو نفس المسألة اتحلت مرتين', () => {
  const mine = {
    items: [
      { id: 's1', verdict: 'accepted', problem_id: 'p1', points: 100 },
      { id: 's2', verdict: 'accepted', problem_id: 'p1', points: 100 },
      { id: 's3', verdict: 'accepted', problem_id: 'p2', points: 50 },
      { id: 's4', verdict: 'wrong_answer', problem_id: 'p3', points: 0 },
    ],
  };
  const stats = statsFrom(mine, null, [], 3);
  assert.equal(stats.points, 150, 'p1 مرة واحدة (100) + p2 (50)');
  assert.equal(stats.solved, 2);
  const withBoard = statsFrom(mine, { me: { rank: 3, points: 120 } }, [], 3);
  assert.equal(withBoard.points, 120, 'رقم الترتيب هو المرجع لما يكون موجود');
test('نسبة القبول بتقول إنها على نافذة لما فيه تسليمات أقدم', () => {
  const profile = { user: { id: 'u1', name: 'طالب' } };
  const mine = {
    items: [
      { id: 's1', verdict: 'accepted', problem_id: 'p1', points: 10, created_at: '2026-12-17T10:00:00Z' },
      { id: 's2', verdict: 'wrong_answer', problem_id: 'p2', points: 0, created_at: '2026-12-17T11:00:00Z' },
    ],
    total: 234,
  };
  const out = profileFromApi({ profile, mine, list: { items: [], total: 1049 }, board: null, team: null });
  assert.equal(out.stats.acceptance, 50);
  assert.deepEqual(out.stats.acceptanceWindow, { shown: 2, total: 234, truncated: true });
  // من غير إجمالي أو لما الإجمالي = المحمّل: مفيش نافذة ناقصة.
  const small = profileFromApi({ profile, mine: { items: mine.items, total: 2 }, list: { items: [], total: 1 }, board: null, team: null });
  assert.equal(small.stats.acceptanceWindow.truncated, false);
});

});
