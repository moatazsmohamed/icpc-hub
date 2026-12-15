/**
 * الترتيب — دوال نقية (بدون I/O) عشان تتختبر لوحدها.
 *
 * المقياس: عدد المسائل المختلفة اللي ليها تسليم مقبول. مش عدد التسليمات،
 * ومش النقاط — عشان حل مسألة مرتين ما يرفعش الترتيب.
 */

/** ترتيب الطلاب: بيرجع ترتيب المستخدم الحالي + أول N. */
export function userLeaderboard(submissions, { totalUsers = 0, userId = null, top = 10 } = {}) {
  const solvedByUser = new Map();
  for (const sub of submissions ?? []) {
    if (sub.verdict !== 'accepted') continue;
    const set = solvedByUser.get(sub.user_id) ?? new Set();
    set.add(sub.problem_id);
    solvedByUser.set(sub.user_id, set);
  }

  const rows = [...solvedByUser.entries()]
    .map(([user_id, problems]) => ({ user_id, solved: problems.size }))
    .sort((a, b) => b.solved - a.solved || String(a.user_id).localeCompare(String(b.user_id)));

  const index = userId ? rows.findIndex((row) => row.user_id === userId) : -1;

  return {
    total_users: totalUsers || rows.length,
    me: {
      rank: index >= 0 ? index + 1 : null,
      solved: index >= 0 ? rows[index].solved : 0,
      total: totalUsers || rows.length,
    },
    top: rows.slice(0, top).map((row, i) => ({ rank: i + 1, user_id: row.user_id, solved: row.solved })),
  };
}

/** ترتيب الفرق: كل فريق بعدد المسائل المختلفة اللي حلّها أعضاؤه. */
export function teamLeaderboard({ submissions = [], members = [], teams = [], teamId = null }) {
  const userTeam = new Map();
  for (const member of members) userTeam.set(member.user_id, member.team_id);

  const solvedByTeam = new Map(teams.map((team) => [team.id, new Set()]));
  for (const sub of submissions) {
    if (sub.verdict !== 'accepted') continue;
    const id = userTeam.get(sub.user_id);
    if (!id || !solvedByTeam.has(id)) continue;
    solvedByTeam.get(id).add(sub.problem_id);
  }

  const rows = [...solvedByTeam.entries()]
    .map(([id, problems]) => ({ team_id: id, solved: problems.size }))
    .sort((a, b) => b.solved - a.solved || String(a.team_id).localeCompare(String(b.team_id)));

  const index = teamId ? rows.findIndex((row) => row.team_id === teamId) : -1;

  return {
    rank: index >= 0 ? index + 1 : null,
    rank_total: rows.length,
    solved: index >= 0 ? rows[index].solved : 0,
  };
}

/* ============================ الترتيب العام ============================ */

/**
 * الترتيب العام (public) — أي حد يقدر يشوفه من غير تسجيل دخول.
 *
 * المقياس: مجموع نقاط المسائل المختلفة اللي ليها تسليم مقبول. النقاط دي
 * بتفرّق بين مسألة سهلة ومسألة صعبة، فحل 20 مسألة سهلة مش زي حل 20 مسألة
 * صعبة. كل مسألة بتتحسب مرة واحدة بس مهما اتحلت كام مرة.
 *
 * التعادل بيتحل بالترتيب ده عشان الجدول يبقى ثابت ومفهوم:
 *   عدد مسائل Hard، بعدين Medium، بعدين عدد المسائل، وبعدين الـ handle أبجديًا.
 */
export const BOARD_PERIODS = ['all', 'week'];
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** نقاط المسألة: بنستخدم عمود points، ولو مش موجود نرجع لتقدير حسب الصعوبة. */
export function problemPoints(problem) {
  const points = Number(problem?.points);
  if (Number.isFinite(points) && points > 0) return points;
  const fallback = { Easy: 100, Medium: 200, Hard: 400 };
  return fallback[problem?.difficulty] ?? 100;
}

/**
 * صفوف الترتيب قبل ترقيمها. بيرجع لكل مستخدم: النقاط، عدد المسائل، وتوزيعها
 * على الصعوبات، وآخر وقت حل. الترتيب هنا نهائي (comparator واحد).
 */
