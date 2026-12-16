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

/**
 * نفس الحساب لكن بمراعاة صاحب النظر.
 *
 * مسابقة الفريق (team_id) مش مسابقة على مستوى المنصة: قفل مسائلها عن كل
 * الطلبة عشان فريق واحد عنده مسابقة داخلية بكرة مش منطقي — المسألة في بنك
 * عام وناس تانية بتتدرب عليها. فمسائل مسابقة الفريق بتتقفل على أعضاء
 * الفريق ده بس (مش مدربه)، وبتفضل مفتوحة للباقي.
 *
 * الزائر (userId = null) مايتقفلوش عليه مسائل فريق، لأنه مش عضو في أي فريق.
 */
export function sealedProblemIdsForViewer({
  contests = [],
  contestProblems = [],
  viewerTeamIds = new Set(),
  now = Date.now(),
} = {}) {
  const teams = viewerTeamIds instanceof Set ? viewerTeamIds : new Set(viewerTeamIds ?? []);
  const sealedContests = new Set(
    contests
      .filter((contest) => isContestSealed(contest, now))
      .filter((contest) => !contest.team_id || teams.has(contest.team_id))
      .map((contest) => contest.id),
  );
  const ids = new Set();
  for (const link of contestProblems) {
    if (sealedContests.has(link.contest_id)) ids.add(link.problem_id);
  }
  return ids;
}

/**
 * قرار نقي: محتوى المسابقة (قايمة المسائل/التحليل) يتقفل على المستخدم ده ولا لأ.
 *
 * نفس قاعدة /api/contests/:slug و/api/teams/contests/:id: المسابقة اللي لسه
 * مابدأتش مقفولة لأي حد، ما عدا الأدمن وصاحب المسابقة نفسه (اللي بيبني الجولة).
 */
export function sealedForViewer({ contest, user, isAdminUser = false, now = Date.now() }) {
  if (isAdminUser) return false;
  const ownerId = contest?.created_by ?? null;
  if (ownerId && user?.id && ownerId === user.id) return false;
  return isContestSealed(contest, now);
}

/** قرار نقي: المسألة دي تتقفل على المستخدم ده ولا لأ. */
export function problemSealDecision({ problemId, sealedIds, isAdminUser = false }) {
  if (isAdminUser) return { sealed: false };
  return { sealed: sealedIds instanceof Set ? sealedIds.has(problemId) : false };
}

/** نفس الحاجة لكن بجمع الحقائق من الداتابيز (service role). */
export async function loadSealedProblemIds(
  supabase,
  { now = Date.now(), userId = null, isAdminUser = false } = {},
) {
  if (isAdminUser) return new Set();

  const { data: contests, error } = await supabase
    .from('contests')
    .select('id, start_time, team_id')
    .gt('start_time', new Date(now).toISOString());
  if (error) throw error;
  const ids = (contests ?? []).map((c) => c.id);
  if (!ids.length) return new Set();

  const { data: links, error: linkError } = await supabase
    .from('contest_problems')
    .select('contest_id, problem_id')
    .in('contest_id', ids);
  if (linkError) throw linkError;

  // عضوية الفريق بتتقرا مرة واحدة بس لو فيه مسابقات فرق قادمة.
  let viewerTeamIds = new Set();
  const hasTeamContests = (contests ?? []).some((contest) => contest.team_id);
  if (hasTeamContests && userId) {
    const { data: memberships, error: memberError } = await supabase
      .from('team_members')
      .select('team_id')
      .eq('user_id', userId);
    if (memberError) throw memberError;
    viewerTeamIds = new Set((memberships ?? []).map((row) => row.team_id));
    // مدرب الفريق مش بيتقفل عليه: هو اللي بيختار المسائل ويدير الجولة ومحتاج
    // يشوفها قبل البداية. القفل على اللاعبين بس (وده اللي بيحمي عدالة المسابقة).
  }

  return sealedProblemIdsForViewer({
    contests: contests ?? [],
    contestProblems: links ?? [],
    viewerTeamIds,
    now,
  });
}

/**
 * قيمة فلتر PostgREST لاستثناء المسائل المقفولة من استعلام البنك:
 * `id=not.in.(uuid1,uuid2)`. null يعني مفيش حاجة مقفولة، فالفلتر مايتحطش أصلًا.
 */
export function sealedFilterValue(sealedIds) {
  const ids = [...(sealedIds ?? [])].filter(Boolean);
  return ids.length ? `(${ids.join(',')})` : null;
}

/**
 * بيشيل المسائل المقفولة من أي قايمة عُقد (نتايج جراف، خطة تعلّم، متطلبات)
 * قبل ما تطلع للعميل. العُقدة فيها `id` دايمًا؛ الـSet هو نفس sealedIds.
 */
export function dropSealedNodes(nodes, sealedIds) {
  const list = Array.isArray(nodes) ? nodes : [];
  if (!(sealedIds instanceof Set) || sealedIds.size === 0) return list;
  return list.filter((node) => !sealedIds.has(node?.id));
}

/**
 * مسائل المسابقات الشغالة دلوقتي (بين البداية والنهاية).
 *
 * ليه؟ القفل بيحمي المسألة قبل البداية، بس الشرح (editorial) بيفضل ظاهر
 * أثناء المسابقة الجارية: أي متسابق يفتح صفحة المسألة ويقرا الفكرة والحل
 * خطوة بخطوة. التلميحات مقفولة بمستوى مفتوح، والشرح لازم يبقى مقفول طول
 * ما المسابقة شغالة (وبيرجع بعد النهاية).
 */
export function runningContestProblemIds({ contests = [], contestProblems = [], now = Date.now() } = {}) {
  const t = typeof now === 'number' ? now : new Date(now).getTime();
  const running = new Set(
    contests
      .filter((contest) => {
        const start = Date.parse(contest?.start_time ?? '');
        const end = Date.parse(contest?.end_time ?? '');
        return Number.isFinite(start) && Number.isFinite(end) && start <= t && t <= end;
      })
      .map((contest) => contest.id),
  );
  const ids = new Set();
  for (const link of contestProblems) {
    if (running.has(link.contest_id)) ids.add(link.problem_id);
  }
  return ids;
}

/** نفس الفكرة لكن بجمع الحقائق من الداتابيز (service role). */
export async function loadRunningContestProblemIds(supabase, { now = Date.now() } = {}) {
  const iso = new Date(now).toISOString();
  const { data: contests, error } = await supabase
    .from('contests')
    .select('id, start_time, end_time')
    .lte('start_time', iso)
    .gte('end_time', iso);
  if (error) throw error;
  const ids = (contests ?? []).map((contest) => contest.id);
  if (!ids.length) return new Set();
  const { data: links, error: linkError } = await supabase
    .from('contest_problems')
    .select('contest_id, problem_id')
    .in('contest_id', ids);
  if (linkError) throw linkError;
  return runningContestProblemIds({ contests: contests ?? [], contestProblems: links ?? [], now });
}
