/**
 * طابور التصحيح.
 *
 * التصحيح مش بيحصل جوه طلب HTTP: الطلب بيرجع 202 فورًا بـ verdict=pending،
 * والطابور بيشتغل في الخلفية ويحدّث الصف. ليه؟
 *   • التسليم بياخد ثواني (كومبايل + تستات)، وقفله في الطلب بيخلي المتصفح يستنى.
 *   • تقييد التزامن: أي كود طالب بيستهلك CPU، ولازم نمنع إن 30 تسليم في نفس
 *     اللحظة يغرقوا الـ VPS (وده جزء من منع إساءة الاستخدام).
 *
 * الطابور هنا في الذاكرة (مناسب لنسخة واحدة). لو المنصة اتوسّعت، البديل
 * معروف: pg-boss أو جدول jobs في Postgres. مكتوب في docs/backend.md.
 */
import { supabaseAdmin } from '../lib/supabase.js';
import { log, securityEvent } from '../lib/logger.js';
import { judgeSubmission, judgeBackendStatus, pistonBudgetStatus, judge0BudgetStatus } from './index.js';
import { aggregateVerdict, publicTestSummary } from './verdict.js';
import { effectiveLimits } from './limits.js';
import { applyHintPenalty } from '../lib/scoring.js';
import { config } from '../config.js';
import { remainingBudget } from '../lib/runtime.js';
import { staleClaimIso } from '../lib/recheck.js';

const CONCURRENCY = config.JUDGE_CONCURRENCY;
const MAX_QUEUE = 200;

const queue = [];
const stats = { queued: 0, running: 0, done: 0, failed: 0 };

// التسليمات اللي بتتصحح دلوقتي — الكنس ماياخدهاش تاني (منع تصحيح مزدوج).
const inFlight = new Set();

async function loadSubmissionContext(submissionId) {
  const { data: submission, error } = await supabaseAdmin
    .from('submissions')
    .select('id, user_id, problem_id, contest_id, language, code, verdict, hint_level')
    .eq('id', submissionId)
    .maybeSingle();
  if (error) throw error;
  if (!submission) throw new Error(`التسليم ${submissionId} مش موجود`);

  const { data: problem, error: problemError } = await supabaseAdmin
    .from('problems')
    .select('id, points, time_limit_ms, memory_limit_mb')
    .eq('id', submission.problem_id)
    .maybeSingle();
  if (problemError) throw problemError;
  if (!problem) throw new Error(`المسألة ${submission.problem_id} مش موجودة`);

  const { data: tests, error: testsError } = await supabaseAdmin
    .from('problem_tests')
    .select('ordinal, input, expected_output, is_sample')
    .eq('problem_id', submission.problem_id)
    .order('ordinal', { ascending: true });
  if (testsError) throw testsError;

  // تلميحات المسألة: النقاط بتتحسب هنا في السيرفر، مش في العميل
  const { data: hints, error: hintsError } = await supabaseAdmin
    .from('problem_hints')
    .select('level, penalty_pct')
    .eq('problem_id', submission.problem_id)
    .order('level', { ascending: true });
  if (hintsError) throw hintsError;

  return { submission, problem, tests: tests ?? [], hints: hints ?? [] };
}

async function persistResult(submissionId, aggregated, backend, testSummary = null) {
  const { error } = await supabaseAdmin
    .from('submissions')
    .update({
      verdict: aggregated.verdict,
      tests_passed: aggregated.tests_passed,
      tests_total: aggregated.tests_total,
      runtime_ms: aggregated.runtime_ms,
      memory_kb: aggregated.memory_kb,
      points: aggregated.points,
      compile_output: aggregated.compile_output,
      test_summary: testSummary,
      judged_at: new Date().toISOString(),
    })
    .eq('id', submissionId);
  if (error) throw error;

  await supabaseAdmin.from('audit_log').insert({
    action: 'submission.judged',
    target: submissionId,
    meta: { backend, verdict: aggregated.verdict, tests: `${aggregated.tests_passed}/${aggregated.tests_total}` },
  });
}

