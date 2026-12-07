/**
 * منطق لوحة الإدارة النقي — من غير Express ولا شبكة، عشان الاختبارات
 * تتأكد من القواعد دي لوحدها:
 *   • الحقول اللي الأدمن يقدر يعدّلها في المسألة (ومفيش غيرها).
 *   • حروف مسائل المسابقة وترتيبها.
 *   • نافذة وقت المسابقة.
 *   • شكل صفوف القوايم اللي بترجع للوحة.
 */

/** الحقول المسموح تعديلها في المسألة. أي حقل تاني بيترفض في الفاليديشن. */
export const PROBLEM_PATCH_FIELDS = [
  'title',
  'title_en',
  'topic',
  'difficulty',
  'statement_ar',
  'input_format',
  'output_format',
  'constraints',
  'points',
  'time_limit_ms',
  'memory_limit_mb',
  'is_published',
  'source',
  'tags',
];

/** بياخد الحقول المعروفة بس من body (حزام تاني تحت الفاليديشن). */
export function pickProblemPatch(body) {
  const out = {};
  for (const field of PROBLEM_PATCH_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(body ?? {}, field)) out[field] = body[field];
  }
  return out;
}

/** 0 → A، 25 → Z، 26 → AA … (قيد الجدول: 1-3 حروف كبيرة). */
export function problemCode(index) {
  let n = Number(index);
  if (!Number.isInteger(n) || n < 0) throw new Error('index غير صالح');
  let code = '';
  do {
    code = String.fromCharCode(65 + (n % 26)) + code;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  if (code.length > 3) throw new Error('عدد مسائل المسابقة أكبر من المسموح');
  return code;
}

/** صفوف contest_problems من ترتيب المسائل: أول مسألة A، والتانية B… */
export function contestProblemRows(problemIds) {
  const ids = Array.isArray(problemIds) ? problemIds : [];
  return ids.map((problemId, i) => ({
    problem_id: problemId,
    ordinal: i + 1,
    code: problemCode(i),
  }));
}

/** فيه تكرار في المسائل المختارة؟ (المسألة الواحدة مرة واحدة في المسابقة) */
export function duplicateProblemIds(problemIds) {
  const ids = Array.isArray(problemIds) ? problemIds : [];
  const seen = new Set();
  const dupes = new Set();
  for (const id of ids) {
    if (seen.has(id)) dupes.add(id);
    seen.add(id);
  }
  return [...dupes];
}

/** نافذة المسابقة: النهاية بعد البداية، والاتنين تاريخ صالح. */
export function contestWindowOk(startTime, endTime) {
  const start = Date.parse(startTime);
  const end = Date.parse(endTime);
  if (Number.isNaN(start) || Number.isNaN(end)) return false;
  return end > start;
}

/** صف المسألة في قايمة اللوحة: عدّادات التستات والتلميحات + حالة النشر. */
export function problemListRow(problem, { tests = 0, hints = 0 } = {}) {
  return {
    id: problem.id,
    slug: problem.slug,
    title: problem.title,
    topic: problem.topic,
    difficulty: problem.difficulty,
    points: problem.points,
    is_published: Boolean(problem.is_published),
    status: problem.is_published ? 'published' : 'draft',
    tests_total: Number(tests) || 0,
    hints_total: Number(hints) || 0,
    created_at: problem.created_at ?? null,
    updated_at: problem.updated_at ?? null,
  };
}

/** عدّاد لكل problem_id من صفوف خام ([{problem_id}]) — من غير استعلامات زيادة. */
export function countByProblem(rows) {
  const counts = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const id = row?.problem_id;
    if (!id) continue;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

/** صف المسابقة في اللوحة، مع المسائل المرتبطة بترتيبها. */
export function contestListRow(contest, problems = []) {
  return {
    id: contest.id,
    slug: contest.slug,
    name: contest.name,
    start_time: contest.start_time,
    end_time: contest.end_time,
    freeze_minutes: contest.freeze_minutes,
    is_public: Boolean(contest.is_public),
    problems: problems.map((p) => ({
      problem_id: p.problem_id,
      code: p.code,
      ordinal: p.ordinal,
      title: p.title ?? null,
      slug: p.slug ?? null,
    })),
    problems_total: problems.length,
  };
}
