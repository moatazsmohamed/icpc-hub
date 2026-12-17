/**
 * محاكاة تدريبية شخصية — منطق نقي (بدون React) عشان يتختبر لوحده.
 *
 * الفكرة: الطالب عايز يجرب جو المسابقة قبل المسابقة نفسها. المنصة عندها
 * محاكاة حقيقية بس بتظهر لما الأدمن ينشر مسابقة؛ الجولة دي بتشتغل من بنك
 * المسائل نفسه: الطالب بيختار مدة وعدد مسائل ومستوى، والمنصة بتجهّز له
 * جولة بتايمر وترتيب بنمط ICPC من تسليماته الحقيقية على المنصة.
 *
 * كل الحساب هنا من بيانات موجودة أصلًا (بنك المسائل + سجل تسليمات الطالب)،
 * فمفيش أي جدول جديد ولا بيانات بتتكتب على السيرفر.
 */

export const PRACTICE_KEY = 'icpc.practice.v1';
export const PENALTY_MINUTES = 20;

export const DURATIONS = [60, 90, 120];
export const COUNTS = [3, 4, 5];

/** المستويات المتاحة للجولة: منوّع (أي حاجة) أو مستوى واحد بس. */
export const MIXES = ['mixed', 'Easy', 'Medium', 'Hard'];

/**
 * «محاكاة التجربة الأخيرة»: جولة كاملة بنفس شكل المسابقة الحقيقية — ١٢ مسألة
 * بتوزيع جولة ICPC (٣ سهل · ٥ متوسط · ٤ صعب) في ٥ ساعات.
 */
export const REHEARSAL = {
  durationMinutes: 300,
  count: 12,
  spread: { Easy: 3, Medium: 5, Hard: 4 },
};

const LEVEL_ORDER = ['Easy', 'Medium', 'Hard'];
const LEVEL_RANK = { Easy: 0, Medium: 1, Hard: 2 };

/** الجولة بتفضل في المتصفح يوم كامل بعد ما تخلص عشان الملخص ما يضيعش. */
export const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

// لحد N عشان «التجربة الأخيرة» بتنزّل ١٢ مسألة (A–L).
const LETTERS = 'ABCDEFGHIJKLMN';

export function problemCode(index) {
  return LETTERS[index] ?? String(index + 1);
}

