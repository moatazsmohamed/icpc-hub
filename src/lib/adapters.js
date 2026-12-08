/**
 * المحوّلات: بتحوّل شكل الـ API لشكل الصفحة، وبرضه البيانات التجريبية لنفس
 * الشكل. الصفحات بتشتغل بشكل واحد بس، ومش بتعرف البيانات جاية منين —
 * والتصميم ما اتغيّرش لأن الحقول اللي الكومبوننتس بتقراها هي هي.
 */

import {
  problems as mockProblems,
  topics as mockTopics,
  difficulties as mockDifficulties,
  currentUser as mockUser,
  contest as mockContest,
  scoreboard as mockScoreboard,
  contestFeed as mockFeed,
  team as mockTeam,
  teamMembers as mockMembers,
  coachTopics as mockCoachTopics,
  mastery as mockMastery,
  teamAlerts as mockAlerts,
  weeklyActivity as mockWeekly,
  topicProgress as mockTopicProgress,
  activityGrid as mockGrid,
  achievements as mockAchievements,
  weeklyPlan as mockPlan,
  recentSubmissions as mockRecent,
} from '../data/mock.js';

/* ============ أدوات صغيرة ============ */

const AR_DAYS = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];

export const DIFFICULTY_AR = { Easy: 'سهل', Medium: 'متوسط', Hard: 'صعب' };

export function initials(name) {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '؟';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]} ${parts[1][0]}`;
}

function clockOf(date) {
  const h24 = date.getHours();
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(date.getMinutes()).padStart(2, '0')} ${h24 < 12 ? 'ص' : 'م'}`;
}

