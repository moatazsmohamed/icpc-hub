/**
 * بيئة التشغيل: سيرفر طويل العمر ولا دالة serverless؟
 *
 * الفرق مش شكلي: على serverless العملية بتتجمّد بعد ما الرد يخرج، فطابور
 * التصحيح اللي في الذاكرة مش مضمون يكمّل. عشان كده التصحيح هناك بيحصل
 * جوه الطلب بميزانية وقت، وأي حاجة عدّت الميزانية بتفضل pending لحد ما
 * دالة الكنس (sweep) تاخدها.
 *
 * الدوال هنا نقية عشان تتختبر من غير Vercel ولا Lambda.
 */

export function isServerlessEnv(env = process.env) {
  return Boolean(env?.VERCEL || env?.AWS_LAMBDA_FUNCTION_NAME || env?.LAMBDA_TASK_ROOT);
}

/** ميزانية الوقت المتبقية من أصل budgetMs. مابترجعش رقم سالب. */
export function remainingBudget(startedAt, budgetMs, now = Date.now()) {
  const left = Number(budgetMs) - (Number(now) - Number(startedAt));
  return Number.isFinite(left) && left > 0 ? left : 0;
}

/** التوكن اللي بيحمي مسار الكنس: مقارنة بوقت ثابت. */
export function sweepTokenOk(expected, given) {
  const want = String(expected ?? '');
  const got = String(given ?? '').replace(/^Bearer\s+/i, '');
  if (!want || want.length < 16 || got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i += 1) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}
