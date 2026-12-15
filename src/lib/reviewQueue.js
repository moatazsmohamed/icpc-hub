/**
 * مراجعة متباعدة — منطق نقي (بدون React) عشان يتختبر لوحده.
 *
 * الفكرة: الطالب لما يغلط في مسألة، المفهوم اللي وراها يرجعله كمراجعة على
 * فترات متباعدة: بعد يوم، وبعد أسبوع، وبعد شهر. كل غلطة جديدة على نفس
 * المسألة بترجّع الفترة خطوة (يوم → أسبوع → شهر)، وأول ما يحلها صح بتخرج من
 * قائمة المراجعة خالص.
 *
 * زي المحاكاة التدريبية، الحساب كله من بيانات موجودة أصلًا (سجل التسليمات)
 * جوّه المتصفح: مفيش جدول جديد ولا أي كتابة على السيرفر. التخزين المحلي
 * بيسجّل المحاولات اللي السيرفر لسه ما رجعهاش في السجل، عشان المراجعة تظهر
 * في نفس اللحظة اللي الطالب بيشوف فيها نتيجة تسليمه.
 *
 * ملاحظة عن أنواع الأخطاء: «جواب غلط» و«تجاوز الوقت» و«تجاوز الذاكرة» و
 * «خطأ وقت التشغيل» بيدخلوا المراجعة، لأن كلهم بيعيدوا نفس المفهوم.
 * «خطأ ترجمة» مش بيدخل: الكود ما اشتغلش أصلًا، وده مش غلط في الفكرة.
 */

export const REVIEW_KEY = 'icpc.review.v1';

/** سلّم الفترات بالأيام: أول غلطة، تاني غلطة، تالت غلطة (وبعدها تفضل شهر). */
export const REVIEW_INTERVALS_DAYS = [1, 7, 30];

export const DAY_MS = 24 * 60 * 60 * 1000;

/** الأخطاء اللي بتدخل المراجعة (نفس قيم verdict في الداتابيز). */
export const REVIEW_WRONG_VERDICTS = Object.freeze([
  'wrong_answer',
  'time_limit',
  'memory_limit',
  'runtime_error',
]);

/** مش بنسجّل حاجة منهم: لسه بيتصحح، أو مشكلة في المنصة مش في الحل، أو ترجمة. */
const IGNORED_VERDICTS = new Set(['pending', 'internal_error', 'compilation_error']);

/** سقف المحاولات المحفوظة محليًا — تاريخ طويل بلا داعي بيكبّر التخزين. */
export const MAX_LOCAL_ATTEMPTS = 300;

const isWrongVerdict = (verdict) => REVIEW_WRONG_VERDICTS.includes(verdict);

function toMs(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (!value) return null;
  const ms = Date.parse(String(value));
  return Number.isFinite(ms) ? ms : null;
}

function slimProblem(problem) {
  if (!problem) return null;
  const id = problem.id ?? null;
  if (id === null || id === undefined) return null;
  return {
    id,
    slug: problem.slug ?? null,
    title: problem.title ?? '',
    titleEn: problem.title_en ?? problem.titleEn ?? null,
    topic: problem.topic ?? null,
    difficulty: problem.difficulty ?? null,
  };
}

/**
 * محاولة واحدة بالشكل اللي الحساب بيفهمه. بترجع null لأي محاولة مش مفيدة:
 * من غير مسألة، من غير وقت، أو بنتيجة مش بنسجّلها.
 */
export function normalizeAttempt(raw) {
  if (!raw) return null;
  const problemId = raw.problem_id ?? raw.problemId ?? null;
  const verdict = raw.verdict ?? null;
  const at = toMs(raw.created_at ?? raw.at);
  if (problemId === null || problemId === undefined) return null;
  if (typeof verdict !== 'string' || !verdict) return null;
  if (at === null) return null;
  if (IGNORED_VERDICTS.has(verdict)) return null;
  if (verdict !== 'accepted' && !isWrongVerdict(verdict)) return null;

  const problem = slimProblem(raw.problem);
  const attempt = {
    id: raw.id ?? raw.submissionId ?? null,
    problemId,
    verdict,
    at,
  };
  if (problem) attempt.problem = problem;
  return attempt;
}

/**
 * دمج سجل السيرفر مع المحاولات المحلية. التكرار بيتشال بالـ id بتاع التسليم
 * (نفس التسليم بييجي من الاتنين)، والمحاولات اللي من غير id بتتشال بتوقيع
 * (مسألة + نتيجة + وقت).
 */
