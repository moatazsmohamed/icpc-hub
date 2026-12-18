/**
 * سطر ملخص سجل التسليمات.
 *
 * الصفحة بتجيب آخر ١٠٠ تسليم بس (سقف الـAPI)، وكانت بتكتب «{n} تسليم —
 * {a} مقبول ({p}%)» كأن ده السجل كله. طالب عنده ٢٣٤ تسليم كان بيشوف «١٠٠
 * تسليم»، ونسبة القبول محسوبة على آخر ١٠٠ بس — رقم معقول ومحدش بيدوّر وراه.
 *
 * السيرفر بيرجّع `total` مع الصفحة، فبنستخدمه للعدد، وبنقول صريح إن النسبة
 * على اللي محمّل.
 */
export function historyHeader({ shown = 0, accepted = 0, total = null } = {}) {
  const shownCount = Math.max(0, Number(shown) || 0);
  const acceptedCount = Math.min(Math.max(0, Number(accepted) || 0), shownCount);
  const known = Number.isFinite(total) && Number(total) >= shownCount ? Number(total) : null;
  return {
    total: known ?? shownCount,
    shown: shownCount,
    accepted: acceptedCount,
    truncated: known !== null && known > shownCount,
    acceptance: shownCount ? Math.round((acceptedCount / shownCount) * 100) : 0,
  };
}
