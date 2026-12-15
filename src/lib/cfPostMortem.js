/**
 * تحليل مسابقة Codeforces — منطق نقي بدون React، عشان يتختبر لوحده.
 *
 * المدخلات: بيانات المسابقة من `contest.standings` + تسليمات كل handle من
 * `user.status` (بعد ما نفلترها على نفس الـcontestId).
 * المخرجات: كل رقم التقرير محسوب من التسليمات نفسها، وأي رقم تقديري بيطلع
 * معاه `estimated: true` وسبب التقدير.
 *
 * قاعدة الجزاء (ICPC): لكل مسألة اتحلت = دقايق الحل + ٢٠ دقيقة لكل محاولة
 * مرفوضة قبل الحل. أخطاء الترجمة (CE) مش بتتحسب في الجزاء زي ICPC، بس
 * عددها بيتعرض لوحده — والفرق بين الحسابين ظاهر في التقرير.
 */

export const PENALTY_PER_WRONG = 20;
export const IDLE_GAP_SEC = 20 * 60;

const ACCEPTED = new Set(['OK']);
const WRONG = new Set(['WRONG_ANSWER', 'PRESENTATION_ERROR']);
const TLE = new Set(['TIME_LIMIT_EXCEEDED', 'IDLENESS_LIMIT_EXCEEDED']);
const MLE = new Set(['MEMORY_LIMIT_EXCEEDED']);
const RUNTIME = new Set([
  'RUNTIME_ERROR',
  'CRASHED',
  'FAILED',
  'REJECTED',
  'SECURITY_VIOLATED',
  'INVALID_INPUT',
]);
const COMPILE = new Set(['COMPILATION_ERROR']);
const PENDING = new Set(['TESTING', 'SUBMITTED']);

export function verdictGroup(verdict) {
  const value = String(verdict ?? '').toUpperCase();
  if (ACCEPTED.has(value)) return 'accepted';
  if (WRONG.has(value)) return 'wrong';
  if (TLE.has(value)) return 'tle';
  if (MLE.has(value)) return 'mle';
  if (RUNTIME.has(value)) return 'runtime';
  if (COMPILE.has(value)) return 'compile';
  if (PENDING.has(value)) return 'pending';
  return 'other';
}

/** تسليم خام → صف موحّد، بوقت نسبي للجولة بالثواني. */
export function normaliseSubmission(raw, contest) {
  if (!raw || typeof raw !== 'object') return null;
  const start = Number(contest?.startTimeSeconds);
  const duration = Number(contest?.durationSeconds);
  const creation = Number(raw.creationTimeSeconds);
  let at = Number(raw.relativeTimeSeconds);
  if (!Number.isFinite(at) || at < 0) at = creation - start;
  if (!Number.isFinite(at)) return null;
  if (Number.isFinite(duration) && duration > 0) at = Math.min(Math.max(at, 0), duration);
  const index = raw.problem?.index ?? null;
  if (!index) return null;
  return {
    id: raw.id ?? `${raw.handle}-${creation}-${index}`,
    handle: raw.handle ?? '',
    problemIndex: index,
    problemName: raw.problem?.name ?? '',
    verdict: String(raw.verdict ?? ''),
    group: verdictGroup(raw.verdict),
    atSec: Math.round(at),
    passedTests: Number(raw.passedTestCount) || 0,
  };
}

function emptyProblem(problem) {
  return {
    index: problem.index,
    name: problem.name ?? '',
    tags: Array.isArray(problem.tags) ? problem.tags : [],
    solved: false,
    firstSolveSec: null,
    attempts: 0,
    wrongBeforeAc: 0,
    ceBeforeAc: 0,
    penaltyMin: null,
    investedSec: 0,
    firstAttemptSec: null,
    lastAttemptSec: null,
    verdicts: {},
  };
}

/**
 * التحليل الكامل: لكل مسألة، للجولة كلها، والأسباب المرشحة لضياع الوقت.
 * كل الأرقام مشتقة من التسليمات — مفيش أي تقدير من غير ما يتقال إنه تقديري.
 */
