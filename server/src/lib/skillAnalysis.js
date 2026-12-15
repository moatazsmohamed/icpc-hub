/**
 * تحليل نقاط الضعف — دالة نقية (بدون أي I/O) عشان تتختبر لوحدها.
 *
 * الفكرة: بعد كل مسابقة، كل متسابق عنده أرقام (محاولات، محلول، جزاء). هنا
 * بنحوّل الأرقام لخريطة مهارات: لكل موضوع — كام مسألة حاولتها، كام واحدة
 * حليتها، وكام محاولة راحت في الطريق. والموضوع اللي إتقانه أقل هو أول حاجة
 * يذاكرها، ومعه خطة تعلّم فيها مسائل حقيقية من بنك المسائل نفسه (نفس الموضوع،
 * والأسهل الأول) — مش نصايح عامة.
 *
 * كل الأرقام من تسليمات حقيقية. مفيش رقم بيتولّد من عندنا، ومفيش مسألة
 * بتتقترح في الخطة إلا لو موجودة فعلًا في البنك المنشور.
 */

/** مسائل الخطة لكل موضوع ضعيف. */
export const PLAN_PER_TOPIC = 3;

/** المواضيع اللي بتظهر في خريطة المهارات: اللي عليها محاولات فعلية بس. */
export const MASTERY_LOW = 50;

const ORDER = { Easy: 0, Medium: 1, Hard: 2 };

/** ترتيب الصعوبة للسير (الأسهل الأول) — غير المعروف آخر واحد. */
export function difficultyRank(difficulty) {
  return ORDER[difficulty] ?? 3;
}

/**
 * خريطة المهارات من تسليمات متسابق واحد.
 *
 * mastery = مسائل مختلفة محلولة ÷ مسائل مختلفة حاولها (نسبة مئوية).
 * مش نسبة قبول التسليمات: الطالب اللي يحل المسألة من أول مرة واللي يحلها
 * بعد خمس محاولات لازم ياخدوا نفس الرقم في "قدرته على الموضوع" — الفرق
 * بيظهر في `wrong`.
 */
export function buildSkillMap({ problems = [], submissions = [] } = {}) {
  const topicOf = new Map((problems ?? []).map((p) => [p.id, p.topic ?? '—']));
  const rows = new Map();

  for (const sub of submissions ?? []) {
    const topic = topicOf.get(sub.problem_id);
    if (!topic) continue;
    const row =
      rows.get(topic) ??
      { topic, attempts: 0, wrong: 0, solvedIds: new Set(), attemptedIds: new Set(), firstAccept: new Map() };
    row.attempts += 1;
    row.attemptedIds.add(sub.problem_id);
    if (sub.verdict === 'accepted') {
      row.solvedIds.add(sub.problem_id);
      const at = Date.parse(String(sub.created_at ?? ''));
      if (Number.isFinite(at)) {
        const prev = row.firstAccept.get(sub.problem_id);
        if (prev === undefined || at < prev) row.firstAccept.set(sub.problem_id, at);
      }
    } else if (sub.verdict && sub.verdict !== 'pending' && sub.verdict !== 'internal_error') {
      row.wrong += 1;
    }
    rows.set(topic, row);
  }

  return [...rows.values()]
    .map((row) => {
      const attempted = row.attemptedIds.size;
      const solved = row.solvedIds.size;
      const times = [...row.firstAccept.values()];
      return {
        topic: row.topic,
        attempted,
        solved,
        attempts: row.attempts,
        wrong: row.wrong,
        mastery: attempted ? Math.round((solved / attempted) * 100) : 0,
        first_accept_at: times.length ? new Date(Math.min(...times)).toISOString() : null,
      };
    })
    .sort((a, b) => b.attempted - a.attempted || b.attempts - a.attempts || a.topic.localeCompare(b.topic));
}

/**
 * المواضيع اللي محتاجة شغل، الأضعف الأول.
 * الموضوع "ضعيف" لو فيه مسألة واحدة على الأقل اتحاولت ولسه مش محلولة.
 * الترتيب: إتقان أقل، وبعده محاولات غلط أكتر، وبعده حجم أكبر.
 */
