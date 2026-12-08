/**
 * أرقام الصفحة العامة — مسائل منشورة، اختبارات، مسابقات عامة.
 *
 * الصفحة الرئيسية بتوري الأرقام دي حقيقية من الداتابيز مش مكتوبة في الكود.
 * العدّاد بيتحسب هنا (مش في الراوتر) عشان يتختبر من غير سيرفر، وبيتخزن
 * دقيقة واحدة: صفحة عامة بيزورها ناس كتير ما ينفعش كل زيارة تعمل تلات
 * استعلامات على الداتابيز.
 */

export const STATS_TTL_MS = 60_000;

/** كاش بسيط في الذاكرة — دقيقة واحدة لكل نسخة من السيرفر. */
export function createStatsCache(ttlMs = STATS_TTL_MS) {
  let entry = null;
  return {
    get(now) {
      if (entry && now - entry.at < ttlMs) return entry.value;
      return null;
    },
    set(value, now) {
      entry = { value, at: now };
    },
  };
}

/**
 * عدّ صفوف جدول. `apply` بتضيف فلتر على الاستعلام لو محتاجين.
 * بيرمي الخطأ بدل ما يرجّع صفر، عشان الراوتر يقرر يرد إيه.
 */
export async function countRows(client, table, apply) {
  let query = client.from(table).select('id', { head: true, count: 'exact' });
  if (apply) query = apply(query);
  const { count, error } = await query;
  if (error) throw new Error(`${table}: ${error.message || error}`);
  return typeof count === 'number' ? count : 0;
}

/**
 * بيرجّع `{ problems, tests, contests, updated_at }`.
 * المسائل المنشورة بس، والمسابقات العامة بس — نفس اللي الزائر يقدر يشوفه.
 */
export async function loadStats({ client, now = Date.now(), cache = null } = {}) {
  const cached = cache?.get(now);
  if (cached) return cached;

  const [problems, tests, contests] = await Promise.all([
    countRows(client, 'problems', (q) => q.eq('is_published', true)),
    countRows(client, 'problem_tests'),
    countRows(client, 'contests', (q) => q.eq('is_public', true)),
  ]);

  const value = { problems, tests, contests, updated_at: new Date(now).toISOString() };
  cache?.set(value, now);
  return value;
}
