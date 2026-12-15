/**
 * مسار التعلّم: تحويل رد `/api/graph/path` لشكل الصفحة.
 *
 * السيرفر بيرجّع لكل موضوع: عدد المسائل، وعدد اللي حليته، ونسبة الإنجاز،
 * وأضعف موضوع وأقوى موضوع، و٣ مسائل مقترحة من أضعف موضوع. هنا بنرتّب
 * ونحسب النِسب ونحمي الصفحة من رد ناقص أو أرقام مش أرقام.
 */

export function percentOf(solved, total) {
  const t = Number(total);
  const s = Number(solved);
  if (!Number.isFinite(t) || t <= 0) return 0;
  if (!Number.isFinite(s) || s <= 0) return 0;
  return Math.min(100, Math.round((Math.min(s, t) / t) * 100));
}

export function normalisePath(data) {
  const solved = Math.max(0, Number(data?.solved) || 0);
  const total = Math.max(0, Number(data?.total) || 0);

  const topics = (Array.isArray(data?.topics) ? data.topics : [])
    .filter((row) => row && typeof row.topic === 'string' && row.topic.trim())
    .map((row) => {
      const topicTotal = Math.max(0, Number(row.total) || 0);
      const topicSolved = Math.max(0, Number(row.solvedCount) || 0);
      return {
        topic: row.topic,
        total: topicTotal,
        solved: topicSolved,
        percent: percentOf(topicSolved, topicTotal),
      };
    })
    // الأضعف الأول: أقل نسبة إنجاز، وبعدها الموضوع الأكبر (فرصة أكبر للتحسين).
    .sort((a, b) => a.percent - b.percent || b.total - a.total || a.topic.localeCompare(b.topic));

  const next = (Array.isArray(data?.next) ? data.next : []).filter(
    (item) => item && (item.slug || item.id) && item.title,
  );

  return {
    solved,
    total,
    percent: percentOf(solved, total),
    topics,
    next,
    weakestTopic: data?.weakestTopic ?? topics[0]?.topic ?? null,
    strongestTopic: data?.strongestTopic ?? topics[topics.length - 1]?.topic ?? null,
  };
}

/** حالة الموضوع: خلص، بدأ، أو لسه. */
export function topicStatus(row) {
  if (!row || !row.total) return 'empty';
  if (row.solved >= row.total) return 'done';
  if (row.solved > 0) return 'started';
  return 'empty';
}
