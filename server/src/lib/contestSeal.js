/**
 * قفل مسائل المسابقة قبل ما تبدأ.
 *
 * المشكلة اللي الملف ده بيقفلها:
 *   • مسائل المسابقة موجودة في بنك المسائل، فكان أي حد يقدر يقرا نص المسألة
 *     والأمثلة والتلميحات قبل ميعاد بداية المسابقة — يعني الجولة مكنتش مقفولة.
 *   • القفل الوحيد اللي كان موجود هو منع التسليم قبل start_time، وده مش كفاية.
 *
 * القاعدة:
 *   • مسألة مربوطة بمسابقة لسه مابدأتش (start_time في المستقبل) = مقفولة
 *     لأي حد غير الأدمن، على كل المسارات اللي توصلها (البنك، المسألة نفسها،
 *     صفحة المسابقة، التلميحات، الأمثلة، وأي مسار تاني بيقرا المسألة).
 *   • بعد start_time بتفتح عادي، وبتفضل مفتوحة بعد end_time زي السلوك الحالي.
 *   • الأدمن بيشوف كل حاجة في أي وقت لأنه هو اللي بيبني الجولة.
 *   • الرفض رسالة عربية واضحة (403)، مش 404 بيبان كأن المسألة مش موجودة.
 */

export const SEALED_MESSAGE =
  'المسألة دي مقفولة لحد ما المسابقة تبدأ. هتفتح تلقائيًا مع ميعاد بداية المسابقة.';

/** المسابقة مقفولة لو ميعاد بدايتها لسه في المستقبل. */
export function isContestSealed(contest, now = Date.now()) {
  if (!contest?.start_time) return false;
  const start = new Date(contest.start_time).getTime();
  if (Number.isNaN(start)) return false;
  return start > now;
}

/** ids المسائل المربوطة بمسابقات لسه مابدأتش. */
export function sealedProblemIds({ contests = [], contestProblems = [], now = Date.now() } = {}) {
  const sealedContests = new Set(contests.filter((c) => isContestSealed(c, now)).map((c) => c.id));
  const ids = new Set();
  for (const link of contestProblems) {
    if (sealedContests.has(link.contest_id)) ids.add(link.problem_id);
  }
  return ids;
}

/** قرار نقي: المسألة دي تتقفل على المستخدم ده ولا لأ. */
export function problemSealDecision({ problemId, sealedIds, isAdminUser = false }) {
  if (isAdminUser) return { sealed: false };
  return { sealed: sealedIds instanceof Set ? sealedIds.has(problemId) : false };
}

/** نفس الحاجة لكن بجمع الحقائق من الداتابيز (service role). */
export async function loadSealedProblemIds(supabase, now = Date.now()) {
  const { data: contests, error } = await supabase
    .from('contests')
    .select('id, start_time')
    .gt('start_time', new Date(now).toISOString());
  if (error) throw error;
  const ids = (contests ?? []).map((c) => c.id);
  if (!ids.length) return new Set();

  const { data: links, error: linkError } = await supabase
    .from('contest_problems')
    .select('contest_id, problem_id')
    .in('contest_id', ids);
  if (linkError) throw linkError;

  return sealedProblemIds({ contests: contests ?? [], contestProblems: links ?? [], now });
}

/**
 * قيمة فلتر PostgREST لاستثناء المسائل المقفولة من استعلام البنك:
 * `id=not.in.(uuid1,uuid2)`. null يعني مفيش حاجة مقفولة، فالفلتر مايتحطش أصلًا.
 */
export function sealedFilterValue(sealedIds) {
  const ids = [...(sealedIds ?? [])].filter(Boolean);
  return ids.length ? `(${ids.join(',')})` : null;
}
