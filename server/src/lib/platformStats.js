/**
 * أرقام المنصة الحية — صفحة واحدة بتتكلم عن نفسها.
 *
 * الأرقام دي كلها من الداتابيز مباشرة: عدد المسائل المنشورة، الاختبارات،
 * عدد الحلول المقبولة، عدد المتسابقين اللي حلّوا حاجة، متوسط زمن التصحيح،
 * ومتوسط زمن تشغيل الحل. مفيش رقم مكتوب في الكود.
 *
 * الكاش دقيقة واحدة (زي أرقام اللاندنج): الصفحة عامة والزوار كتير، ومفيش
 * معنى إن كل زيارة تعمل ست استعلامات على الداتابيز.
 *
 * ملاحظة على "متوسط زمن التصحيح": بيتحسب من الفرق بين `created_at` و
 * `judged_at` لآخر ٥٠٠ تسليم اتحكم عليهم. ده زمن الطابور + التشغيل الحقيقي
 * اللي الطالب حسّه، مش زمن CPU.
 */

import { countRows, createStatsCache } from './stats.js';

export const PLATFORM_TTL_MS = 60_000;
/** أقصى عدد صفوف بنقراها لحسابات المتوسطات — الصفحة عامة، مينفعش نسحب الجدول كله. */
export const SAMPLE_LIMIT = 500;

export function createPlatformCache(ttlMs = PLATFORM_TTL_MS) {
  return createStatsCache(ttlMs);
}

/** متوسط (وبيان) أزمنة التصحيح بالثواني من صفوف فيها created_at/judged_at. */
export function judgeLatency(rows = []) {
  const values = [];
  for (const row of rows ?? []) {
    const created = Date.parse(String(row?.created_at ?? ''));
    const judged = Date.parse(String(row?.judged_at ?? ''));
    if (!Number.isFinite(created) || !Number.isFinite(judged) || judged < created) continue;
    values.push((judged - created) / 1000);
  }
  if (values.length === 0) return { samples: 0, average_seconds: null, median_seconds: null };
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return {
    samples: values.length,
    average_seconds: Math.round((values.reduce((sum, v) => sum + v, 0) / values.length) * 10) / 10,
    median_seconds: Math.round((sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10,
  };
}

/** متوسط زمن تشغيل الحل المقبول (مللي ثانية) — أرقام المحرك نفسها. */
export function runtimeAverage(rows = []) {
  const values = (rows ?? [])
    .map((row) => row?.runtime_ms)
    // Number(null) = 0، فبنستبعد الفاضي صريح بدل ما يتحسب صفر ويشد المتوسط لتحت
    .filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0);
  if (values.length === 0) return null;
  return Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);
}

/** تجميع الأرقام في شكل واحد — دالة نقية عشان تتختبر من غير سيرفر. */
export function summarizeNumbers({
  problems = 0,
  tests = 0,
  contests = 0,
  users = 0,
  submissions = 0,
  accepted = 0,
  solvers = 0,
  solversCapped = false,
  judgeRows = [],
  acceptedRows = [],
  now = Date.now(),
} = {}) {
  const latency = judgeLatency(judgeRows);
  const solvedRows = acceptedRows.filter((row) => row?.verdict === undefined || row.verdict === 'accepted');
  return {
    problems,
    tests,
    contests,
    users,
    submissions,
    accepted,
    solvers,
    solvers_capped: solversCapped,
    acceptance_rate: submissions > 0 ? Math.round((accepted / submissions) * 1000) / 10 : null,
    avg_judge_seconds: latency.average_seconds,
    median_judge_seconds: latency.median_seconds,
    judge_samples: latency.samples,
    avg_runtime_ms: runtimeAverage(solvedRows),
    updated_at: new Date(now).toISOString(),
  };
}

/** عدّ المسائل المنشورة + اختباراتها (نفس منطق أرقام اللاندنج). */
async function countPublishedTests(client) {
  try {
    return await countRows(client, 'problem_tests', (q) => q.eq('problems.is_published', true), 'id, problems!inner(is_published)');
  } catch {
    return countRows(client, 'problem_tests');
  }
}

/**
 * الأرقام كلها من الداتابيز. أي استعلام بيفشل بيرمي — الراوتر هو اللي
 * بيقرر يرد 503 بدل ما الصفحة تقول رقم غلط.
 */
export async function loadPlatformNumbers({ client, now = Date.now(), cache = null } = {}) {
  const cached = cache?.get(now);
  if (cached) return cached;

  const [problems, tests, contests, users, submissions, accepted, judgeSample, acceptedSample] = await Promise.all([
    countRows(client, 'problems', (q) => q.eq('is_published', true)),
    countPublishedTests(client),
    countRows(client, 'contests', (q) => q.eq('is_public', true)),
    countRows(client, 'users'),
    countRows(client, 'submissions'),
    countRows(client, 'submissions', (q) => q.eq('verdict', 'accepted')),
    client
      .from('submissions')
      .select('created_at, judged_at, runtime_ms, verdict')
      .not('judged_at', 'is', null)
      .order('created_at', { ascending: false })
      .limit(SAMPLE_LIMIT)
      .then(({ data, error }) => {
        if (error) throw new Error(`judged submissions: ${error.message || error}`);
        return data ?? [];
      }),
    client
      .from('submissions')
      .select('user_id, runtime_ms, verdict')
      .eq('verdict', 'accepted')
      .limit(5000)
      .then(({ data, error }) => {
        if (error) throw new Error(`accepted submissions: ${error.message || error}`);
        return data ?? [];
      }),
  ]);

  const solvers = new Set((acceptedSample ?? []).map((row) => row.user_id).filter(Boolean)).size;
  const value = summarizeNumbers({
    problems,
    tests,
    contests,
    users,
    submissions,
    accepted,
    solvers,
    solversCapped: (acceptedSample ?? []).length >= 5000,
    judgeRows: judgeSample,
    acceptedRows: acceptedSample,
    now,
  });

  cache?.set(value, now);
  return value;
}
