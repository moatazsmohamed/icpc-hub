/**
 * حد الزمن في قاعدة البيانات لازم يطابق اللي مكتوب في نص المسألة.
 *
 * مسائل البنك بتتكتب من غير time_limit_ms، فالاستيراد كان بيدّي الكل 2000ms
 * بينما نصوص المسائل بتقول «الزمن المتاح: 1 ثانية» أو 3 ثواني. النتيجة إن
 * الطالب بيقرا حد وبيلعب بحد تاني. الدالة دي بتقرا الحد من نص القيود،
 * والاستيراد بيستخدمها؛ ولو النص مش فيه حد بترجع الافتراضي 2000ms.
 */
export const DEFAULT_TIME_LIMIT_MS = 2000;

const PATTERNS = [
  /الزمن المتاح\s*[:：]\s*(\d+(?:[.,]\d+)?)\s*(?:ثانية|ثواني|ث)/,
  /(?:time\s*limit|time)\s*[:：]\s*(\d+(?:[.,]\d+)?)\s*(?:s|sec|secs|second|seconds)\b/i,
];

export function timeLimitMsFor(problem = {}) {
  if (Number.isFinite(problem.time_limit_ms) && problem.time_limit_ms > 0) return problem.time_limit_ms;

  const text = Array.isArray(problem.constraints)
    ? problem.constraints.join('\n')
    : String(problem.constraints ?? '');

  for (const pattern of PATTERNS) {
    const match = text.match(pattern);
    if (!match) continue;
    const seconds = Number(match[1].replace(',', '.'));
    if (Number.isFinite(seconds) && seconds > 0) return Math.round(seconds * 1000);
  }
  return DEFAULT_TIME_LIMIT_MS;
}
