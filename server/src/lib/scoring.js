/**
 * حساب نقاط المسألة بعد خصم التلميحات — دالة نقية عشان تتختبر لوحدها.
 *
 * القاعدة (زي ما هي في الواجهة): التلميحات بتتفتح بترتيبها، وكل تلميح ليه
 * نسبة خصم. العميل بيبعت **رقم آخر تلميح وصله** (hint_level)، مش النقاط —
 * النقاط بتتحسب هنا في السيرفر بس، عشان محدش يقدر يبعت "نقاطي 300" في الـ body.
 *
 * الخصم بيتجمع (مش بيتضاعف) وبيتقص عند 100%، فمستحيل النقاط تبقى سالبة.
 */

export const MAX_HINT_LEVEL = 5;

export function clampHintLevel(value) {
  const level = Number(value);
  if (!Number.isFinite(level)) return 0;
  return Math.max(0, Math.min(MAX_HINT_LEVEL, Math.trunc(level)));
}

/**
 * @param {number} basePoints نقاط المسألة الأصلية
 * @param {Array<{level:number, penalty_pct:number}>} hints تلميحات المسألة
 * @param {number} hintLevel أعلى تلميح اتفتح (0 = مفيش)
 * @returns {{points:number, penaltyPct:number}}
 */
export function applyHintPenalty(basePoints, hints, hintLevel) {
  const base = Number.isFinite(basePoints) ? basePoints : 0;
  const level = clampHintLevel(hintLevel);
  if (!level) return { points: base, penaltyPct: 0 };

  const penaltyPct = Math.min(
    100,
    (hints ?? [])
      .filter((hint) => Number(hint.level) <= level)
      .reduce((sum, hint) => sum + Math.max(0, Math.min(100, Number(hint.penalty_pct) || 0)), 0),
  );

  return {
    points: Math.max(0, Math.round(base * (1 - penaltyPct / 100))),
    penaltyPct,
  };
}