export function mergeAttempts(serverAttempts = [], localAttempts = []) {
  const byId = new Map();
  const loose = [];

  for (const raw of [...(serverAttempts ?? []), ...(localAttempts ?? [])]) {
    const attempt = normalizeAttempt(raw);
    if (!attempt) continue;
    if (attempt.id) {
      const previous = byId.get(attempt.id);
      if (!previous || attempt.at < previous.at) byId.set(attempt.id, attempt);
    } else {
      loose.push(attempt);
    }
  }

  const seen = new Set();
  const merged = [];
  for (const attempt of [...byId.values(), ...loose]) {
    const key = `${attempt.problemId}|${attempt.verdict}|${attempt.at}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(attempt);
  }
  return merged.sort((a, b) => a.at - b.at);
}

function conceptBuckets(items) {
  const map = new Map();
  for (const item of items) {
    const concept = item.concept ?? '';
    const bucket = map.get(concept) ?? { concept, items: [] };
    bucket.items.push(item);
    map.set(concept, bucket);
  }
  return [...map.values()].sort(
    (a, b) => b.items.length - a.items.length || String(a.concept).localeCompare(String(b.concept)),
  );
}

/**
 * قائمة المراجعة كاملة: المستحق النهارده، اللي جاي، والمؤجل.
 *
 *   submissions → سجل التسليمات من السيرفر (شكله: id, problem_id, verdict, created_at)
 *   problems    → البنك، عشان الاسم والموضوع (المفهوم) والمستوى
 *   attempts    → محاولات محلية لسه السيرفر ما رجعهاش
 *   snoozes     → { problemId: ms } لو الطالب أجّل مسألة بنفسه
 */
export function buildReviewQueue({
  submissions = [],
  problems = [],
  attempts = [],
  snoozes = {},
  now = Date.now(),
} = {}) {
  const catalog = new Map();
  for (const problem of problems ?? []) {
    const slim = slimProblem(problem);
    if (slim) catalog.set(slim.id, slim);
  }

  const merged = mergeAttempts(submissions, attempts);

  // البنك ممكن يكون مش متاح (أوفلاين) — بنكمّل ببيانات المسألة اللي اتسجلت
  // مع المحاولة نفسها، عشان كارت المراجعة يفضل مقروء.
  for (const attempt of merged) {
    if (attempt.problem && !catalog.has(attempt.problemId)) catalog.set(attempt.problemId, attempt.problem);
  }

  const byProblem = new Map();
  for (const attempt of merged) {
    if (!byProblem.has(attempt.problemId)) byProblem.set(attempt.problemId, []);
    byProblem.get(attempt.problemId).push(attempt);
  }

  const items = [];
  for (const [problemId, list] of byProblem) {
    // آخر حل صحيح بيقفل المراجعة: الغلطات اللي قبله اتعالجت. لو رجع غلط بعدها
    // (محاولة تانية بعد فترة، أو في مسابقة) الفترة بتبدأ من الأول تاني.
    const lastAcceptedAt = list.reduce(
      (last, attempt) => (attempt.verdict === 'accepted' ? Math.max(last, attempt.at) : last),
      -Infinity,
    );
    const wrongs = list.filter((attempt) => isWrongVerdict(attempt.verdict) && attempt.at > lastAcceptedAt);
    if (!wrongs.length) continue;

    const lastWrongAt = wrongs[wrongs.length - 1].at;
    const stage = Math.min(wrongs.length, REVIEW_INTERVALS_DAYS.length) - 1;
    const intervalDays = REVIEW_INTERVALS_DAYS[stage];
    const dueAt = lastWrongAt + intervalDays * DAY_MS;
    const known = catalog.get(problemId) ?? null;
    const snoozedUntil = Number(snoozes?.[problemId]) || 0;

    const status = snoozedUntil > now ? 'snoozed' : dueAt <= now ? 'due' : 'upcoming';

    items.push({
      problemId,
      slug: known?.slug ?? null,
      title: known?.title ?? '',
      titleEn: known?.titleEn ?? null,
      topic: known?.topic ?? null,
      difficulty: known?.difficulty ?? null,
      concept: known?.topic ?? null,
      wrongAttempts: wrongs.length,
      lastWrongAt,
      intervalDays,
      stage,
      dueAt,
      snoozedUntil: status === 'snoozed' ? snoozedUntil : 0,
      status,
    });
  }

  items.sort((a, b) => a.dueAt - b.dueAt || a.problemId - b.problemId);

  const due = items.filter((item) => item.status === 'due');
  const upcoming = items.filter((item) => item.status === 'upcoming');
  const snoozed = items.filter((item) => item.status === 'snoozed');

  return {
    items,
    due,
    upcoming,
    snoozed,
    byConcept: conceptBuckets(due),
    counts: { due: due.length, upcoming: upcoming.length, snoozed: snoozed.length },
  };
}

/**
 * وصف الحالة بكلام: النهارده، متأخرة كام يوم، بعد كام يوم، أو مؤجلة.
 * الصفحة بتترجم الأرقام دي عن طريق t().
 */
export function dueLabel(item, now = Date.now()) {
  if (!item) return null;
  if (item.status === 'snoozed') {
    return { kind: 'snoozed', days: Math.max(1, Math.ceil((item.snoozedUntil - now) / DAY_MS)) };
  }
  if (item.status === 'due') {
    const lateDays = Math.floor((now - item.dueAt) / DAY_MS);
    return lateDays <= 0 ? { kind: 'today', days: 0 } : { kind: 'late', days: lateDays };
  }
  return { kind: 'upcoming', days: Math.max(1, Math.ceil((item.dueAt - now) / DAY_MS)) };
}

const LEVEL_RANK = { Easy: 0, Medium: 1, Hard: 2 };

/**
 * «المفهوم» مش مسألة واحدة: بعد غلطة في مسألة، أقرب مسائل نفس الموضوع بتظهر
 * كاقتراح إضافي للمراجعة. ترتيبها بأقرب مستوى للطالب، وبعدين ثابت بالـ id.
 */
export function relatedProblems({ topic, problemId = null, problems = [], limit = 3 } = {}) {
  if (!topic) return [];
  const target = (problems ?? []).find((problem) => problem?.id === problemId) ?? null;
  const targetRank = LEVEL_RANK[target?.difficulty] ?? 1;

  return (problems ?? [])
    .filter((problem) => problem && problem.id !== problemId && problem.topic === topic)
    .map((problem) => ({ problem, distance: Math.abs((LEVEL_RANK[problem.difficulty] ?? 1) - targetRank) }))
    .sort((a, b) => a.distance - b.distance || a.problem.id - b.problem.id)
    .slice(0, Math.max(0, limit))
    .map((entry) => slimProblem(entry.problem));
}

/* ============ التخزين المحلي ============ */

function emptyStore() {
  return { attempts: [], snoozes: {} };
}

export function readReviewStore(storage) {
  try {
    const raw = storage?.getItem(REVIEW_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw);
    const attempts = Array.isArray(parsed?.attempts)
      ? parsed.attempts.filter((attempt) => normalizeAttempt(attempt) !== null)
      : [];
    const snoozes = {};
    if (parsed?.snoozes && typeof parsed.snoozes === 'object') {
      for (const [key, value] of Object.entries(parsed.snoozes)) {
        const ms = Number(value);
        if (Number.isFinite(ms) && ms > 0) snoozes[key] = ms;
      }
    }
    return { attempts, snoozes };
  } catch {
    return emptyStore();
  }
}

export function writeReviewStore(storage, store) {
  try {
    storage?.setItem(REVIEW_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

/**
 * تسجيل نتيجة تسليم في التخزين المحلي.
 * بترجع النوع اللي الصفحة بتعرضه: 'scheduled' (دخلت المراجعة)، 'closed'
 * (كانت في المراجعة واتحلت)، أو 'ignored'.
 */
export function recordAttempt(storage, { submissionId = null, problem = null, verdict, at = Date.now() } = {}) {
  const slim = slimProblem(problem);
  const attempt = normalizeAttempt({
    id: submissionId,
    problem_id: slim?.id ?? null,
    verdict,
    created_at: at,
    problem: slim,
  });
  if (!attempt) return { kind: 'ignored', store: readReviewStore(storage) };

  const store = readReviewStore(storage);
  const wasPending = pendingReview(store, attempt.problemId);
  const deduped = store.attempts.filter(
    (row) => !(attempt.id && row.id === attempt.id) && !(!attempt.id && row.problem_id === attempt.problemId && row.verdict === attempt.verdict && row.created_at === attempt.at),
  );
  deduped.push({
    id: attempt.id,
    problem_id: attempt.problemId,
    verdict: attempt.verdict,
    created_at: attempt.at,
    problem: attempt.problem ?? slim ?? null,
  });
  // الأحدث بس بيفضل: المحاولات القديمة مش محتاجة تفضل على الجهاز.
  deduped.sort((a, b) => Number(b.created_at) - Number(a.created_at));
  store.attempts = deduped.slice(0, MAX_LOCAL_ATTEMPTS);
  if (attempt.verdict === 'accepted') delete store.snoozes[String(attempt.problemId)];
  writeReviewStore(storage, store);

  const kind = attempt.verdict === 'accepted' ? (wasPending ? 'closed' : 'ignored') : 'scheduled';
  return { kind, store };
}

/** فيه مراجعة مفتوحة على المسألة دي؟ (غلطات بعد آخر حل صحيح) */
export function pendingReview(storeOrStorage, problemId) {
  const store = storeOrStorage && Array.isArray(storeOrStorage.attempts)
    ? storeOrStorage
    : readReviewStore(storeOrStorage);
  const rows = store.attempts.filter((row) => row.problem_id === problemId);
  if (!rows.length) return false;
  const lastAcceptedAt = rows.reduce(
    (last, row) => (row.verdict === 'accepted' ? Math.max(last, Number(row.created_at) || 0) : last),
    -Infinity,
  );
  return rows.some((row) => isWrongVerdict(row.verdict) && (Number(row.created_at) || 0) > lastAcceptedAt);
}

/** تأجيل مسألة بنفسه (الافتراضي: لبكرة) — بيتشال أول ما يحلها صح. */
export function snoozeReview(storage, problemId, days = 1, now = Date.now()) {
  if (problemId === null || problemId === undefined) return readReviewStore(storage);
  const store = readReviewStore(storage);
  const safeDays = Math.max(1, Math.min(Number(days) || 1, 30));
  store.snoozes[String(problemId)] = now + safeDays * DAY_MS;
  writeReviewStore(storage, store);
  return store;
}

export function clearReviewSnooze(storage, problemId) {
  const store = readReviewStore(storage);
  delete store.snoozes[String(problemId)];
  writeReviewStore(storage, store);
  return store;
}
