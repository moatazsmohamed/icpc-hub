/**
 * التسليمات — أخطر مسار في الـ API.
 *
 * الترتيب هنا مقصود:
 *   1) تسجيل دخول (requireAuth)     ← مفيش تسليم مجهول
 *   2) حد المعدل (10/دقيقة)         ← قبل أي شغل على الداتابيز
 *   3) فاليديشن للحقول              ← حجم الكود واللغة والـ UUIDs
 *   4) التأكد إن المسألة منشورة وإن المسابقة شغالة
 *   5) تسجيل الصف بحالة pending     ← الـ verdict بيتحدد في السيرفر بس
 *   6) الطابور بيصحح في الخلفية
 *
 * العميل عمره ما بيبعت verdict ولا points ولا tests. أي حقل زيادة في الـ body
 * بيتشال في الفاليديشن (zod strict في parse) — مفيش تمرير أعمدة من العميل.
 */
import { Router } from 'express';
import { checkId } from '../lib/ids.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { parse, paginationSchema, sharingSchema, submissionSchema } from '../lib/validate.js';
import { conflict, forbidden, notFound, tooMany, unavailable } from '../lib/errors.js';
import { requireAuth, isAdmin } from '../lib/auth.js';
import { submissionLimiter, recheckLimiter } from '../lib/rateLimit.js';
import { clientIp } from '../lib/sanitize.js';
import { log, securityEvent } from '../lib/logger.js';
import { durableQueueEnabled, enqueueSubmission, judgeNow, queueHasRoom } from '../judge/worker.js';
import { isServerlessEnv } from '../lib/runtime.js';
import { judgingEnabled } from '../judge/policy.js';
import { config } from '../config.js';
import { generateReview } from '../lib/codereview.js';
import { createCoach } from '../lib/coach.js';
import { canAccessContest } from '../lib/contestAccess.js';
import { SEALED_MESSAGE, loadSealedProblemIds, problemSealDecision } from '../lib/contestSeal.js';
import { loadOpenedLevel } from '../lib/hintAccess.js';
import { shouldRecheck } from '../lib/recheck.js';
import { resolveSubmissionAccess } from '../lib/submissionAccess.js';

export const submissionsRouter = Router();