/** مفتاح ثابت من نص — عشان نفس الجولة تطلع نفس المسائل لو اتقرت تاني. */
export function hashSeed(text) {
  let h = 2166136261 >>> 0;
  const s = String(text ?? '');
  for (let i = 0; i < s.length; i += 1) {
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function slimProblem(problem) {
  return {
    id: problem.id,
    slug: problem.slug ?? null,
    title: problem.title ?? '',
    difficulty: problem.difficulty ?? null,
    topic: problem.topic ?? null,
  };
}

/**
 * اختيار مسائل الجولة: كلها من المستوى المطلوب لو المستوى مش «منوّع»،
 * وبعدها بنكمّل من باقي البنك لو المستوى ده مسائله أقل من العدد المطلوب.
 * الاختيار مبني على seed ثابت، فنفس الجولة = نفس المسائل.
 */
export function pickPracticeProblems(
  problems,
  { difficulty = 'mixed', topic = 'all', count = 4, seed = 1 } = {},
) {
  const pool = (problems ?? []).filter((p) => p && (p.id !== undefined || p.slug));
  if (!pool.length) return [];

  const wanted = Math.max(1, Math.min(Number(count) || 1, 8));
  const sameTopic = topic && topic !== 'all' ? pool.filter((p) => p.topic === topic) : pool;
  const sameLevel =
    difficulty === 'mixed' ? sameTopic : sameTopic.filter((p) => p.difficulty === difficulty);

  const rng = mulberry32(hashSeed(`${seed}:${difficulty}:${topic}:${wanted}`));
  const picks = shuffle(sameLevel, rng).slice(0, wanted);

  if (picks.length < wanted) {
    const taken = new Set(picks.map((p) => p.id ?? p.slug));
    const rest = pool.filter((p) => !taken.has(p.id ?? p.slug));
    picks.push(...shuffle(rest, rng).slice(0, wanted - picks.length));
  }

  return picks.map((problem, index) => ({ ...slimProblem(problem), code: problemCode(index) }));
}

/** جولة جديدة — الأوقات كلها بالميلي ثانية عشان الحساب يبقى واضح. */
export function createPracticeSession({ problems, durationMinutes = 90, now = Date.now(), mode = 'custom' } = {}) {
  const minutes = Math.max(5, Number(durationMinutes) || 90);
  return {
    id: `pr-${now}-${(problems ?? []).length}`,
    mode,
    startedAt: now,
    endsAt: now + minutes * 60 * 1000,
    durationMinutes: minutes,
    problems: (problems ?? []).map((problem, index) => ({
      ...slimProblem(problem),
      code: problem.code ?? problemCode(index),
    })),
    finishedAt: null,
  };
}

export function isValidPracticeSession(session) {
  return Boolean(
    session &&
      typeof session.id === 'string' &&
      Number.isFinite(session.startedAt) &&
      Number.isFinite(session.endsAt) &&
      session.endsAt > session.startedAt &&
      Array.isArray(session.problems) &&
      session.problems.length > 0,
  );
}

/**
 * التخزين ممكن يكون مقفول (وضع خاص، أو المتصفح بيرفض الكتابة). في الحالة دي
 * الصفحة بتكمل من غير حفظ، وما بندّعيش إن الجولة اتحفظت.
 */
export function readPracticeSession(storage, now = Date.now()) {
  try {
    const raw = storage?.getItem(PRACTICE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    if (!isValidPracticeSession(session)) return null;
    if (now - session.endsAt > SESSION_TTL_MS) return null;
    return session;
  } catch {
    return null;
  }
}

export function savePracticeSession(storage, session) {
  try {
    if (!isValidPracticeSession(session)) return false;
    storage?.setItem(PRACTICE_KEY, JSON.stringify(session));
    return true;
  } catch {
    return false;
  }
}

export function clearPracticeSession(storage) {
  try {
    storage?.removeItem(PRACTICE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function remainingSeconds(session, now = Date.now()) {
  if (!session) return 0;
  return Math.max(0, Math.floor((session.endsAt - now) / 1000));
}

export function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

function submittedAt(submission) {
  const value = submission?.created_at;
  const ms = typeof value === 'number' ? value : Date.parse(String(value ?? ''));
  return Number.isFinite(ms) ? ms : null;
}

/**
 * نتيجة الجولة من تسليمات الطالب الحقيقية.
 *
 * قواعد ICPC: المسألة بتتحسب محلولة من أول Accepted، وجزاءها = دقايق من بداية
 * الجولة لحد الحل + 20 دقيقة لكل محاولة غلط قبلها. التسليمات اللي برّه نافذة
 * الجولة أو على مسألة مش في الجولة مش بتتحسب.
 */
export function scorePractice({ session, submissions = [] } = {}) {
  const rows = (session?.problems ?? []).map((problem) => ({
    id: problem.id,
    code: problem.code,
    slug: problem.slug,
    title: problem.title,
    difficulty: problem.difficulty,
    topic: problem.topic ?? null,
    status: 'untried',
    attempts: 0,
    solveMinutes: null,
    penalty: 0,
    lastVerdict: null,
  }));
  if (!session) return { rows, solved: 0, penalty: 0, total: 0, attempted: 0 };

  const byProblem = new Map();
  for (const submission of submissions ?? []) {
    const at = submittedAt(submission);
    if (at === null || at < session.startedAt || at > session.endsAt) continue;
    const key = submission.problem_id;
    if (!byProblem.has(key)) byProblem.set(key, []);
    byProblem.get(key).push({ ...submission, at });
  }

  for (const row of rows) {
    const list = (byProblem.get(row.id) ?? []).slice().sort((a, b) => a.at - b.at);
    if (!list.length) continue;

    row.attempts = list.length;
    row.lastVerdict = list[list.length - 1].verdict ?? null;

    const acceptedIndex = list.findIndex((s) => s.verdict === 'accepted');
    if (acceptedIndex === -1) {
      row.status = 'attempted';
      continue;
    }
    const accepted = list[acceptedIndex];
    row.status = 'solved';
    row.attempts = acceptedIndex + 1;
    row.solveMinutes = Math.max(0, Math.floor((accepted.at - session.startedAt) / 60000));
    row.penalty = row.solveMinutes + PENALTY_MINUTES * acceptedIndex;
  }

  const solved = rows.filter((row) => row.status === 'solved');
  return {
    rows,
    solved: solved.length,
    penalty: solved.reduce((sum, row) => sum + row.penalty, 0),
    attempted: rows.filter((row) => row.status === 'attempted').length,
    total: rows.length,
  };
}

/**
 * حالة حساب النتيجة: هل التسليمات وصلت فعلًا، ولا الشاشة بتقول «حليت ٠» لأن
 * طلب السجل فشل؟ الفرق مهم — الطالب بيبني قراره على الرقم ده بعد الجولة.
 *
 * failed  → مفيش تسليمات خالص، فالرقم غلط ومحتاج تحذير + إعادة محاولة.
 * stale   → عندنا آخر تحميل ناجح، بس التحديث الأخير فشل (ممكن تكون ناقصة).
 * loading → أول تحميل لسه شغال.
 * ok / idle → مفيش حاجة تتحذّر منها.
 */
export function practiceScoreState({ signedIn = false, session = null, error = null, data = null, loading = false } = {}) {
  if (!signedIn || !session) return { state: 'idle', warn: false, retry: false };
  const hasData = Boolean(data);
  if (error && !hasData) return { state: 'failed', warn: true, retry: true };
  if (error) return { state: 'stale', warn: true, retry: true };
  if (!hasData && loading) return { state: 'loading', warn: false, retry: false };
  return { state: 'ok', warn: false, retry: false };
}

/** هل الجولة خلصت؟ (الوقت خلص أو الطالب أنهى بنفسه) */
export function isPracticeFinished(session, now = Date.now()) {
  if (!session) return false;
  return Boolean(session.finishedAt) || remainingSeconds(session, now) === 0;
}

/**
 * اختيار مسائل «التجربة الأخيرة»: حصة ثابتة من كل مستوى (٣ سهل · ٥ متوسط ·
 * ٤ صعب) مع تنويع المواضيع — مسألتين من نفس المستوى ما ياخدوش نفس الموضوع
 * إلا لو البنك مضيّق. لو مستوى معيّن ناقص في البنك، بنكمّل من الباقي بدل ما
 * الجولة تطلع أقصر من ١٢.
 */
export function pickRehearsalProblems(problems, { seed = 1 } = {}) {
  const pool = (problems ?? []).filter((p) => p && (p.id !== undefined || p.slug));
  const wanted = REHEARSAL.count;
  if (!pool.length) return [];

  const rng = mulberry32(hashSeed(`${seed}:rehearsal`));
  const used = new Set();
  const picked = [];

  // التنويع جوه المستوى نفسه: مسألتين من نفس المستوى ما ياخدوش نفس الموضوع
  // لحد ما المواضيع تخلص. التكرار بين المستويات طبيعي في جولة ICPC.
  const takeFrom = (list, howMany) => {
    let left = howMany;
    if (left <= 0) return;
    const shuffled = shuffle(list, rng);
    const levelTopics = new Set();
    for (const skipUsedTopics of [true, false]) {
      for (const problem of shuffled) {
        if (left <= 0) return;
        const key = problem.id ?? problem.slug;
        if (used.has(key)) continue;
        const topic = problem.topic ?? '';
        if (skipUsedTopics && levelTopics.has(topic)) continue;
        used.add(key);
        levelTopics.add(topic);
        picked.push(problem);
        left -= 1;
      }
    }
  };

  for (const level of LEVEL_ORDER) {
    takeFrom(
      pool.filter((p) => p.difficulty === level),
      REHEARSAL.spread[level] ?? 0,
    );
  }
  if (picked.length < wanted) {
    takeFrom(pool, wanted - picked.length);
  }

  return picked
    .slice(0, wanted)
    .sort((a, b) => (LEVEL_RANK[a.difficulty] ?? 1) - (LEVEL_RANK[b.difficulty] ?? 1))
    .map((problem, index) => ({ ...slimProblem(problem), code: problemCode(index) }));
}

/**
 * تحليل الجولة بعد ما تخلص: أداء لكل مستوى ولكل موضوع، والمسائل اللي محتاجة
 * شغل. كله محسوب من صفوف النتيجة، فمفيش أي حاجة بتتبعت للسيرفر.
 */
export function practiceBreakdown(rows = []) {
  const group = (field) => {
    const map = new Map();
    for (const row of rows) {
      const name = row?.[field] ?? '—';
      const entry = map.get(name) ?? { key: name, total: 0, solved: 0, attempted: 0 };
      entry.total += 1;
      if (row.status === 'solved') entry.solved += 1;
      else if (row.status === 'attempted') entry.attempted += 1;
      map.set(name, entry);
    }
    return [...map.values()].sort((a, b) => b.total - a.total || String(a.key).localeCompare(String(b.key)));
  };

  return {
    byDifficulty: group('difficulty').sort(
      (a, b) => (LEVEL_RANK[a.key] ?? 9) - (LEVEL_RANK[b.key] ?? 9),
    ),
    byTopic: group('topic'),
    unsolved: rows.filter((row) => row.status !== 'solved'),
  };
}
