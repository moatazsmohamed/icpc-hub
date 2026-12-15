/**
 * وضع الفريق — حساب ترتيب أعضاء الفريق داخل مسابقة داخلية، ومقارنة أدائهم
 * على المواضيع. كل الدوال هنا نقية (بدون I/O) عشان تتختبر لوحدها.
 *
 * الفرق عن lib/scoreboard.js:
 *   • scoreboard بيجمّع كل أعضاء الفريق في صف واحد (مسابقة بين فرق).
 *   • هنا الصف = عضو، لأن المسابقة بين أعضاء نفس الفريق، والترتيب خاص بيهم.
 *   • القواعد نفسها (ICPC): محلولة + عقوبة 20 دقيقة لكل محاولة غلط قبل القبول.
 *
 * مفيش تجميد (freeze) هنا: الترتيب خاص بالفريق، وتجميده كان هيخفي عن اللاعبين
 * ترتيبهم في مسابقة هم أصلاً شايفين مسائلها.
 */

/** أقصى عدد مسائل في مسابقة فريق — الحد اللي الواجهة بتقوله والـ API بيفرضه. */
export const TEAM_CONTEST_MAX_PROBLEMS = 12;
export const TEAM_CONTEST_MIN_MINUTES = 10;
export const TEAM_CONTEST_MAX_MINUTES = 300;

/** حروف المسائل: A، B، C… بحد أقصى 12 حرف (نفس حد المسابقة العادية). */
export function contestCodes(count) {
  const total = Math.max(0, Math.min(Number(count) || 0, TEAM_CONTEST_MAX_PROBLEMS));
  return Array.from({ length: total }, (_, index) => String.fromCharCode(65 + index));
}

/** حالة المسابقة من وقتها: upcoming / live / ended. */
export function teamContestStatus(contest, now = new Date()) {
  const start = new Date(contest?.start_time ?? NaN).getTime();
  const end = new Date(contest?.end_time ?? NaN).getTime();
  const at = new Date(now).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 'ended';
  if (at < start) return 'upcoming';
  if (at <= end) return 'live';
  return 'ended';
}

const JUDGED = (verdict) => verdict && verdict !== 'pending' && verdict !== 'internal_error';

/**
 * ترتيب أعضاء الفريق في المسابقة.
 *
 * كل الأعضاء بيظهروا حتى لو مابعتوش حاجة (صفوف صفرية)، عشان اللوحة تبقى
 * صورة الفريق كاملة مش اللي سلموا بس.
 *
 * @returns {{columns: string[], rows: Array}} rows مرتبة: محلولة تنازلي، عقوبة تصاعدي، اسم.
 */
export function buildTeamContestBoard({ contest, problems = [], members = [], submissions = [] }) {
  const start = new Date(contest?.start_time ?? NaN).getTime();
  const codeAt = (problem, index) => problem.code ?? String.fromCharCode(65 + index);
  const codes = new Map((problems ?? []).map((problem, index) => [problem.problem_id ?? problem.id, codeAt(problem, index)]));
  const columns = (problems ?? []).map((problem, index) => codeAt(problem, index));

  const rows = new Map(
    (members ?? []).map((member) => [
      member.user_id ?? member.id,
      {
        user_id: member.user_id ?? member.id,
        name: member.name ?? 'عضو',
        handle: member.handle ?? null,
        solved: 0,
        penalty: 0,
        attempts: 0,
        wrong: 0,
        cells: new Map(),
      },
    ]),
  );

  const ordered = [...(submissions ?? [])].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );

  for (const submission of ordered) {
    const row = rows.get(submission.user_id);
    if (!row) continue;
    const code = codes.get(submission.problem_id);
    if (!code) continue; // تسليم على مسألة مش ضمن المسابقة
    if (!JUDGED(submission.verdict)) continue;

    row.attempts += 1;
    const cell = row.cells.get(code) ?? { status: 'tried', attempts: 0, minutes: null };
    if (cell.status === 'solved') continue; // بعد القبول مفيش محاولات بتتحسب

    if (submission.verdict === 'accepted') {
      const minutes = Number.isFinite(start)
        ? Math.max(0, Math.round((new Date(submission.created_at).getTime() - start) / 60000))
        : 0;
      row.cells.set(code, { status: 'solved', attempts: cell.attempts + 1, minutes });
      row.solved += 1;
      row.penalty += minutes + 20 * cell.attempts;
    } else {
      row.cells.set(code, { status: 'tried', attempts: cell.attempts + 1, minutes: null });
      row.wrong += 1;
    }
  }

  const list = [...rows.values()]
    .map((row) => ({
      ...row,
      cells: Object.fromEntries(
        columns.map((code) => [code, row.cells.get(code) ?? { status: 'untried', attempts: 0, minutes: null }]),
      ),
    }))
    .sort(
      (a, b) =>
        b.solved - a.solved ||
        a.penalty - b.penalty ||
        String(a.name).localeCompare(String(b.name), 'ar'),
    );

  return {
    columns,
    rows: list.map((row, index) => ({ rank: index + 1, ...row })),
  };
}