export async function processSubmission(submissionId) {
  const started = Date.now();
  try {
    const { submission, problem, tests, hints } = await loadSubmissionContext(submissionId);

    // نقاط المسألة بعد خصم التلميحات اللي الطالب فتحها
    const { points: pointsAfterHints, penaltyPct } = applyHintPenalty(
      problem.points,
      hints,
      submission.hint_level,
    );

    if (tests.length === 0) {
      // مسألة بدون تستات = مشكلة في بنك المسائل مش في الحل
      await persistResult(submissionId, aggregateVerdict({ status: 'internal_error', tests: [] }, pointsAfterHints), 'none');
      await securityEvent('judge.no_tests', { submission_id: submissionId, problem_id: problem.id });
      return;
    }

    // حدود اللغة بتتطبق هنا مرة واحدة قبل أي محرك: نفس الأرقام بتروح لـJudge0
    // وللـjudge service بتاعنا، فالحل الواحد ياخد نفس الحكم على الاتنين.
    const limits = effectiveLimits({
      language: submission.language,
      time_limit_ms: problem.time_limit_ms,
      memory_limit_mb: problem.memory_limit_mb,
    });

    const result = await judgeSubmission({
      language: submission.language,
      code: submission.code,
      tests: tests.map((t) => ({
        input: t.input,
        expected_output: t.expected_output,
        is_sample: t.is_sample,
      })),
      time_limit_ms: limits.time_limit_ms,
      memory_limit_mb: limits.memory_limit_mb,
    });

    const aggregated = aggregateVerdict(result, pointsAfterHints);
    const summary = Array.isArray(result.tests) ? publicTestSummary(result.tests) : null;
    await persistResult(submissionId, aggregated, result.backend ?? 'unknown', summary);
    stats.done += 1;

    log.info('judge.finished', {
      submission_id: submissionId,
      user_id: submission.user_id,
      problem_id: problem.id,
      backend: result.backend,
      verdict: aggregated.verdict,
      tests: `${aggregated.tests_passed}/${aggregated.tests_total}`,
      hint_level: submission.hint_level,
      hint_penalty_pct: penaltyPct,
      time_limit_ms: limits.time_limit_ms,
      memory_limit_mb: limits.memory_limit_mb,
      time_multiplier: limits.applied.time_multiplier,
      duration_ms: Date.now() - started,
    });

    if (aggregated.verdict === 'accepted' && config.SIMILARITY_ENABLED) {
      // مش بنستنى كشف التشابه — التسليم خلص خلاص
      const { scanSubmission } = await import('../similarity/scan.js');
      scanSubmission(submissionId).catch((err) =>
        log.warn('similarity.scan_failed', { submission_id: submissionId, error: String(err?.message ?? err) }),
      );
    }
  } catch (err) {
    stats.failed += 1;
    log.error('judge.failed', { submission_id: submissionId, error: String(err?.message ?? err) });
    if (String(err?.code ?? '') === 'judge_integrity') {
      // رد الـ runner اتزوّر أو الحاوية ماتت بغير إذن — ده مش عطل، ده هجوم.
      await securityEvent('judge.integrity_failure', { submission_id: submissionId });
    }
    await supabaseAdmin
      .from('submissions')
      .update({ verdict: 'internal_error', judged_at: new Date().toISOString() })
      .eq('id', submissionId);
  }
}

/**
 * تصحيح تسليم جوه الطلب نفسه — للـ serverless.
 *
 * العملية على Vercel بتتجمّد بعد ما الرد يخرج، فالطابور اللي في الذاكرة
 * مش مضمون. هنا بنستنى التصحيح لحد ميزانية الوقت:
 *   • خلص في الميزانية → التسليم بقى له verdict نهائي، والرد بيقول كده.
 *   • عدّى الميزانية → بنسيب الصف pending ونرجّع deferred؛ دالة الكنس
 *     (sweepPending) هتاخده في نداء تالي.
 * مفيش إلغاء للتصحيح الجاري: لو خلص بعد ما الرد خرج، النتيجة بتتحفظ عادي
 * (الـ process بيتجمّد بس مش بيتموت فورًا)، والكنس بيتخطاه لأنه في inFlight.
 */