export function publicBoardRows({ accepted = [], problems = [], users = [], period = 'all', now = Date.now() } = {}) {
  const problemsById = new Map(problems.map((p) => [p.id, p]));
  const usersById = new Map(users.map((u) => [u.id, u]));
  const cutoff = period === 'week' ? now - WEEK_MS : null;

  const solvedByUser = new Map();
  for (const row of accepted) {
    if (row.verdict && row.verdict !== 'accepted') continue;
    const when = row.judged_at ? Date.parse(row.judged_at) : NaN;
    if (cutoff !== null && !(Number.isFinite(when) && when >= cutoff)) continue;
    const problem = problemsById.get(row.problem_id);
    if (!problem) continue;

    const entry = solvedByUser.get(row.user_id) ?? { problems: new Map(), last: 0 };
    if (!entry.problems.has(row.problem_id)) entry.problems.set(row.problem_id, problem);
    if (Number.isFinite(when) && when > entry.last) entry.last = when;
    solvedByUser.set(row.user_id, entry);
  }

  const rows = [];
  for (const [userId, entry] of solvedByUser) {
    const user = usersById.get(userId);
    // مفيش بروفايل عام = مفيش صف في الجدول (مش بنعرض معرّفات مجهولة).
    if (!user) continue;
    let score = 0;
    const byDifficulty = { Easy: 0, Medium: 0, Hard: 0 };
    for (const problem of entry.problems.values()) {
      score += problemPoints(problem);
      const difficulty = problem.difficulty;
      if (difficulty in byDifficulty) byDifficulty[difficulty] += 1;
    }
    rows.push({
      user_id: userId,
      handle: user.handle || null,
      name: user.name || user.handle || 'طالب',
      solved: entry.problems.size,
      score,
      easy: byDifficulty.Easy,
      medium: byDifficulty.Medium,
      hard: byDifficulty.Hard,
      last_accepted_at: entry.last ? new Date(entry.last).toISOString() : null,
    });
  }

  rows.sort(
    (a, b) =>
      b.score - a.score ||
      b.hard - a.hard ||
      b.medium - a.medium ||
      b.solved - a.solved ||
      String(a.handle || a.user_id).localeCompare(String(b.handle || b.user_id)),
  );
  return rows;
}

/** ترقيم الصفوف: التعادل التام بياخد نفس المركز، واللي بعده بياخد مركزه الحقيقي. */
export function rankRows(rows) {
  let previous = null;
  return rows.map((row, index) => {
    const same =
      previous &&
      previous.score === row.score &&
      previous.hard === row.hard &&
      previous.medium === row.medium &&
      previous.solved === row.solved;
    const rank = same ? previous.rank : index + 1;
    const ranked = { ...row, rank };
    previous = ranked;
    return ranked;
  });
}

/** ملخص بروفايل عام: نفس أرقام الجدول + المركز + آخر التسليمات المقبولة. */
export function profileSummary({ user, boardRows = [], recent = [] } = {}) {
  const ranked = rankRows(boardRows);
  const mine = ranked.find((row) => row.user_id === user?.id) ?? null;
  return {
    user: {
      id: user?.id ?? null,
      handle: user?.handle ?? null,
      name: user?.name ?? user?.handle ?? 'طالب',
      university: user?.university ?? null,
      faculty: user?.faculty ?? null,
      joined_at: user?.created_at ?? null,
    },
    rank: mine?.rank ?? null,
    total_ranked: ranked.length,
    solved: mine?.solved ?? 0,
    score: mine?.score ?? 0,
    easy: mine?.easy ?? 0,
    medium: mine?.medium ?? 0,
    hard: mine?.hard ?? 0,
    recent,
  };
}

/**
 * اختيار الصف المطابق للـ handle بالظبط (بدون حساسية لحالة الحروف).
 *
 * ليه؟ البحث في `/api/users/:handle` بيمشي بـ `ilike`، و`_` عند Postgres
 * معناها "أي محرف واحد". يعني طلب `/api/users/mtz_student_` كان بيطابق
 * `mtz_student1` (بروفايل حد تاني)، ولو أكتر من صف طابق، `maybeSingle()`
 * بيرمي خطأ → 500 + حدث Sentry، من مسار عام من غير تسجيل دخول.
 * القاعدة: بنقبل الصف اللي الـhandle بتاعه يساوي المطلوب بالظبط، وأي تطابق
 * بالـwildcard بس بيترجع null (يعني 404 زي أي handle مش موجود).
 */
export function pickHandleMatch(rows, handle) {
  const want = String(handle ?? '').trim().toLowerCase();
  if (!want) return null;
  const list = Array.isArray(rows) ? rows : [];
  return list.find((row) => String(row?.handle ?? '').toLowerCase() === want) ?? null;
}