export function analyseContest({ contest, submissions = [], handles = [], memberNames = {} } = {}) {
  const durationSec = Number(contest?.durationSeconds) || 0;
  const rows = (submissions ?? [])
    .map((raw) => normaliseSubmission(raw, contest))
    .filter(Boolean)
    .sort((a, b) => a.atSec - b.atSec || String(a.id).localeCompare(String(b.id)));

  const problems = (contest?.problems ?? []).map((problem) => emptyProblem(problem));
  const byIndex = new Map(problems.map((problem) => [problem.index, problem]));

  for (const row of rows) {
    const problem = byIndex.get(row.problemIndex);
    if (!problem) continue;
    problem.attempts += 1;
    problem.verdicts[row.group] = (problem.verdicts[row.group] ?? 0) + 1;
    if (problem.firstAttemptSec === null) problem.firstAttemptSec = row.atSec;
    problem.lastAttemptSec = row.atSec;
    if (problem.solved) continue;
    if (row.group === 'accepted') {
      problem.solved = true;
      problem.firstSolveSec = row.atSec;
      problem.penaltyMin =
        Math.floor(row.atSec / 60) + PENALTY_PER_WRONG * problem.wrongBeforeAc;
    } else if (row.group === 'compile') {
      problem.ceBeforeAc += 1;
    } else if (row.group !== 'pending') {
      problem.wrongBeforeAc += 1;
    }
  }

  for (const problem of problems) {
    if (problem.firstAttemptSec !== null && problem.lastAttemptSec !== null) {
      problem.investedSec = Math.max(0, problem.lastAttemptSec - problem.firstAttemptSec);
    }
  }

  const solvedProblems = problems.filter((problem) => problem.solved);
  const penaltyTotal = solvedProblems.reduce((sum, problem) => sum + (problem.penaltyMin ?? 0), 0);
  const ceTotal = solvedProblems.reduce((sum, problem) => sum + problem.ceBeforeAc, 0);
  const penaltyWithCe = penaltyTotal + PENALTY_PER_WRONG * ceTotal;

  const timeline = rows.map((row) => ({
    ...row,
    minute: Math.floor(row.atSec / 60),
  }));

  const firstEvent = timeline[0]?.atSec ?? null;
  const lastEvent = timeline[timeline.length - 1]?.atSec ?? null;

  // فترات الخمول: الفجوات بين محاولة واللي بعدها + أول الجولة + آخرها.
  const idle = [];
  const pushIdle = (fromSec, toSec, kind) => {
    const lengthSec = toSec - fromSec;
    if (lengthSec < IDLE_GAP_SEC) return;
    idle.push({ kind, fromSec, toSec, minutes: Math.round(lengthSec / 60) });
  };
  if (firstEvent !== null) {
    pushIdle(0, firstEvent, 'start');
    for (let i = 1; i < timeline.length; i += 1) {
      pushIdle(timeline[i - 1].atSec, timeline[i].atSec, 'between');
    }
    if (durationSec > 0) pushIdle(lastEvent, durationSec, 'end');
  }
  idle.sort((a, b) => b.minutes - a.minutes);

  // توزيع الوقت: ١٢ دلو على طول الجولة (أو ٣٠ دقيقة لو الجولة طويلة).
  const bucketSec = durationSec > 0 ? Math.max(600, Math.round(durationSec / 12)) : 1800;
  const buckets = [];
  for (let start = 0; durationSec > 0 && start < durationSec; start += bucketSec) {
    const end = Math.min(start + bucketSec, durationSec);
    const inside = timeline.filter((row) => row.atSec >= start && row.atSec < end);
    buckets.push({
      startSec: start,
      endSec: end,
      attempts: inside.length,
      solves: inside.filter((row) => row.group === 'accepted').length,
    });
  }

  const fastest = solvedProblems
    .slice()
    .sort((a, b) => a.firstSolveSec - b.firstSolveSec)[0] ?? null;
  const slowest = solvedProblems
    .slice()
    .sort((a, b) => b.firstSolveSec - a.firstSolveSec)[0] ?? null;

  const unsolvedWithTime = problems
    .filter((problem) => !problem.solved && problem.attempts > 0)
    .map((problem) => ({
      index: problem.index,
      name: problem.name,
      attempts: problem.attempts,
      investedMin: Math.round(problem.investedSec / 60),
      lastAttemptMin: Math.round((problem.lastAttemptSec ?? 0) / 60),
    }))
    .sort((a, b) => b.investedMin - a.investedMin || b.attempts - a.attempts);

  const verdictCounts = {};
  for (const row of rows) verdictCounts[row.group] = (verdictCounts[row.group] ?? 0) + 1;

  // أهم أسباب ضياع الوقت: كل سبب مربوط برقم حقيقي من التسليمات.
  const reasons = [];
  if (unsolvedWithTime[0]) {
    const top = unsolvedWithTime[0];
    reasons.push({
      key: 'stuck',
      index: top.index,
      attempts: top.attempts,
      minutes: top.investedMin,
      weight: top.investedMin * 60 + top.attempts * 120,
    });
  }
  const worstRetry = problems
    .filter((problem) => problem.wrongBeforeAc >= 2)
    .sort((a, b) => b.wrongBeforeAc - a.wrongBeforeAc)[0];
  if (worstRetry) {
    reasons.push({
      key: 'retries',
      index: worstRetry.index,
      attempts: worstRetry.wrongBeforeAc,
      weight: worstRetry.wrongBeforeAc * 900,
    });
  }
  if (idle[0]) {
    reasons.push({
      key: 'idle',
      minutes: idle[0].minutes,
      kind: idle[0].kind,
      weight: idle[0].minutes * 60,
    });
  }
  const untried = problems.filter((problem) => problem.attempts === 0);
  if (untried.length > 0) {
    reasons.push({ key: 'untried', count: untried.length, weight: untried.length * 600 });
  }
  reasons.sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0));

  const recommendations = [];
  if (verdictCounts.compile > 0) recommendations.push({ key: 'compile', count: verdictCounts.compile });
  if (verdictCounts.wrong >= 3) recommendations.push({ key: 'read-statement', count: verdictCounts.wrong });
  if (worstRetry) recommendations.push({ key: 'swap', index: worstRetry.index });
  if (idle[0]?.minutes >= 30) recommendations.push({ key: 'plan', minutes: idle[0].minutes });
  if (untried.length > 0) recommendations.push({ key: 'first-pass', count: untried.length });
  if (recommendations.length === 0) recommendations.push({ key: 'keep' });

  return {
    contest: {
      id: contest?.id ?? null,
      name: contest?.name ?? '',
      startTimeSeconds: contest?.startTimeSeconds ?? null,
      durationSec,
      problemsCount: problems.length,
    },
    handles,
    memberNames,
    rows,
    problems,
    solvedCount: solvedProblems.length,
    problemsCount: problems.length,
    attemptsTotal: rows.length,
    penaltyTotal,
    penaltyWithCe,
    penaltyRule: {
      perWrong: PENALTY_PER_WRONG,
      countedProblems: solvedProblems.length,
      compileErrorsExcluded: ceTotal,
      estimated: true,
    },
    timeline,
    distribution: buckets,
    fastest: fastest ? { index: fastest.index, minutes: Math.floor(fastest.firstSolveSec / 60) } : null,
    slowest: slowest ? { index: slowest.index, minutes: Math.floor(slowest.firstSolveSec / 60) } : null,
    idle,
    activeSec: firstEvent !== null && lastEvent !== null ? Math.max(0, lastEvent - firstEvent) : 0,
    unsolvedWithTime,
    verdictCounts,
    reasons: reasons.slice(0, 3),
    recommendations,
    empty: rows.length === 0,
  };
}