export function weakTopics(skillMap = [], limit = 3) {
  return (skillMap ?? [])
    .filter((row) => row.attempted > 0 && row.solved < row.attempted)
    .sort(
      (a, b) =>
        a.mastery - b.mastery ||
        b.wrong - a.wrong ||
        b.attempted - a.attempted ||
        String(a.topic).localeCompare(String(b.topic)),
    )
    .slice(0, limit);
}

/** المواضيع القوية: كل حاجة اتحاولت واتحلت كلها. */
export function strongTopics(skillMap = [], limit = 3) {
  return (skillMap ?? [])
    .filter((row) => row.attempted > 0 && row.solved === row.attempted)
    .sort((a, b) => b.attempted - a.attempted || String(a.topic).localeCompare(String(b.topic)))
    .slice(0, limit);
}

/**
 * خطة تعلّم من البنك نفسه: لكل موضوع ضعيف، أسهل مسائل الموضوع اللي لسه
 * ماحلّهاش، ومسائل المسابقة الحالية مستبعدة (مش منطقي ترشحله مسألة شافها
 * ووقع فيها في نفس المسابقة).
 *
 * bank: صفوف المسائل المنشورة `{ id, slug, title, topic, difficulty, points }`.
 */
export function buildLearningPlan({ weak = [], bank = [], excludeIds = [], perTopic = PLAN_PER_TOPIC } = {}) {
  const excluded = new Set(excludeIds ?? []);
  const byTopic = new Map();
  for (const problem of bank ?? []) {
    if (!problem?.topic) continue;
    const list = byTopic.get(problem.topic) ?? [];
    list.push(problem);
    byTopic.set(problem.topic, list);
  }

  return (weak ?? []).map((row) => {
    const candidates = (byTopic.get(row.topic) ?? [])
      .filter((problem) => !excluded.has(problem.id))
      .sort(
        (a, b) =>
          difficultyRank(a.difficulty) - difficultyRank(b.difficulty) ||
          String(a.slug).localeCompare(String(b.slug)),
      )
      .slice(0, perTopic)
      .map((problem) => ({
        id: problem.id,
        slug: problem.slug,
        title: problem.title,
        difficulty: problem.difficulty,
        points: problem.points ?? null,
      }));
    return { topic: row.topic, mastery: row.mastery, wrong: row.wrong, attempted: row.attempted, problems: candidates };
  });
}

/**
 * تحليل مسابقة كاملة لمجموعة متسابقين.
 *
 * participants: [{ user_id, name, handle }] — السيرفر هو اللي بيحدد مين
 * يدخل هنا (المتسابق نفسه، أو المدرب/الأدمن بيشوف الكل)، مش العميل.
 * المخرجات لكل متسابق: خريطته، أضعف مواضيعه، وخططته من البنك.
 */
export function buildContestAnalysis({
  contest = null,
  problems = [],
  submissions = [],
  participants = [],
  bank = [],
  perTopic = PLAN_PER_TOPIC,
} = {}) {
  const contestProblemIds = new Set((problems ?? []).map((p) => p.id));
  const byUser = new Map();
  for (const sub of submissions ?? []) {
    if (contestProblemIds.size && !contestProblemIds.has(sub.problem_id)) continue;
    const list = byUser.get(sub.user_id) ?? [];
    list.push(sub);
    byUser.set(sub.user_id, list);
  }

  const players = (participants ?? []).map((player) => {
    const mine = byUser.get(player.user_id) ?? [];
    const skillMap = buildSkillMap({ problems, submissions: mine });
    const weak = weakTopics(skillMap, 3);
    const strong = strongTopics(skillMap, 3);
    const solvedIds = new Set(mine.filter((s) => s.verdict === 'accepted').map((s) => s.problem_id));
    return {
      user_id: player.user_id,
      name: player.name ?? null,
      handle: player.handle ?? null,
      submissions: mine.length,
      solved: solvedIds.size,
      attempted: new Set(mine.map((s) => s.problem_id)).size,
      skill_map: skillMap,
      weak,
      strong,
      plan: buildLearningPlan({ weak, bank, excludeIds: [...contestProblemIds], perTopic }),
    };
  });

  return {
    contest: contest ? { id: contest.id, slug: contest.slug, name: contest.name, start_time: contest.start_time, end_time: contest.end_time } : null,
    problems: (problems ?? []).map((p) => ({ id: p.id, slug: p.slug, title: p.title, topic: p.topic, difficulty: p.difficulty })),
    players,
    generated_at: new Date().toISOString(),
  };
}
