/**
 * حدود Number مقابل BigInt في بنك المسائل — مكان واحد بيتحقق منه خط الإنتاج
 * (pipeline.mjs) واختبارات البنك (server/test/bank-bigint.test.mjs).
 *
 * الحل المرجعي والـ brute بيتشغلوا بـ JS، و Number بيبقى مضبوط للأعداد الصحيحة
 * لحد 2^53 − 1 بس. مسألة زي "طرق طلوع السلم" بـ n ≤ 90 جوابها
 * 4660046610375530309، و Number بيرجّع 4660046610375530000 — غلط من غير أي خطأ
 * ظاهر، ومسألة زي "تحويل نص لعدد" بـ 18 رقم بتقرا القيمة بـ Number فتقرّبها.
 *
 * القاعدة: أي مسألة قيودها بتسمح بقيمة أو بجواب أكبر من 2^53 لازم يكون لها قرار
 * مكتوب في tools/bank/bigint-boundary.json، وحالتها تتفرض على الحل والـ brute.
 */

export const MAX_SAFE_INTEGER = 9007199254740991;

/** حدود مكتوبة في القيود بتسمح بقيمة أكبر من 2^53. */
export const BIG_BOUND = /10\^1[6-8]|2\^5[4-9]|2\^6[0-9]/;

/** الحل بيستخدم BigInt؟ (سواء `BigInt(` أو لترال زي 1n). */
export function usesBigInt(source) {
  const text = String(source ?? '');
  return /BigInt\s*\(/.test(text) || /(^|[^\w$])\d+n\b/.test(text);
}

/** الحل بيقرا المدخل كله كأرقام Number (وده اللي بيقرّب فوق 2^53)؟ */
export function readsWholeInputAsNumber(source) {
  const text = String(source ?? '');
  return (
    /\.map\(\s*Number\s*\)/.test(text) ||
    /Number\(\s*fs\.readFileSync/.test(text) ||
    /parseInt\(\s*fs\.readFileSync/.test(text)
  );
}

export function constraintsText(problem) {
  return [...(problem.constraints ?? []), ...(problem.constraints_en ?? [])].join(' ; ');
}

/** القيود المكتوبة بتسمح بقيمة أكبر من 2^53؟ */
export function statesBigBound(problem) {
  return BIG_BOUND.test(constraintsText(problem));
}

/** فيه اختبار في المسألة نفسها بقيمة أكبر من 2^53؟ */
export function hasBigTestValue(problem) {
  const limit = BigInt(MAX_SAFE_INTEGER);
  for (const test of problem.tests ?? []) {
    for (const token of String(test.input ?? '').match(/-?\d+/g) ?? []) {
      const value = BigInt(token);
      if (value > limit || value < -limit) return true;
    }
  }
  return false;
}

/**
 * مشاكل حدود العدد في مسألة واحدة. مصفوفة فاضية = تمام.
 * المسائل اللي قيودها عادية ومش مسجّلة في ملف الحدود بترجّع [].
 */
export function bigintIssues(problem, boundary = { audited: {}, cases: [] }) {
  const entry = boundary.audited?.[problem.slug];
  if (!statesBigBound(problem) && !entry) return [];

  if (!entry) {
    return ['قيود المسألة بتسمح بقيمة أكبر من 2^53 ومفيش لها قرار في tools/bank/bigint-boundary.json'];
  }

  const issues = [];
  const status = entry.status;

  if (status === 'bigint-answer') {
    for (const field of ['solution', 'brute']) {
      if (!usesBigInt(problem[field])) {
        issues.push(`${field} لازم يستخدم BigInt لأن الجواب ممكن يعدّي 2^53`);
      }
    }
  } else if (status === 'bigint-input') {
    for (const field of ['solution', 'brute']) {
      if (readsWholeInputAsNumber(problem[field])) {
        issues.push(`${field} بيقرا المدخل كله بـ Number مع إن الحد ممكن يعدّي 2^53`);
      }
    }
  } else if (status === 'string') {
    if (readsWholeInputAsNumber(problem.solution)) {
      issues.push('solution بيحوّل المدخل لـ Number مع إنه المفروض يتقرا كنص');
    }
  }

  if (status !== 'safe' && !(boundary.cases ?? []).some((row) => row.slug === problem.slug)) {
    issues.push('المسألة مسجّلة بحد كبير ومفيش لها حالة حدّية في cases (guard)');
  }

  return issues;
}