submissionsRouter.post('/', requireAuth, submissionLimiter, async (req, res, next) => {
  try {
    // التصحيح مقفول على السيرفر ده (JUDGE_BACKEND=none): بنرفض قبل أي صف في
    // الداتابيز وقبل أي شغل، برسالة الواجهة تقدر تعرضها زي ما هي.
    if (!judgingEnabled(config.JUDGE_BACKEND)) {
      throw unavailable(
        'judge_disabled',
        'التصحيح مش متفعل على السيرفر ده لسه. التسليم هيتاح أول ما محرك التصحيح يتوصل، وباقي الموقع شغال عادي.',
      );
    }

    const body = parse(submissionSchema, req.body);
    const ip = clientIp(req);

    const { data: problem, error: problemError } = await supabaseAdmin
      .from('problems')
      .select('id, points, is_published')
      .eq('id', body.problem_id)
      .maybeSingle();
    if (problemError) throw problemError;
    if (!problem || !problem.is_published) throw notFound('المسألة مش موجودة');

    // مسألة مسابقة لسه مابدأتش: مفيش تسليم خالص، حتى لو المستخدم عرف الـ id
    // من برّه البنك (لينك قديم، تبويب مفتوح، أو مسابقة شافها). من غير الفحص
    // ده كان أي حد يقدر يبعت ويستنتج من عدد الاختبارات اللي عدّت.
    if (!isAdmin(req.user)) {
      const sealedIds = await loadSealedProblemIds(supabaseAdmin, { userId: req.user.id });
      if (problemSealDecision({ problemId: problem.id, sealedIds }).sealed) {
        await securityEvent('problem.sealed_submission', {
          user_id: req.user.id,
          problem_id: problem.id,
        });
        throw forbidden(SEALED_MESSAGE);
      }
    }

    if (body.contest_id) {
      const { data: contest } = await supabaseAdmin
        .from('contests')
        .select('id, start_time, end_time, is_public, created_by, team_id')
        .eq('id', body.contest_id)
        .maybeSingle();
      if (!contest) throw notFound('المسابقة مش موجودة');

      // مسابقة مش بتاعته (خاصة لمدرب تاني) = مش موجودة بالنسبة له. من غير
      // الفحص ده أي حد معاه الـ contest_id كان يبعت تسليم جواها.
      if (!(await canAccessContest(supabaseAdmin, req.user, contest))) {
        await securityEvent('contest.unauthorized_submission', {
          user_id: req.user.id,
          contest_id: contest.id,
        });
        throw notFound('المسابقة مش موجودة');
      }

      const now = Date.now();
      if (now < new Date(contest.start_time).getTime()) throw conflict('المسابقة لسه مابدأتش');
      if (now > new Date(contest.end_time).getTime()) throw conflict('المسابقة خلصت');

      const { data: link } = await supabaseAdmin
        .from('contest_problems')
        .select('problem_id')
        .eq('contest_id', body.contest_id)
        .eq('problem_id', body.problem_id)
        .maybeSingle();
      if (!link) throw notFound('المسألة مش ضمن المسابقة دي');
    }

    // التلميحات: بنقرا المستوى من سجل السيرفر (audit_log) مش من الـ body.
    // `body.hint_level` لسه مقبول في الفاليديشن للتوافق، بس بيتجاهل تمامًا —
    // من غير كده أي طالب يقرا التلميحات ويبعت 0 وياخد النقاط كاملة.
    const hintLevel = await loadOpenedLevel(supabaseAdmin, {
      userId: req.user.id,
      problemId: problem.id,
    });

    // بنسأل الطابور قبل ما نعمل الصف — من غير كده الصف بيتعمل pending وبعدين
    // الـ enqueue بيرمي، والصف يفضل pending للأبد (#9).
    if (!durableQueueEnabled() && !queueHasRoom()) {
      await securityEvent('judge.queue_full', { user_id: req.user.id });
      throw tooMany('الطابور مليان دلوقتي، جرّب تاني بعد شوية');
    }

    const { data: inserted, error: insertError } = await supabaseAdmin
      .from('submissions')
      .insert({
        user_id: req.user.id,
        problem_id: body.problem_id,
        contest_id: body.contest_id ?? null,
        language: body.language,
        code: body.code,
        verdict: 'pending',
        hint_level: hintLevel,
        client_ip: ip,
      })
      .select('id, created_at')
      .single();
    if (insertError) throw insertError;

    await supabaseAdmin.from('audit_log').insert({
      user_id: req.user.id,
      action: 'submission.created',
      target: inserted.id,
      client_ip: ip,
      meta: {
        problem_id: body.problem_id,
        contest_id: body.contest_id ?? null,
        language: body.language,
        code_bytes: Buffer.byteLength(body.code, 'utf8'),
        hint_level: hintLevel,
        hint_level_from_client: body.hint_level,
      },
    });

    log.info('submission.created', {
      submission_id: inserted.id,
      user_id: req.user.id,
      problem_id: body.problem_id,
      language: body.language,
    });

    // In the opt-in distributed mode the inserted database row IS the job.
    // No in-process enqueue, blocking judge call or external service call.
    // Dedicated workers and the guarded sweep claim it independently.
    if (durableQueueEnabled()) {
      return res.status(202).json({
        id: inserted.id,
        verdict: 'pending',
        created_at: inserted.created_at,
        message: 'التسليم اتسجل وجاري التصحيح',
      });
    }

    // serverless: مفيش عملية طويلة العمر تكمّل الطابور، فالتصحيح بيحصل هنا
    // جوه الطلب بميزانية وقت. اللي يعدّي الميزانية بيفضل pending، ودالة
    // الكنس (/api/internal/judge/sweep) بتاخده.
    if (isServerlessEnv()) {
      const inline = await judgeNow(inserted.id, { budgetMs: config.JUDGE_INLINE_BUDGET_MS });
      const { data: fresh } = await supabaseAdmin
        .from('submissions')
        .select('id, verdict, points, judged_at')
        .eq('id', inserted.id)
        .maybeSingle();

      log.info('submission.inline_judge', {
        submission_id: inserted.id,
        status: inline.status,
        elapsed_ms: inline.elapsed_ms,
      });

      return res.status(202).json({
        id: inserted.id,
        verdict: fresh?.verdict ?? 'pending',
        judged_inline: inline.status === 'done',
        created_at: inserted.created_at,
        message:
          inline.status === 'done'
            ? 'التسليم اتصحح'
            : 'التسليم اتسجل وجاري التصحيح',
      });
    }

    try {
      enqueueSubmission(inserted.id);
    } catch {
      // سباق نادر: الطابور امتلا بين الفحص والـ enqueue. الصف موجود، فبنقفله
      // بحالة نهائية بدل ما يفضل pending للأبد.
      await supabaseAdmin
        .from('submissions')
        .update({ verdict: 'internal_error', judged_at: new Date().toISOString() })
        .eq('id', inserted.id)
        .eq('verdict', 'pending')
        .is('judged_at', null);
      await securityEvent('judge.queue_full', { submission_id: inserted.id });
      throw tooMany('الطابور مليان دلوقتي، جرّب تاني بعد شوية');
    }

    res.status(202).json({
      id: inserted.id,
      verdict: 'pending',
      created_at: inserted.created_at,
      message: 'التسليم اتسجل وجاري التصحيح',
    });
  } catch (err) {
    next(err);
  }
});