/** "اليوم 8:42 م" / "أمس 11:20 م" / "منذ 3 أيام" */
export function whenLabel(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  const now = new Date();
  if (Number.isNaN(date.getTime())) return '—';
  const day = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  if (day(date) === day(now)) return `اليوم ${clockOf(date)}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (day(date) === day(yesterday)) return `أمس ${clockOf(date)}`;
  const days = Math.max(1, Math.round((now - date) / 86400000));
  return days <= 30 ? `منذ ${days} يوم` : `منذ ${Math.round(days / 30)} شهر`;
}

/** "منذ دقيقة" / "منذ 5 ساعات" / "منذ 3 أيام" */
export function sinceLabel(iso) {
  if (!iso) return 'لسه ما بدأش';
  const diff = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diff)) return '—';
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'الآن';
  if (minutes < 60) return `منذ ${minutes} دقيقة`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `منذ ${hours} ساعة`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'منذ يوم' : `منذ ${days} أيام`;
}

export const minutesToClock = (minutes) => {
  const total = Math.max(0, Math.round(minutes));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

/** نصوص البيان بتيجي Markdown من الـ API — بنشيل العلامات ونقسّم لفقرات. */
function plain(text) {
  return String(text ?? '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '')
    .trim();
}

function paragraphsOf(text) {
  return plain(text)
    .split(/\n{2,}/)
    .map((p) => p.replace(/\n+/g, ' ').trim())
    .filter(Boolean);
}

function sectionsOf(markdown) {
  const sections = {};
  let current = 'المسألة';
  sections[current] = '';
  for (const line of String(markdown ?? '').split('\n')) {
    const heading = /^#{2,3}\s+(.+?)\s*$/.exec(line);
    if (heading) {
      current = heading[1].trim();
      sections[current] = sections[current] ?? '';
      continue;
    }
    sections[current] = `${sections[current] ?? ''}${line}\n`;
  }
  return sections;
}

function sampleNotes(markdown) {
  const notes = [];
  const re = /\*\*شرح:\*\*\s*(.+)/g;
  let match;
  while ((match = re.exec(String(markdown ?? '')))) notes.push(match[1].trim());
  return notes;
}

const VERDICT_KEYS = {
  accepted: 'Accepted',
  wrong_answer: 'Wrong Answer',
  time_limit: 'Time Limit',
  memory_limit: 'Memory Limit',
  runtime_error: 'Runtime Error',
  compilation_error: 'Compilation Error',
  pending: 'Pending',
  internal_error: 'Judging unavailable',
};

export const UNKNOWN_VERDICT = 'Unknown';

/** أي verdict مش معروف مايتقالش عليه "جواب غلط" — الطالب مش غلطان. */
export const verdictKey = (verdict) => VERDICT_KEYS[verdict] ?? UNKNOWN_VERDICT;

const LANGUAGE_LABELS = { cpp: 'C++17', python: 'Python 3', java: 'Java 17' };

/* ============ بنك المسائل ============ */

function problemFromApi(p) {
  const attempts = p.attempts ?? 0;
  return {
    id: p.id,
    slug: p.slug,
    code: p.code || '•',
    title: p.title,
    en: p.title_en || p.slug,
    topic: p.topic,
    difficulty: p.difficulty,
    points: p.points,
    source: p.source || 'تدريب داخلي',
    tags: p.tags?.length ? p.tags : [p.topic],
    solveRate: p.acceptance_rate ?? 0,
    attempts,
    solved: Boolean(p.solved),
  };
}

function problemFromMock(p) {
  return { ...p, slug: p.slug || p.id, en: p.en || p.title_en || p.title };
}

export function problemListFromApi({ list, mine, board }) {
  const items = (list.items ?? []).map(problemFromApi);
  return { items, topics: mockTopics, difficulties: mockDifficulties, stats: statsFrom(mine, board, items) };
}

export function problemListFromMock() {
  const items = mockProblems.map(problemFromMock);
  return {
    items,
    topics: mockTopics,
    difficulties: mockDifficulties,
    stats: {
      solved: items.filter((p) => p.solved).length,
      total: mockProblems.length,
      acceptance: mockUser.acceptance,
      streak: mockUser.streak,
      rank: mockUser.rank,
      rankTotal: mockUser.rankTotal,
    },
  };
}

/** إحصائيات الطالب من تسليماته الفعلية (مفيش أرقام مخترعة). */
export function statsFrom(mine, board, items = []) {
  const subs = mine?.items ?? [];
  const accepted = subs.filter((s) => s.verdict === 'accepted');
  const solvedIds = new Set(accepted.map((s) => s.problem_id));
  return {
    solved: solvedIds.size,
    total: items.length,
    acceptance: subs.length ? Math.round((accepted.length / subs.length) * 100) : 0,
    attempts: subs.length,
    streak: streakFrom(subs),
    rank: board?.me?.rank ?? null,
    rankTotal: board?.me?.total ?? board?.total_users ?? null,
    points: accepted.reduce((sum, s) => sum + (s.points ?? 0), 0),
  };
}

/** عدد الأيام المتتالية اللي فيها تسليم مقبول، لحد النهاردة أو إمبارح. */
export function streakFrom(subs) {
  const days = new Set(
    (subs ?? [])
      .filter((s) => s.verdict === 'accepted')
      .map((s) => new Date(s.created_at).toDateString()),
  );
  if (!days.size) return 0;
  const cursor = new Date();
  if (!days.has(cursor.toDateString())) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(cursor.toDateString())) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/* ============ صفحة حل المسألة ============ */

export function problemFromApiDetail(p) {
  const sections = sectionsOf(p.statement_ar);
  const intro = paragraphsOf(sections['المسألة'] ?? p.statement_ar);
  const notes = sampleNotes(sections['أمثلة'] ?? '');
  const samples = (p.samples ?? []).map((s, i) => ({
    input: s.input,
    output: s.output,
    note: notes[i] ?? '',
  }));

  return {
    id: p.id,
    slug: p.slug,
    code: p.code || '•',
    title: p.title,
    source: p.source || 'تدريب داخلي',
    points: p.points,
    difficulty: p.difficulty,
    topic: p.topic,
    tags: p.tags?.length ? p.tags : [p.topic],
    solveRate: p.acceptance_rate ?? null,
    timeLimitMs: p.time_limit_ms ?? 2000,
    memoryLimitMb: p.memory_limit_mb ?? 256,
    statement: {
      intro,
      ask: null,
      input: p.input_format || plain(sections['المدخلات'] ?? ''),
      output: p.output_format || plain(sections['المخرجات'] ?? ''),
      constraints: p.constraints?.length ? p.constraints : paragraphsOf(sections['القيود'] ?? ''),
      samples,
    },
    // الـ API بيرجّع التلميحات المفتوحة بس (نصها)، مع العدد الكلي والخصم الحالي.
    hints: (p.hints ?? []).map((h) => ({
      level: h.level,
      title: h.title,
      text: h.text,
      penalty: h.penalty_pct ?? 0,
    })),
    hintsTotal: p.hints_total ?? (p.hints ?? []).length,
    hintPenaltyPct: p.hints_penalty_pct ?? 0,
  };
}

function penaltyFromCost(cost) {
  const match = /(\d+)\s*%/.exec(String(cost ?? ''));
  return match ? Number(match[1]) : 0;
}

export function problemFromMockDetail(idOrSlug) {
  // مسألة مش موجودة = null (الصفحة بتوري حالة «مش موجودة»)، مش أول مسألة في
  // البنك — الأول كان بيرجع mockProblems[0] فأي slug غلط بيفتح p1.
  const key = typeof idOrSlug === 'string' ? idOrSlug.trim() : '';
  if (!key) return null;
  const found = mockProblems.find((p) => p.id === key || (p.slug && p.slug === key));
  if (!found) return null;
  return {
    ...problemFromMock(found),
    timeLimitMs: 2000,
    memoryLimitMb: 256,
    statement: {
      intro: paragraphsOf(found.statement.intro),
      ask: found.statement.ask ?? null,
      input: found.statement.input,
      output: found.statement.output,
      constraints: found.statement.constraints ?? [],
      samples: found.statement.samples ?? [],
    },
    hints: (found.statement.hints ?? []).map((h, i) => ({
      level: i + 1,
      title: h.title,
      text: h.text,
      penalty: penaltyFromCost(h.cost),
    })),
    hintsTotal: (found.statement.hints ?? []).length,
    hintPenaltyPct: 0,
  };
}

/* ============ المحاكاة الحية ============ */

export function contestFromApi({ detail, board, feed, myTeamId }) {
  const contest = board?.contest ?? detail?.contest;
  const columns = board?.columns ?? [];
  const apiProblems = detail?.problems ?? [];

  const rows = (board?.rows ?? []).map((row) => ({
    rank: row.rank,
    team: row.team,
    university: row.university || '',
    solved: row.solved,
    penalty: row.penalty,
    me: Boolean(myTeamId && row.team_id === myTeamId),
    cells: Object.fromEntries(
      Object.entries(row.cells ?? {})
        .filter(([, cell]) => cell && cell.status !== 'untried')
        .map(([code, cell]) => [
          code,
          {
            status: cell.status,
            attempts: cell.attempts ?? 0,
            time: cell.status === 'solved' ? cell.display || minutesToClock(cell.time ?? 0) : null,
          },
        ]),
    ),
  }));

  const problemList = columns.map((code) => {
    const meta = apiProblems.find((p) => p.code === code);
    const solvedBy = rows.filter((r) => r.cells[code]?.status === 'solved');
    const first = solvedBy
      .slice()
      .sort((a, b) => String(a.cells[code].time).localeCompare(String(b.cells[code].time)))[0];
    return {
      code,
      title: meta?.title ?? `مسألة ${code}`,
      solvedBy: solvedBy.length,
      first: first ? { team: first.team, time: first.cells[code].time } : null,
    };
  });

  const start = new Date(contest.start_time);
  const end = new Date(contest.end_time);

  return {
    slug: contest.slug,
    id: contest.id,
    name: contest.name,
    startAt: start.toISOString(),
    endAt: end.toISOString(),
    durationMinutes: Math.round((end - start) / 60000),
    freezeAfterMinutes: Math.max(0, Math.round((end - start) / 60000) - (contest.freeze_minutes ?? 0)),
    frozen: Boolean(board?.frozen),
    teams: rows.length,
    problems: columns,
    problemList,
    rows,
    feed: (feed?.items ?? []).map((item) => ({
      time: item.display || minutesToClock(item.minutes ?? 0),
      kind: item.is_first ? 'first' : item.verdict === 'accepted' ? 'ok' : 'bad',
      text:
        item.verdict === 'accepted'
          ? `${item.team} حلّوا المسألة ${item.code}${item.is_first ? ' — أول حل في المسابقة' : ''}`
          : `${item.team} جرّبوا المسألة ${item.code} — محاولة غير صحيحة`,
    })),
  };
}

export function contestFromMock() {
  const start = new Date();
  start.setHours(19, 30, 0, 0);
  const end = new Date(start.getTime() + mockContest.durationMinutes * 60000);
  const first = {};
  mockScoreboard.forEach((row) => {
    Object.entries(row.cells).forEach(([code, cell]) => {
      if (cell.status !== 'solved') return;
      if (!first[code] || cell.time < first[code].time) first[code] = { time: cell.time, team: row.team };
    });
  });
  return {
    slug: mockContest.id,
    id: mockContest.id,
    name: mockContest.name,
    startAt: start.toISOString(),
    endAt: end.toISOString(),
    durationMinutes: mockContest.durationMinutes,
    freezeAfterMinutes: mockContest.freezeAfterMinutes,
    frozen: false,
    teams: mockContest.teams,
    problems: mockContest.problems,
    problemList: mockContest.problemIds.map((pid, i) => {
      const problem = mockProblems.find((p) => p.id === pid);
      const code = mockContest.problems[i];
      return {
        code,
        title: problem?.title ?? `مسألة ${code}`,
        solvedBy: mockScoreboard.filter((r) => r.cells[code]?.status === 'solved').length,
        first: first[code] ?? null,
      };
    }),
    rows: mockScoreboard.map((row) => ({ ...row, me: Boolean(row.me) })),
    feed: mockFeed,
  };
}

/* ============ لوحة المدرب ============ */

function alertsFrom(members, topics) {
  const alerts = [];

  const stopped = members.filter((m) => m.status === 'stopped');
  stopped.slice(0, 1).forEach((m) => {
    alerts.push({
      level: 'danger',
      title: `${m.name} وقف تدريب ${m.idleDays} يوم`,
      text: `آخر تسليم كان ${m.lastActive}. متوسط الفريق ${Math.round(
        members.reduce((sum, x) => sum + x.solved, 0) / Math.max(members.length, 1),
      )} مسألة للعضو — الفرق بقى واضح في ترتيب الفريق.`,
      action: 'ابعت تنبيه',
    });
  });

  const weakest = topics
    .map((topic) => ({
      topic,
      avg: Math.round(members.reduce((sum, m) => sum + (m.mastery[topic] ?? 0), 0) / Math.max(members.length, 1)),
    }))
    .sort((a, b) => a.avg - b.avg)[0];

  if (weakest && weakest.avg < 60) {
    const below = members.filter((m) => (m.mastery[weakest.topic] ?? 0) < 60).length;
    alerts.push({
      level: 'warn',
      title: `${weakest.topic} أضعف موضوع في الفريق`,
      text: `متوسط الإتقان في ${weakest.topic} عند ${weakest.avg}%، و${below} من ${members.length} أعضاء تحت 60%.`,
      action: 'افتح مسار تدريب',
    });
  }

  const idle = members.filter((m) => m.status === 'idle');
  idle.slice(0, 1).forEach((m) => {
    alerts.push({
      level: 'warn',
      title: `${m.name} قلّ نشاطه`,
      text: `آخر تسليم ${m.lastActive}، و${m.solved} مسألة محلولة إجمالًا. محتاج جلسة مراجعة قبل المحاكاة الجاية.`,
      action: 'حدد جلسة',
    });
  });

  return alerts.slice(0, 3);
}

export function teamFromApi(data) {
  const members = (data.members ?? []).map((m) => {
    const idleDays = m.last_active_at
      ? Math.round((Date.now() - new Date(m.last_active_at).getTime()) / 86400000)
      : null;
    return {
      id: m.id,
      name: m.name,
      initials: initials(m.name),
      solved: m.solved ?? 0,
      acceptance: m.acceptance ?? 0,
      lastActive: sinceLabel(m.last_active_at),
      idleDays: idleDays ?? 0,
      status: m.status ?? 'active',
      trend: (m.daily ?? []).slice(-7),
      timeline: m.timeline ?? [],
      mastery: m.mastery ?? {},
    };
  });

  const topics = data.topics?.length ? data.topics : mockCoachTopics;
  const totalSolved = members.reduce((sum, m) => sum + m.solved, 0);

  return {
    team: {
      id: data.team?.id,
      name: data.team?.name ?? 'فريقك',
      university: data.team?.university ?? '',
      coach: data.team?.coach_name ?? '—',
      members: members.length,
      rank: data.totals?.rank ?? null,
      rankTotal: data.totals?.rank_total ?? null,
    },
    members,
    topics,
    topicStats: (data.topic_stats ?? []).map((tp) => ({
      topic: tp.topic,
      attempts: tp.attempts ?? 0,
      accepted: tp.accepted ?? 0,
      mastery: tp.mastery ?? 0,
      membersAttempted: tp.members_attempted ?? 0,
      membersUnder60: tp.members_under_60 ?? 0,
    })),
    mastery: Object.fromEntries(members.map((m) => [m.id, topics.map((t) => m.mastery[t] ?? 0)])),
    alerts: alertsFrom(members, topics),
    weeklyActivity: data.weekly_activity?.length ? data.weekly_activity : mockWeekly,
    stats: {
      active: members.filter((m) => m.status === 'active').length,
      totalSolved,
      avgAcceptance: members.length
        ? Math.round(members.reduce((sum, m) => sum + m.acceptance, 0) / members.length)
        : 0,
      weekTotal: (data.weekly_activity ?? []).reduce((sum, d) => sum + d.solved, 0),
    },
  };
}

export function teamFromMock() {
  return {
    team: { ...mockTeam },
    members: mockMembers.map((m) => ({ ...m, mastery: {} })),
    topics: mockCoachTopics,
    mastery: mockMastery,
    alerts: mockAlerts,
    weeklyActivity: mockWeekly,
    stats: {
      active: mockMembers.filter((m) => m.status === 'active').length,
      totalSolved: mockMembers.reduce((sum, m) => sum + m.solved, 0),
      avgAcceptance: Math.round(
        mockMembers.reduce((sum, m) => sum + m.acceptance, 0) / mockMembers.length,
      ),
      weekTotal: mockWeekly.reduce((sum, d) => sum + d.solved, 0),
    },
  };
}

/* ============ الملف الشخصي ============ */

function topicProgressFrom(subs, problemById) {
  const byTopic = new Map();
  for (const sub of subs) {
    const problem = problemById.get(sub.problem_id);
    if (!problem) continue;
    const row = byTopic.get(problem.topic) ?? { solved: 0, attempts: 0, acceptedIds: new Set() };
    row.attempts += 1;
    if (sub.verdict === 'accepted') row.acceptedIds.add(sub.problem_id);
    byTopic.set(problem.topic, row);
  }
  return [...byTopic.entries()]
    .map(([topic, row]) => ({
      topic,
      solved: row.acceptedIds.size,
      total: row.attempts,
      value: row.attempts ? Math.round((row.acceptedIds.size / row.attempts) * 100) : 0,
    }))
    .sort((a, b) => b.value - a.value);
}

function activityGridFrom(subs) {
  const days = new Map();
  for (const sub of subs) {
    if (sub.verdict !== 'accepted') continue;
    const key = new Date(sub.created_at).toDateString();
    days.set(key, (days.get(key) ?? 0) + 1);
  }
  const grid = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let week = 19; week >= 0; week -= 1) {
    const row = [];
    for (let day = 6; day >= 0; day -= 1) {
      const date = new Date(today);
      date.setDate(today.getDate() - (week * 7 + day));
      const count = days.get(date.toDateString()) ?? 0;
      row.push(count === 0 ? 0 : Math.min(5, 1 + Math.floor(count / 2)));
    }
    grid.push(row);
  }
  return grid;
}

function achievementsFrom({ solved, streak, firstInContest, dpSolved }) {
  return [
    { title: '100 مسألة', sub: `${solved} مسألة محلولة على المنصة`, icon: 'star', locked: solved < 100 },
    { title: `streak ${streak} يوم`, sub: 'أطول سلسلة تدريب متواصل', icon: 'flame', locked: streak < 3 },
    {
      title: 'أول حل في مسابقة',
      sub: firstInContest ? 'عندك حل مقبول في محاكاة' : 'لسه مفيش حل مقبول في محاكاة',
      icon: 'bolt',
      locked: !firstInContest,
    },
    {
      title: 'DP Master',
      sub: dpSolved >= 50 ? '50 مسألة DP — تم' : `50 مسألة DP — فاضل ${50 - dpSolved}`,
      icon: 'target',
      locked: dpSolved < 50,
    },
  ];
}

export function profileFromApi({ profile, mine, list, board, team }) {
  const subs = mine?.items ?? [];
  const items = (list?.items ?? []).map(problemFromApi);
  const problemById = new Map((list?.items ?? []).map((p) => [p.id, p]));
  const accepted = subs.filter((s) => s.verdict === 'accepted');
  const stats = statsFrom(mine, board, items);

  const weekStart = new Date();
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - 6);
  const weekSubs = subs.filter((s) => new Date(s.created_at) >= weekStart);
  const weekSolved = new Set(
    weekSubs.filter((s) => s.verdict === 'accepted').map((s) => s.problem_id),
  ).size;
  const todayKey = new Date().toDateString();
  const todaySubs = subs.filter((s) => new Date(s.created_at).toDateString() === todayKey).length;

  const runtimes = accepted.map((s) => s.runtime_ms).filter((v) => Number.isFinite(v));
  const avgRuntime = runtimes.length
    ? Math.round(runtimes.reduce((sum, v) => sum + v, 0) / runtimes.length)
    : null;

  const solvedProblems = items
    .filter((p) => stats.solved && accepted.some((s) => s.problem_id === p.id))
    .slice(0, 6);

  return {
    user: {
      name: profile?.name ?? 'مستخدم',
      initials: initials(profile?.name),
      university: profile?.university || '—',
      faculty: profile?.faculty || '',
      team: team?.team?.name || 'من غير فريق',
      joined: profile?.created_at ? whenLabel(profile.created_at) : '—',
      role: profile?.role === 'coach' ? 'مدرب' : 'طالب',
    },
    stats: {
      solved: stats.solved,
      rank: stats.rank,
      rankTotal: stats.rankTotal,
      streak: stats.streak,
      acceptance: stats.acceptance,
      attempts: stats.attempts,
      weekSolved,
      points: stats.points,
      avgRuntime,
    },
    topicProgress: topicProgressFrom(subs, problemById),
    activityGrid: activityGridFrom(subs),
    achievements: achievementsFrom({
      solved: stats.solved,
      streak: stats.streak,
      firstInContest: accepted.some((s) => s.contest_id),
      dpSolved: accepted.filter((s) => problemById.get(s.problem_id)?.topic === 'DP').length,
    }),
    weeklyPlan: [
      {
        title: 'حل 15 مسألة هذا الأسبوع',
        done: `${weekSolved}/15`,
        value: Math.min(100, Math.round((weekSolved / 15) * 100)),
      },
      {
        title: 'نسبة قبول 70% أو أكتر',
        done: `${stats.acceptance}%`,
        value: Math.min(100, stats.acceptance),
      },
      { title: 'تسليم واحد النهاردة', done: `${todaySubs}/1`, value: todaySubs > 0 ? 100 : 0 },
    ],
    recentSubmissions: subs.slice(0, 5).map((s) => ({
      problem: problemById.get(s.problem_id)?.title ?? 'مسألة',
      verdict: verdictKey(s.verdict),
      time: Number.isFinite(s.runtime_ms) ? `${(s.runtime_ms / 1000).toFixed(2)}s` : '—',
      lang: LANGUAGE_LABELS[s.language] ?? s.language,
      when: whenLabel(s.created_at),
      points: s.points ?? 0,
    })),
    solvedProblems,
  };
}

export function profileFromMock() {
  return {
    user: {
      name: mockUser.name,
      initials: mockUser.initials,
      university: mockUser.university,
      faculty: mockUser.faculty,
      team: mockUser.team,
      joined: mockUser.joined,
      role: 'طالب',
    },
    stats: {
      solved: mockUser.solved,
      rank: mockUser.rank,
      rankTotal: mockUser.rankTotal,
      streak: mockUser.streak,
      acceptance: mockUser.acceptance,
      attempts: 209,
      weekSolved: 14,
      points: mockUser.points,
      avgRuntime: 640,
    },
    topicProgress: mockTopicProgress,
    activityGrid: mockGrid,
    achievements: mockAchievements,
    weeklyPlan: mockPlan,
    recentSubmissions: mockRecent,
    solvedProblems: mockProblems.filter((p) => p.solved).slice(0, 6).map(problemFromMock),
  };
}

export { AR_DAYS };
