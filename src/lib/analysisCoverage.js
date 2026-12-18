/**
 * التحليل بعد المسابقة بيتبني على آخر ١٠٠ تسليم (سقف الـAPI).
 *
 * في مسابقة ٥ ساعات طالب بيسلّم كتير، ومحاولات قديمة (بداية المسابقة) ممكن
 * تكون برّه النافذة، فالتحليل يطلع ناقص من غير ما يقول. الدالة دي بتقول
 * الشاشة تغطي إيه بالظبط عشان تعرض سطر يوضّح النافذة بدل ما تسيب الطالب
 * يحسب التحليل كامل.
 */
export function analysisCoverage({ shown = 0, total = null } = {}) {
  const shownCount = Math.max(0, Number(shown) || 0);
  const known = Number.isFinite(total) && Number(total) >= shownCount ? Number(total) : null;
  return {
    shown: shownCount,
    total: known,
    truncated: known !== null && known > shownCount,
  };
}
