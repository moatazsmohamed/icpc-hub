/**
 * قواعد الترجمة لبنك المسائل — مكان واحد بيتحقق منه خط الإنتاج (pipeline)،
 * وسكريبت تحميل الترجمة (apply-bilingual)، واختبارات البنك (server/test).
 *
 * القاعدة الأساسية: المسألة إما *كلها* بلغتين، يا إما عربي بس. مفيش حالة
 * وسط، لأن النص المترجم نصفه بيبان للمستخدم كبيان مبتور.
 */

/** الحقول الإنجليزية اللي لازم تتحرك مع بعض. */
export const EN_FIELDS = ['statement_en', 'input_format_en', 'output_format_en', 'constraints_en'];

/** أقل طول مقبول لبيان إنجليزي — نفس روح MIN_STATEMENT في pipeline. */
export const MIN_STATEMENT_EN = 120;

const ARABIC = /[\u0600-\u06FF]/;

const present = (value) =>
  value !== null &&
  value !== undefined &&
  (Array.isArray(value) ? value.length > 0 : String(value).trim().length > 0);

/** المسألة فيها أي حقل إنجليزي؟ (ولو حقل واحد يبقى بدأت ترجمة). */
export function hasAnyEnglish(problem) {
  return EN_FIELDS.some((field) => present(problem[field]));
}

/** المسألة بلغتين بالكامل؟ */
export function isBilingual(problem) {
  return bilingualIssues(problem).length === 0 && hasAnyEnglish(problem);
}

/**
 * قائمة مشاكل الترجمة في مسألة واحدة. مصفوفة فاضية = تمام.
 * مسألة عربي بس بترجّع [] (ده مسموح لحد ما دورها يجي في الدفعات).
 */
export function bilingualIssues(problem) {
  if (!hasAnyEnglish(problem)) {
    return problem.samples?.some((s) => present(s.explanation_en) || present(s.explanation_ar))
      ? ['شرح مثال بلغة واحدة بس من غير ترجمة المسألة نفسها']
      : [];
  }

  const issues = [];
  const statement = String(problem.statement_en ?? '').trim();
  if (statement.length < MIN_STATEMENT_EN) {
    issues.push(`البيان الإنجليزي قصير (${statement.length} < ${MIN_STATEMENT_EN})`);
  }
  if (!present(problem.input_format_en)) issues.push('ناقص input_format_en');
  if (!present(problem.output_format_en)) issues.push('ناقص output_format_en');

  const ar = Array.isArray(problem.constraints) ? problem.constraints : [];
  const en = Array.isArray(problem.constraints_en) ? problem.constraints_en : [];
  if (!en.length) issues.push('ناقص constraints_en');
  else if (en.length !== ar.length) {
    issues.push(`عدد القيود مختلف (عربي ${ar.length} / إنجليزي ${en.length})`);
  }

  // نص عربي جوه حقل إنجليزي = ترجمة ناقصة أو حقل اتنسخ غلط.
  for (const field of ['statement_en', 'input_format_en', 'output_format_en']) {
    if (ARABIC.test(String(problem[field] ?? ''))) issues.push(`${field} فيه حروف عربية`);
  }
  for (const [index, line] of en.entries()) {
    if (ARABIC.test(String(line))) issues.push(`constraints_en[${index}] فيه حروف عربية`);
  }

  for (const [index, sample] of (problem.samples ?? []).entries()) {
    const arNote = present(sample.explanation_ar);
    const enNote = present(sample.explanation_en);
    if (arNote !== enNote) issues.push(`شرح المثال ${index + 1} بلغة واحدة بس`);
    if (enNote && ARABIC.test(String(sample.explanation_en))) {
      issues.push(`شرح المثال ${index + 1} الإنجليزي فيه حروف عربية`);
    }
  }

  return issues;
}

/** تغطية الترجمة على مجموعة مسائل. */
export function bilingualCoverage(problems) {
  const list = [...problems];
  const translated = list.filter((p) => hasAnyEnglish(p));
  const complete = translated.filter((p) => isBilingual(p));
  return {
    total: list.length,
    translated: complete.length,
    partial: translated.length - complete.length,
    missing: list.length - complete.length,
    percent: list.length ? Math.round((complete.length / list.length) * 100) : 0,
  };
}