submissionsRouter.get('/mine', requireAuth, async (req, res, next) => {
  try {
    const { limit, offset } = parse(paginationSchema, req.query);
    const { data, error, count } = await supabaseAdmin
      .from('submissions')
      .select('id, problem_id, contest_id, language, verdict, points, runtime_ms, tests_passed, tests_total, created_at', {
        count: 'exact',
      })
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);
    if (error) throw error;
    res.json({ items: data ?? [], total: count ?? 0, limit, offset });
  } catch (err) {
    next(err);
  }
});

submissionsRouter.get('/:id', requireAuth, async (req, res, next) => {
  try {
    // ملاحظة IDOR: بنجيب الصف بالـ id وبعدين بنفحص الصلاحية — مفيش أي
    // اعتماد على إن المستخدم "مش هيعرف" الـ id. والـ id نفسه uuid عشوائي.
    const { data: submission, error } = await supabaseAdmin
      .from('submissions')
      .select(
        'id, user_id, problem_id, contest_id, language, code, verdict, points, runtime_ms, memory_kb, tests_passed, tests_total, compile_output, test_summary, judged_at, created_at, shared_with_team, shared_at',
      )
      .eq('id', checkId(req.params.id))
      .maybeSingle();
    if (error) throw error;
    if (!submission) throw notFound('التسليم مش موجود');

    const access = await resolveSubmissionAccess(supabaseAdmin, req.user, submission);
    if (!access.canView) {
      await securityEvent('submission.idor_attempt', {
        user_id: req.user.id,
        submission_id: checkId(req.params.id),
      });
      // زميل في نفس الفريق بس صاحب التسليم ماسمحش: رسالة واضحة بدل 404
      // (هو أصلاً عارف إن التسليم موجود، فالـ 404 هنا بيضيّع عليه السبب).
      // أي حد تاني: 404، مانعرفش حد بوجود الـ id.
      if (access.teammateOfOwner) {
        throw forbidden('صاحب التسليم لسه ماسمحش لزمايله في الفريق يشوفوا التسليم ده');
      }
      throw notFound('التسليم مش موجود');
    }

    res.json(submission);
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/submissions/:id/sharing — صاحب التسليم يسمح لزمايله أو يقفل.
 *
 * ده الإذن الوحيد اللي بيفتح الكود لغير صاحبه (غير المدرب والأدمن).
 * صاحب التسليم بس هو اللي يغيّره — الأدمن مش محتاج، هو شايف كل حاجة أصلاً،
 * وسماح من حد تاني كان هيبقى قرار على كود مش بتاعه.
 */
submissionsRouter.patch('/:id/sharing', requireAuth, async (req, res, next) => {
  try {
    const body = parse(sharingSchema, req.body);

    const { data: submission, error } = await supabaseAdmin
      .from('submissions')
      .select('id, user_id, shared_with_team')
      .eq('id', checkId(req.params.id))
      .maybeSingle();
    if (error) throw error;
    // 404 مش 403: نفس قاعدة باقي المسارات، مانأكدش وجود تسليم لحد.
    if (!submission || submission.user_id !== req.user.id) throw notFound('التسليم مش موجود');

    const { data, error: updateError } = await supabaseAdmin
      .from('submissions')
      .update({
        shared_with_team: body.shared,
        shared_at: body.shared ? new Date().toISOString() : null,
      })
      .eq('id', submission.id)
      .select('id, shared_with_team, shared_at')
      .single();
    if (updateError) throw updateError;

    await supabaseAdmin.from('audit_log').insert({
      user_id: req.user.id,
      action: body.shared ? 'submission.sharing_on' : 'submission.sharing_off',
      target: submission.id,
      meta: {},
    });

    res.json(data);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/submissions/:id/review — مراجعة الكود بعد القبول (المرحلة 4).
 *
 * مقفولة افتراضيًا: لو AI_REVIEW_ENABLED=0 المسار بيرجع 403 واضح، والواجهة
 * أصلاً بتسأل /api/features قبل ما توري الزرار. التحليل نفسه محلي (بدون
 * أي نداء شبكة ولا مفتاح API) — شوف lib/codereview.js.
 *
 * الصلاحية: صاحب التسليم بس (أو أدمن)، والتسليم لازم يكون مقبول.
 */
submissionsRouter.post('/:id/review', requireAuth, async (req, res, next) => {
  try {
    if (!config.AI_REVIEW_ENABLED) {
      // مش 403: مفيش صلاحية ناقصة، الميزة نفسها مش متظبطة على السيرفر ده.
      throw unavailable(
        'feature_disabled',
        'مراجعة الكود مش مفعّلة على السيرفر ده. لو أنت مسؤول المنصة: شغّلها بـ AI_REVIEW_ENABLED=1.',
      );
    }

    const { data: submission, error } = await supabaseAdmin
      .from('submissions')
      .select('id, user_id, language, code, verdict')
      .eq('id', checkId(req.params.id))
      .maybeSingle();
    if (error) throw error;
    if (!submission) throw notFound('التسليم مش موجود');

    // نفس منطق الـ IDOR: 404 مش 403 لو مش بتاعه، عشان ما نأكدش وجود الصف
    if (submission.user_id !== req.user.id && !isAdmin(req.user)) throw notFound('التسليم مش موجود');
    if (submission.verdict !== 'accepted') throw conflict('المراجعة بتظهر بعد قبول التسليم');

    const review = generateReview({ code: submission.code, language: submission.language });

    await supabaseAdmin.from('audit_log').insert({
      user_id: req.user.id,
      action: 'submission.reviewed',
      target: submission.id,
      meta: { engine: review.generated_by },
    });

    res.json({ submission_id: submission.id, ...review });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/submissions/:id/coach — المدرب الذكي بعد التسليم.
 *
 * بيشرح ليه الحل وقع، وموضوع يراجعه، وخطوة جاية. **مفيش أي بيانات تستات**:
 * المدخلات أعداد مجمّعة (عدّى كام من كام) والموضوع واللغة بس.
 * الصلاحية: صاحب التسليم أو أدمن — 404 لو مش بتاعه (نفس منطق الـIDOR).
 */
submissionsRouter.get('/:id/coach', requireAuth, async (req, res, next) => {
  try {
    const { data: submission, error } = await supabaseAdmin
      .from('submissions')
      .select('id, user_id, language, verdict, tests_passed, tests_total, problem_id, problems(topic, difficulty)')
      .eq('id', checkId(req.params.id))
      .maybeSingle();
    if (error) throw error;
    if (!submission) throw notFound('التسليم مش موجود');
    if (submission.user_id !== req.user.id && !isAdmin(req.user)) throw notFound('التسليم مش موجود');

    const coach = createCoach({
      provider: config.COACH_PROVIDER,
      apiKey: config.COACH_PROVIDER === 'gemini' ? config.GEMINI_API_KEY ?? '' : config.GROQ_API_KEY ?? '',
      model: config.COACH_MODEL ?? '',
    });
    const feedback = await coach.coach({
      verdict: submission.verdict,
      testsPassed: submission.tests_passed,
      testsTotal: submission.tests_total,
      topic: submission.problems?.topic ?? '',
      difficulty: submission.problems?.difficulty ?? '',
      language: submission.language,
    });

    res.json({ submission_id: submission.id, ...feedback });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/submissions/:id/recheck
 *
 * التسليم اللي فضل pending (عدّى ميزانية وقت الطلب، أو العملية اتجمّدت) بيتاخد
 * تاني لما صاحبه يطلب — من غير cron ومن غير ما نطلب من الطالب يعمل حاجة.
 * الحجز على judged_at شرطي، فلو حد تاني بيصححه دلوقتي الطلب بيرجع زي ما هو.
 */
submissionsRouter.post('/:id/recheck', requireAuth, recheckLimiter, async (req, res, next) => {
  try {
    if (!judgingEnabled(config.JUDGE_BACKEND)) {
      throw unavailable(
        'judge_disabled',
        'التصحيح مش متفعل على السيرفر ده لسه. التسليم هيتاح أول ما محرك التصحيح يتوصل، وباقي الموقع شغال عادي.',
      );
    }

    const { data: row, error } = await supabaseAdmin
      .from('submissions')
      .select('id, user_id, verdict, judged_at, created_at')
      .eq('id', checkId(req.params.id))
      .maybeSingle();
    if (error) throw error;
    if (!row) throw notFound('التسليم مش موجود');
    if (row.user_id !== req.user.id && !isAdmin(req.user)) throw notFound('التسليم مش موجود');

    const readFresh = async () => {
      const { data: fresh } = await supabaseAdmin
        .from('submissions')
        .select('id, verdict, judged_at')
        .eq('id', row.id)
        .maybeSingle();
      return fresh ?? { id: row.id, verdict: row.verdict, judged_at: row.judged_at };
    };

    // Separate workers recover stale leases by DB time, without relying on
    // student polling or API clocks. Preserve the old response shape.
    if (durableQueueEnabled() || !shouldRecheck(row)) {
      const fresh = await readFresh();
      return res.json({ id: fresh.id, verdict: fresh.verdict, claimed: false });
    }

    // judgeNow acquires the same DB lease as inline work, the local queue and
    // the sweep. We must not claim twice here or bypass the fenced write.
    const result = await judgeNow(row.id, { budgetMs: config.JUDGE_INLINE_BUDGET_MS });
    const fresh = await readFresh();
    log.info('submission.recheck', {
      submission_id: row.id,
      status: result.status,
      elapsed_ms: result.elapsed_ms,
      verdict: fresh.verdict,
    });
    res.json({
      id: fresh.id,
      verdict: fresh.verdict,
      claimed: result.claimed,
      judged_inline: result.status === 'done',
    });
  } catch (err) {
    next(err);
  }
});