/**
 * تفصيل لكل عضو: مين حل إيه، ومين استهلك وقته فين. كل صف محسوب من
 * تسليمات نفس الـhandle — مفيش توزيع تقديري.
 */
export function perMember({ problems = [], rows = [], handles = [] } = {}) {
  const allHandles = handles.length ? handles : [...new Set(rows.map((row) => row.handle))];
  return allHandles
    .map((handle) => {
      const mine = rows.filter((row) => row.handle === handle);
      const byProblem = new Map();
      for (const row of mine) {
        const list = byProblem.get(row.problemIndex) ?? [];
        list.push(row);
        byProblem.set(row.problemIndex, list);
      }
      let solved = 0;
      let wrong = 0;
      let penalty = 0;
      const solvedIndexes = [];
      for (const [index, list] of byProblem.entries()) {
        const sorted = list.slice().sort((a, b) => a.atSec - b.atSec);
        const acAt = sorted.findIndex((row) => row.group === 'accepted');
        const rejected = sorted.filter(
          (row, i) => i < (acAt === -1 ? sorted.length : acAt) && row.group !== 'compile' && row.group !== 'pending',
        );
        wrong += rejected.length;
        if (acAt !== -1) {
          solved += 1;
          solvedIndexes.push(index);
          penalty += Math.floor(sorted[acAt].atSec / 60) + PENALTY_PER_WRONG * rejected.length;
        }
      }
      const first = mine.length ? Math.min(...mine.map((row) => row.atSec)) : null;
      const last = mine.length ? Math.max(...mine.map((row) => row.atSec)) : null;
      return {
        handle,
        attempts: mine.length,
        solved,
        wrong,
        penalty,
        solvedIndexes: solvedIndexes.sort(),
        investedMin: first !== null && last !== null ? Math.round((last - first) / 60) : 0,
        lastAttemptMin: last !== null ? Math.round(last / 60) : null,
      };
    })
    .sort((a, b) => b.solved - a.solved || a.penalty - b.penalty || b.attempts - a.attempts);
}

