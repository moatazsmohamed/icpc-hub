/**
 * مقارنة المخرجات وتحديد النتيجة النهائية.
 *
 * مقارنة ICPC بتتجاهل المسافات الزايدة والأسطر الفاضية في الآخر (زي ما
 * kattis/Codeforces بيعملوا)، لكنها بتحافظ على ترتيب وعدد التوكنز.
 * مقارنة نصية حرفية بتظلم حلول صح كتبت مسافة زيادة.
 */

/** توحيد نهايات الأسطر ومسح المسافات في آخر كل سطر. */
export function normalizeOutput(text) {
  return String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n+$/g, '')
    .trim();
}

/** مقارنة توكن بتوكن (أي مسافة أو سطر جديد = فاصل). */
export function outputsMatch(actual, expected) {
  const a = normalizeOutput(actual).split(/\s+/).filter(Boolean);
  const b = normalizeOutput(expected).split(/\s+/).filter(Boolean);
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

/** أول اختلاف — بنستخدمه في العينات بس (التستات المخفية ما بتتسرّبش). */
export function firstDifference(actual, expected) {
  const a = normalizeOutput(actual).split(/\s+/).filter(Boolean);
  const b = normalizeOutput(expected).split(/\s+/).filter(Boolean);
  const limit = Math.max(a.length, b.length);
  for (let i = 0; i < limit; i += 1) {
    if (a[i] !== b[i]) {
      return { index: i, actual: a[i] ?? null, expected: b[i] ?? null };
    }
  }
  return null;
}

// ترتيب الأولوية لما أكتر من تست يفشل: أول فشل هو اللي بيحدد النتيجة
// (زي الـ judges الحقيقية: أول تست بيفشل بيوقف التصحيح).
const FAILURE_VERDICTS = {
  wrong_answer: 'wrong_answer',
  time_limit: 'time_limit',
  memory_limit: 'memory_limit',
  runtime_error: 'runtime_error',
  internal_error: 'internal_error',
};

/**
 * بيحوّل نتيجة الـ runner لصف التسليم في الداتابيز.
 * @param {{status:string, tests:Array, compile_output?:string}} result
 * @param {number} problemPoints
 */
export function aggregateVerdict(result, problemPoints) {
  const tests = Array.isArray(result?.tests) ? result.tests : [];

  if (result?.status === 'compilation_error') {
    return {
      verdict: 'compilation_error',
      tests_passed: 0,
      tests_total: tests.length || null,
      runtime_ms: null,
      memory_kb: null,
      points: 0,
      compile_output: String(result.compile_output ?? '').slice(0, 4000),
    };
  }

  if (result?.status !== 'ok' || tests.length === 0) {
    return {
      verdict: 'internal_error',
      tests_passed: 0,
      tests_total: tests.length || null,
      runtime_ms: null,
      memory_kb: null,
      points: 0,
      compile_output: null,
    };
  }

  const passed = tests.filter((t) => t.status === 'pass');
  const firstFailure = tests.find((t) => t.status !== 'pass');
  const runtime = tests.reduce((max, t) => Math.max(max, t.time_ms ?? 0), 0);
  const memory = tests.reduce((max, t) => Math.max(max, t.memory_kb ?? 0), 0);

  const verdict = firstFailure ? FAILURE_VERDICTS[firstFailure.status] ?? 'internal_error' : 'accepted';

  return {
    verdict,
    tests_passed: passed.length,
    tests_total: tests.length,
    runtime_ms: runtime || null,
    memory_kb: memory || null,
    points: verdict === 'accepted' ? problemPoints : 0,
    compile_output: null,
  };
}

/** ملخص آمن للعميل: مفيش أي بيانات تست مخفي. */
export function publicTestSummary(tests) {
  return tests.map((t) => ({
    index: t.index,
    status: t.status,
    is_sample: Boolean(t.is_sample),
    time_ms: t.time_ms ?? null,
    ...(t.is_sample && t.actual_preview !== undefined
      ? { actual_preview: t.actual_preview, expected_preview: t.expected_preview }
      : {}),
  }));
}