/**
 * مقارنة أداء الأعضاء على مواضيع مسائل المسابقة.
 *
 * لكل موضوع: كل عضو حَلّ كام مسألة من كام محاولة، وهل الموضوع ده فيه حد في
 * الفريق غطّاه ولا لأ (gap). دي الحاجة اللي المدرب بيبني عليها التدريب الجاي.
 */
export function compareTeamTopics({ problems = [], members = [], submissions = [] }) {
  const topicOf = new Map();
  for (const problem of problems ?? []) {
    const id = problem.problem_id ?? problem.id;
    topicOf.set(id, problem.topic ?? 'أخرى');
  }

  const perMember = new Map(
    (members ?? []).map((member) => [
      member.user_id ?? member.id,
      { user_id: member.user_id ?? member.id, name: member.name ?? 'عضو', byTopic: new Map() },
    ]),
  );

  // مسألة واحدة تتحسب مرة واحدة لكل عضو حتى لو سلمها كذا مرة (Set).
  const ordered = [...(submissions ?? [])].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );

  for (const submission of ordered) {
    const member = perMember.get(submission.user_id);
    if (!member) continue;
    const topic = topicOf.get(submission.problem_id);
    if (!topic) continue;
    if (!JUDGED(submission.verdict)) continue;

    const bucket = member.byTopic.get(topic) ?? { attempts: 0, solved: new Set() };
    bucket.attempts += 1;
    if (submission.verdict === 'accepted') bucket.solved.add(submission.problem_id);
    member.byTopic.set(topic, bucket);
  }

  const topics = [...new Set(topicOf.values())];
  const problemsPerTopic = new Map();
  for (const topic of topicOf.values()) {
    problemsPerTopic.set(topic, (problemsPerTopic.get(topic) ?? 0) + 1);
  }

  const rows = topics
    .map((topic) => {
      const cells = [...perMember.values()].map((member) => {
        const bucket = member.byTopic.get(topic);
        const attempts = bucket?.attempts ?? 0;
        const solved = bucket?.solved.size ?? 0;
        return {
          user_id: member.user_id,
          name: member.name,
          solved,
          attempts,
          rate: attempts ? Math.round((solved / attempts) * 100) : 0,
        };
      });

      const solvedProblems = new Set();
      for (const member of perMember.values()) {
        for (const problemId of member.byTopic.get(topic)?.solved ?? []) solvedProblems.add(problemId);
      }
      const total = problemsPerTopic.get(topic) ?? 0;
      return {
        topic,
        cells,
        problems: total,
        problems_solved: solvedProblems.size,
        attempts: cells.reduce((sum, cell) => sum + cell.attempts, 0),
        coverage: total ? Math.round((solvedProblems.size / total) * 100) : 0,
        gap: solvedProblems.size === 0,
      };
    })
    .sort((a, b) => a.coverage - b.coverage || b.attempts - a.attempts);

  return {
    topics,
    rows,
    gaps: rows.filter((row) => row.gap).map((row) => row.topic),
  };
}
