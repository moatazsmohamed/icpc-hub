/**
 * تحليل بعد المسابقة (Team Post-Mortem): من نتيجة جولة حقيقية لخلاصة عملية.
 *
 * الفكرة: بعد المسابقة الفريق عنده أرقام بس — محلول، جزاء، ومحاولات. التحليل
 * هنا بيحوّل الأرقام لكلام: نواحي القوة، والمواضيع اللي ناقصة، ومسائل تذاكروها
 * بعدين. كل الحساب من التسليمات الحقيقية؛ مفيش أي رقم بيتولّد من عندنا.
 *
 * بيشتغل على مصدرين: مسابقة (من /api/contests/:slug + تسليماتك) أو جولة
 * «محاكاة تدريبية» محفوظة في المتصفح — الاتنين بيتحوّلوا لنفس شكل الجلسة
 * اللي scorePractice بيفهمه.
 */
import { scorePractice } from './practice.js';

/** مسابقة → جلسة بنفس شكل جولة المحاكاة، عشان نفس الحساب يشتغل على الاتنين. */
export function sessionFromContest(contest) {
  if (!contest || !Array.isArray(contest.problems) || contest.problems.length === 0) return null;
  const startedAt = Date.parse(String(contest.start_time ?? ''));
  const endsAt = Date.parse(String(contest.end_time ?? ''));
  if (!Number.isFinite(startedAt) || !Number.isFinite(endsAt) || endsAt <= startedAt) return null;
  return {
    id: `contest-${contest.slug ?? contest.id}`,
    mode: 'contest',
    startedAt,
    endsAt,
    durationMinutes: Math.round((endsAt - startedAt) / 60000),
    problems: contest.problems.map((problem, index) => ({
      id: problem.id,
      slug: problem.slug ?? null,
      title: problem.title ?? '',
      difficulty: problem.difficulty ?? null,
      topic: problem.topic ?? null,
      code: problem.code ?? String(index + 1),
    })),
    finishedAt: null,
  };
}

/** تجميع صفوف النتيجة لكل موضوع (محلول / إجمالي). */
export function breakdownOf(rows = []) {
  const map = new Map();
  for (const row of rows) {
    const name = row?.topic ?? '—';
    const entry = map.get(name) ?? { key: name, total: 0, solved: 0, attempted: 0 };
    entry.total += 1;
    if (row.status === 'solved') entry.solved += 1;
    else if (row.status === 'attempted') entry.attempted += 1;
    map.set(name, entry);
  }
  return { byTopic: [...map.values()].sort((a, b) => b.total - a.total || String(a.key).localeCompare(String(b.key))) };
}

/** المواضيع اللي محتاجة شغل، الأضعف الأول. */
export function focusTopics(breakdown, limit = 3) {
  const rows = (breakdown?.byTopic ?? []).filter((row) => row.total > 0 && row.solved < row.total);
  return rows
    .map((row) => ({ ...row, ratio: row.total ? row.solved / row.total : 0 }))
    .sort((a, b) => a.ratio - b.ratio || b.total - a.total || String(a.key).localeCompare(String(b.key)))
    .slice(0, limit);
}

/**
 * خلاصة التحليل: أرقام + مواضيع تركيز + نصايح مبنية على الحالة نفسها.
 * كل النصايح مربوطة برقم حقيقي (مفيش نصايح عامة).
 */
export function postMortem({ session, submissions = [] } = {}) {
  const score = scorePractice({ session, submissions });
  // الموضوع جاي من المسألة نفسها: scorePractice بيرجّع صفوف النتيجة بس،
  // فبنكمّل الموضوع من مسائل الجولة عشان التحليل بالمواضيع يشتغل.
  const topicById = new Map((session?.problems ?? []).map((p) => [p.id, p.topic ?? null]));
  for (const row of score.rows) {
    if (!row.topic) row.topic = topicById.get(row.id) ?? null;
  }
  const breakdown = breakdownOf(score.rows);
  const solvedRows = score.rows.filter((row) => row.status === 'solved');
  const attemptedRows = score.rows.filter((row) => row.status === 'attempted');
  const untriedRows = score.rows.filter((row) => row.status === 'untried');

  const slowest = solvedRows
    .slice()
    .sort((a, b) => (b.solveMinutes ?? 0) - (a.solveMinutes ?? 0))[0] ?? null;
  const retried = solvedRows
    .filter((row) => row.attempts > 1)
    .sort((a, b) => b.attempts - a.attempts)[0] ?? null;

  const signals = [];
  if (score.total > 0 && score.solved === score.total) signals.push({ key: 'all-solved' });
  if (untriedRows.length > 0) signals.push({ key: 'untried', count: untriedRows.length });
  if (attemptedRows.length > 0) signals.push({ key: 'attempted', count: attemptedRows.length });
  if (retried) signals.push({ key: 'retried', code: retried.code, attempts: retried.attempts });
  if (slowest) signals.push({ key: 'slowest', code: slowest.code, minutes: slowest.solveMinutes });

  return {
    score,
    breakdown,
    focus: focusTopics(breakdown),
    solvedRows,
    attemptedRows,
    untriedRows,
    signals,
    percent: score.total ? Math.round((score.solved / score.total) * 100) : 0,
  };
}
