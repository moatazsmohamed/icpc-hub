/**
 * سياق المسابقة في صفحة حل المسألة.
 *
 * المسألة بتتفتح من صفحة المسابقة بلينك /problem/<slug>?contest=<contest-slug>.
 * السيرفر بياخد `contest_id` مع التسليم وبيرفض أي مسألة مش ضمن المسابقة —
 * الملف ده بيجهّز نفس القرار على العميل عشان الصفحة تعرض المسابقة الصح،
 * ومتبعتش contest_id لمسابقة المسألة مش فيها.
 */
export function contestForProblem(detail, problemId) {
  const contest = detail?.contest;
  if (!contest?.id || !problemId) return null;
  const problems = detail?.problems ?? [];
  if (!problems.some((p) => p?.id === problemId)) return null;
  return { id: contest.id, slug: contest.slug, name: contest.name };
}

/** A contest link must never submit as practice while its context is unresolved. */
export function resolveSubmissionContest(contestSlug, detail, problemId) {
  if (contestSlug === null) return { ready: true, contest: null };
  const contest = detail?.contest?.slug === contestSlug && contestSlug
    ? contestForProblem(detail, problemId)
    : null;
  return { ready: Boolean(contest), contest };
}

/** لينك مسألة جوه مسابقة — الفلتر بيتحقق منه في contestForProblem. */
export function problemLinkInContest(problemSlug, contestSlug) {
  if (!problemSlug) return null;
  if (!contestSlug) return `/problem/${problemSlug}`;
  return `/problem/${problemSlug}?contest=${encodeURIComponent(contestSlug)}`;
}