/**
 * اتجاه الأداء عبر المسابقات: من نفس التسليمات اللي جبناها لكل handle،
 * بنجمع كل مسابقة ظهرت ونحسب solved / attempts / wrong لكل واحدة.
 * مفيش طلبات زيادة على Codeforces، ومفيش جزاء هنا (محتاج مدة كل مسابقة).
 */
export function performanceTrend(historyByHandle = {}, { limit = 8, excludeContestId = null } = {}) {
  const byContest = new Map();
  for (const [handle, list] of Object.entries(historyByHandle ?? {})) {
    for (const submission of list ?? []) {
      const contestId = submission?.contestId;
      if (contestId === undefined || contestId === null) continue;
      if (excludeContestId !== null && String(contestId) === String(excludeContestId)) continue;
      const entry = byContest.get(contestId) ?? {
        contestId,
        attempts: 0,
        wrong: 0,
        solvedSet: new Set(),
        handles: new Set(),
      };
      entry.attempts += 1;
      entry.handles.add(handle);
      if (String(submission.verdict) === 'OK') entry.solvedSet.add(`${handle}:${submission.problem?.index}`);
      else if (submission.verdict !== 'COMPILATION_ERROR') entry.wrong += 1;
      byContest.set(contestId, entry);
    }
  }
  const list = [...byContest.values()]
    .map((entry) => ({
      contestId: entry.contestId,
      attempts: entry.attempts,
      wrong: entry.wrong,
      solved: entry.solvedSet.size,
      handles: entry.handles.size,
      solveRate: entry.attempts ? Math.round((entry.solvedSet.size / Math.max(1, entry.attempts)) * 100) : 0,
    }))
    .sort((a, b) => Number(a.contestId) - Number(b.contestId));
  return list.slice(Math.max(0, list.length - limit));
}

/**
 * خطة الكونتست الجاي: أرقام من الجولة نفسها.
 *   • حد دقايق لكل مسألة = متوسط زمن الحل الناجح + ١٥ دقيقة (بحد أدنى ٢٠).
 *   • الأدوار من أداء كل عضو (مين حل أكتر / مين جرّب أكتر).
 *   • نقطة المراجعة قبل الإرسال مربوطة بعدد الأخطاء الفعلية.
 */
export function nextContestPlan(analysis, members = []) {
  const solvedMinutes = (analysis?.problems ?? [])
    .filter((problem) => problem.solved)
    .map((problem) => Math.floor(problem.firstSolveSec / 60));
  const average = solvedMinutes.length
    ? Math.round(solvedMinutes.reduce((sum, value) => sum + value, 0) / solvedMinutes.length)
    : null;
  const capMinutes = average === null ? 40 : Math.max(20, average + 15);

  const roles = [];
  const best = members[0];
  if (best) roles.push({ handle: best.handle, role: 'solver', evidence: { solved: best.solved, penalty: best.penalty } });
  const busiest = members
    .slice()
    .sort((a, b) => b.attempts - a.attempts)
    .find((member) => member.handle !== best?.handle);
  if (busiest) roles.push({ handle: busiest.handle, role: 'explorer', evidence: { attempts: busiest.attempts } });
  const tidiest = members
    .slice()
    .sort((a, b) => a.wrong - b.wrong)
    .find((member) => ![best?.handle, busiest?.handle].includes(member.handle));
  if (tidiest) roles.push({ handle: tidiest.handle, role: 'reviewer', evidence: { wrong: tidiest.wrong } });

  const compile = analysis?.verdictCounts?.compile ?? 0;
  const wrong = analysis?.verdictCounts?.wrong ?? 0;
  const checkpoint = compile > 0 ? 'compile' : wrong >= 3 ? 'sample' : 'review';

  return {
    capMinutes,
    averageSolveMinutes: average,
    roles,
    checkpoint,
    checkpointCount: checkpoint === 'compile' ? compile : wrong,
  };
}