export async function judgeNow(submissionId, { budgetMs = config.JUDGE_INLINE_BUDGET_MS } = {}) {
  const started = Date.now();
  inFlight.add(submissionId);
  const work = processSubmission(submissionId).finally(() => inFlight.delete(submissionId));

  let timer;
  const budget = new Promise((resolve) => {
    timer = setTimeout(() => resolve({ status: 'deferred' }), remainingBudget(started, budgetMs) || 1);
    if (typeof timer.unref === 'function') timer.unref();
  });

  try {
    const result = await Promise.race([work.then(() => ({ status: 'done' })), budget]);
    return { ...result, elapsed_ms: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * كنس التسليمات اللي فضلت pending (serverless: اللي عدّت ميزانية الطلب،
 * أو اللي اتكتبت قبل ما الدالة تتجمّد). بيشتغل بميزانية وقت وبحد لعدد
 * الصفوف، وبيرجّع أرقام عشان تتشال في اللوج.
 */
export async function sweepPending({ budgetMs = 25000, limit = 5 } = {}) {
  const started = Date.now();
  const { data: rows, error } = await supabaseAdmin
    .from('submissions')
    .select('id, created_at')
    .eq('verdict', 'pending')
    // اللي لسه ماتحجزش + اللي اتحجز ونسي (العملية ماتت وهي بتصحح) — من غير
    // كده الصف يفضل pending للأبد.
    .or(`judged_at.is.null,judged_at.lt.${staleClaimIso()}`)
    .order('created_at', { ascending: true })
    .limit(limit);
  if (error) throw error;

  const candidates = (rows ?? []).filter((row) => !inFlight.has(row.id));
  let judged = 0;
  let deferred = 0;

  for (const row of candidates) {
    if (remainingBudget(started, budgetMs) < 2000) {
      deferred += 1;
      continue;
    }
    const result = await judgeNow(row.id, { budgetMs: remainingBudget(started, budgetMs) });
    if (result.status === 'done') judged += 1;
    else deferred += 1;
  }

  if (candidates.length) {
    log.info('judge.sweep', { picked: candidates.length, judged, deferred, elapsed_ms: Date.now() - started });
  }

  return { picked: candidates.length, judged, deferred, elapsed_ms: Date.now() - started };
}

function pump() {
  while (stats.running < CONCURRENCY && queue.length > 0) {
    const submissionId = queue.shift();
    stats.queued = queue.length;
    stats.running += 1;
    processSubmission(submissionId).finally(() => {
      stats.running -= 1;
      pump();
    });
  }
}

/** فيه مكان في الطابور؟ بنسأل قبل ما نعمل صف التسليم أصلًا (شوف #9). */
export function queueHasRoom() {
  return queue.length < MAX_QUEUE;
}

export function enqueueSubmission(submissionId) {
  if (queue.length >= MAX_QUEUE) {
    securityEvent('judge.queue_full', { submission_id: submissionId, queued: queue.length });
    throw new Error('طابور التصحيح مليان');
  }
  queue.push(submissionId);
  stats.queued = queue.length;
  pump();
}

export async function judgeStatus() {
  const health = await judgeBackendStatus();
  return {
    backend_preference: config.JUDGE_BACKEND,
    docker_service_up: health.ok,
    fallback_to_piston: config.JUDGE_FALLBACK_TO_PISTON,
    fallback_to_judge0: config.JUDGE_FALLBACK_TO_JUDGE0,
    piston: pistonBudgetStatus(),
    judge0: judge0BudgetStatus(),
    queue: { ...stats },
  };
}
