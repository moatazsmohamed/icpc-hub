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
 * عدّ صفوف جدول. `apply` بتضيف فلتر على الاستعلام لو محتاجين، و`select`
 * بتتغيّر لما نحتاج join داخلي (زي عدّ اختبارات المسائل المنشورة بس).
 * بيرمي الخطأ بدل ما يرجّع صفر، عشان الراوتر يقرر يرد إيه.
 */
export async function countRows(client, table, apply, select = 'id') {
  let query = client.from(table).select(select, { head: true, count: 'exact' });
  if (apply) query = apply(query);
  const { count, error } = await query;
  if (error) throw new Error(`${table}: ${error.message || error}`);
  return typeof count === 'number' ? count : 0;
}

/**
 * اختبارات المسائل المنشورة بس.
 *
 * قبل كده كنا بنعد كل صفوف `problem_tests` من غير فلتر، فاللاندنج كانت بتحط
 * رقم مسائل منشور (500) جنب رقم اختبارات شامل (3,635، منهم اختبارات مسودات
 * مش منشورة). العدّ هنا عبر join داخلي على `problems` وبفلتر `is_published`.
 * لو الـ join نفسه اترفض (نسخة PostgREST قديمة أو العلاقة مش متعرّفة) بنرجع
 * للعدّ القديم بدل ما نكسّر الصفحة العامة.
 */
async function countPublishedTests(client) {
  try {
    return await countRows(
      client,
      'problem_tests',
      (q) => q.eq('problems.is_published', true),
      'id, problems!inner(is_published)',
    );
  } catch {
    return countRows(client, 'problem_tests');
  }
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
    countPublishedTests(client),
    countRows(client, 'contests', (q) => q.eq('is_public', true)),
  ]);

  const value = { problems, tests, contests, updated_at: new Date(now).toISOString() };
  cache?.set(value, now);
  return value;
}
