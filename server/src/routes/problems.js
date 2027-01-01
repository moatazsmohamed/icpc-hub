/**
 * بنك المسائل — قراءة بس.
 * ملاحظة أمنية: الاستعلامات هنا محددة الأعمدة بالاسم، وعمرها ما بترجع
 * problem_tests المخفية ولا problem_solutions غير المنشورة.
 */
import { Router } from 'express';
import { supabaseAdmin } from '../lib/supabase.js';
import { parse, problemFilterSchema } from '../lib/validate.js';
import { conflict, forbidden, notFound } from '../lib/errors.js';
import { optionalAuth, requireAuth, isAdmin } from '../lib/auth.js';
import { submissionLimiter } from '../lib/rateLimit.js';
import { clientIp, searchTerm } from '../lib/sanitize.js';
import { SEALED_MESSAGE, loadRunningContestProblemIds, loadSealedProblemIds, problemSealDecision } from '../lib/contestSeal.js';
import { log } from '../lib/logger.js';
import { remember } from '../lib/microCache.js';
import { createHash } from 'node:crypto';
import {
  HINT_ACTION,
  hintPenaltyPct,
  loadOpenedLevel,
  nextHintLevel,
  openedHints,
} from '../lib/hintAccess.js';

export const problemsRouter = Router();

const LIST_COLUMNS =
  'id, slug, code, title, title_en, topic, difficulty, points, source, tags, time_limit_ms, memory_limit_mb';

problemsRouter.get('/', optionalAuth, async (req, res, next) => {
  try {
    const query = parse(problemFilterSchema, req.query);

    // مسائل مسابقة لسه مابدأتش: بتظهر في البنك **ومحسوبة في الإجمالي**، لكن
    // متعلّمة `sealed: true` عشان الواجهة تقول «مقفولة لحد بداية المسابقة».
    // القرار (معتز): رقم واحد موحّد في كل مكان؛ مسألة موجودة في القاعدة مايصحّ
    // تختفي من العد. النص والتلميحات والتستات تفضل مقفولة زي ما هي —
    // القفل الحقيقي في مسار المسألة نفسه (problemSealDecision).
    // القفل بيتحسب لكل مستخدم (وضع الفريق بيفتح مسائل لفريقه)، والقرار:
    // المقفولة بتظهر في البنك متعلّمة `sealed` ومحسوبة في الإجمالي.
    // المسابقات القادمة وقايمة مسائلها = استعلامين على كل طلب بنك مسائل.
    // كاش ٢٠ ثانية بيفصلهم. القفل الحقيقي (نص المسألة وتستاتها) بيتفحص في
    // مسار /:slug نفسه من غير كاش، فاللي بيتأخر هنا هو العلامة البصرية بس.
    const sealedIds = await remember(
      `sealed:${isAdmin(req.user) ? 'admin' : (req.user?.id ?? 'anon')}`,
      () =>
        loadSealedProblemIds(supabaseAdmin, {
          userId: req.user?.id ?? null,
          isAdminUser: isAdmin(req.user),
        }),
      { ttlMs: 20_000, max: 60 },
    );

    let builder = supabaseAdmin
      .from('problems')
      .select(LIST_COLUMNS, { count: 'exact' })
      .eq('is_published', true);

    builder = builder
      // الترتيب لازم يكون حتمي: كود المسألة (A، B، …) متكرر على عشرات المسائل،
      // و`code` لوحده بيخلي Postgres يرجّع الصفوف بترتيب مختلف بين صفحة وصفحة،
      // فالصفحات بتكرر مسائل وتفوت مسائل تانية. `id` بيكسر التعادل.
      .order('code', { ascending: true })
      .order('id', { ascending: true })
      .range(query.offset, query.offset + query.limit - 1);

    if (query.topic) builder = builder.eq('topic', query.topic);
    if (query.difficulty) builder = builder.eq('difficulty', query.difficulty);
    // البحث بيغطي العنوان العربي والإنجليزي — الفريق الإنجليزي بيدوّر بالإنجليزي.
    if (query.q) {
      const term = searchTerm(query.q);
      if (term) builder = builder.or(`title.ilike.%${term}%,title_en.ilike.%${term}%`);
    }

    const { data, error, count } = await builder;
    if (error) throw error;

    let items = data ?? [];
    let solvedIds = new Set();
    if (req.user && items.length) {
      const { data: accepted } = await supabaseAdmin
        .from('submissions')
        .select('problem_id')
        .eq('user_id', req.user.id)
        .eq('verdict', 'accepted')
        .in('problem_id', items.map((p) => p.id));
      solvedIds = new Set((accepted ?? []).map((row) => row.problem_id));
    }

    // نسبة الحل لكل مسألة — محسوبة من التسليمات الفعلية، مش رقم مكتوب في الداتا.
    // استعلام واحد لكل المسائل المعروضة (الحد 100 مسألة) وبيتجمّع في الذاكرة.
    const totals = new Map();
    if (items.length) {
      const ids = items.map((p) => p.id);
      // مفتاح قصير ثابت لنفس مجموعة المسائل (المفتاح الطويل بيكبّر الخريطة من غير داعي).
      const key = `acceptance:${createHash('sha1').update([...ids].sort().join(',')).digest('hex').slice(0, 16)}`;
      const cached = await remember(
        key,
        async () => {
          const { data: submissions } = await supabaseAdmin
            .from('submissions')
            .select('problem_id, verdict')
            .in('problem_id', ids);
          const acc = new Map();
          for (const row of submissions ?? []) {
            const entry = acc.get(row.problem_id) ?? { attempts: 0, accepted: 0 };
            entry.attempts += 1;
            if (row.verdict === 'accepted') entry.accepted += 1;
            acc.set(row.problem_id, entry);
          }
          return [...acc.entries()];
        },
        { ttlMs: 15_000, max: 40 },
      );
      for (const [problemId, entry] of cached) totals.set(problemId, entry);
    }

    let rows = items.map((p) => {
      const entry = totals.get(p.id) ?? { attempts: 0, accepted: 0 };
      return {
        ...p,
        // مقفولة = مسألة مسابقة لسه مابدأتش. بتظهر في القايمة وبتتحسب،
        // وبس فتحها بيرجّع رسالة القفل.
        sealed: sealedIds.has(p.id),
        solved: solvedIds.has(p.id),
        attempts: entry.attempts,
        accepted: entry.accepted,
        acceptance_rate: entry.attempts ? Math.round((entry.accepted / entry.attempts) * 100) : null,
      };
    });
    if (query.solved === 'yes') rows = rows.filter((p) => p.solved);
    if (query.solved === 'no') rows = rows.filter((p) => !p.solved);

    res.json({ items: rows, total: count ?? rows.length, limit: query.limit, offset: query.offset });
  } catch (err) {
    next(err);
  }
});

problemsRouter.get('/:slug', optionalAuth, async (req, res, next) => {
  try {
    const { data: problem, error } = await supabaseAdmin
      .from('problems')
      .select(
        `${LIST_COLUMNS}, statement_ar, statement_en, input_format, input_format_en, output_format, output_format_en, constraints, constraints_en, is_published`,
      )
      .eq('slug', req.params.slug)
      .maybeSingle();
    if (error) throw error;
    if (!problem || (!problem.is_published && !isAdmin(req.user))) throw notFound('المسألة مش موجودة');

    // مسألة مسابقة لسه مابدأتش: مفيش نص ولا أمثلة ولا تلميحات لحد غير الأدمن.
    const [sealedIds, runningIds, samplesAndHints] = await Promise.all([
      loadSealedProblemIds(supabaseAdmin, { userId: req.user?.id ?? null, isAdminUser: isAdmin(req.user) }),
      // مسائل المسابقات الشغالة: الشرح بيتخفي عنها (شوف تحت).
      isAdmin(req.user) ? Promise.resolve(new Set()) : loadRunningContestProblemIds(supabaseAdmin),
      Promise.all([
        supabaseAdmin
          .from('problem_tests')
          .select('ordinal, input, expected_output, explanation_ar, explanation_en')
          .eq('problem_id', problem.id)
          .eq('is_sample', true)
          .order('ordinal'),
        supabaseAdmin
          .from('problem_hints')
          .select('level, title, text, penalty_pct')
          .eq('problem_id', problem.id)
          .order('level'),
      ]),
    ]);
    if (problemSealDecision({ problemId: problem.id, sealedIds }).sealed) throw forbidden(SEALED_MESSAGE);
    const [{ data: samples }, { data: hints }] = samplesAndHints;

    // التلميحات: نص التلميح مايظهرش غير لو اتفتح فعلًا، والفتح مسجّل في
    // السيرفر (audit_log). اللي بيتبعت للعميل = المفتوح بس + العدد الكلي.
    const openedLevel = req.user ? await loadOpenedLevel(supabaseAdmin, { userId: req.user.id, problemId: problem.id }) : 0;
    const visibleHints = openedHints(hints ?? [], openedLevel);

    // الشرح: صف واحد لكل مسألة. المسألة المقفولة خرجت فوق بـ403، فالشرح
    // مش بيسبق المسابقة. لو الجدول لسه مش موجود (داتابيز قديمة) بنرجّع null.
    const { data: editorial } = await supabaseAdmin
      .from('editorials')
      .select('idea, solution, time_complexity, memory_complexity, pitfalls')
      .eq('problem_id', problem.id)
      .maybeSingle();

    // نسبة الحل من التسليمات الفعلية (مجاميع بس — مفيش أي بيانات تسليم)
    const [{ count: attempts }, { count: accepted }] = await Promise.all([
      supabaseAdmin.from('submissions').select('id', { count: 'exact', head: true }).eq('problem_id', problem.id),
      supabaseAdmin
        .from('submissions')
        .select('id', { count: 'exact', head: true })
        .eq('problem_id', problem.id)
        .eq('verdict', 'accepted'),
    ]);

    res.json({
      ...problem,
      attempts: attempts ?? 0,
      accepted: accepted ?? 0,
      acceptance_rate: attempts ? Math.round(((accepted ?? 0) / attempts) * 100) : null,
      // الشرح بلغتين: الواجهة بتعرض اللي يخص لغة المستخدم، ولو مفيش بترجع للعربي.
      samples: (samples ?? []).map((s) => ({
        input: s.input,
        output: s.expected_output,
        explanation_ar: s.explanation_ar ?? null,
        explanation_en: s.explanation_en ?? null,
      })),
      // المفتوح بس — ونصوص التلميحات المقفولة ما بتخرجش من السيرفر خالص.
      hints: visibleHints,
      hints_total: (hints ?? []).length,
      hints_opened_level: openedLevel,
      hints_penalty_pct: hintPenaltyPct(hints ?? [], openedLevel),
      // الشرح مايظهرش أثناء مسابقة جارية: الفكرة والحل خطوة بخطوة = تسريب
      // للمتسابقين (نفس منطق قفل المسألة قبل البداية، والتلميحات بمستوى مفتوح).
      editorial: editorial && !runningIds.has(problem.id)
        ? {
            idea: editorial.idea,
            solution: editorial.solution,
            time_complexity: editorial.time_complexity ?? null,
            memory_complexity: editorial.memory_complexity ?? null,
            pitfalls: Array.isArray(editorial.pitfalls) ? editorial.pitfalls : [],
          }
        : null,
    });
  } catch (err) {
    next(err);
  }
});

problemsRouter.get('/:slug/stats', optionalAuth, async (req, res, next) => {
  try {
    const { data: problem, error } = await supabaseAdmin
      .from('problems')
      .select('id, points')
      .eq('slug', req.params.slug)
      .eq('is_published', true)
      .maybeSingle();
    if (error) throw error;
    if (!problem) throw notFound('المسألة مش موجودة');

    // نفس قفل المسابقة اللي على /:slug و/:slug/hints: مسألة لسه مابدأتش
    // مايطلعش إحصاؤها كمان. من غير الفحص ده المسار (من غير تسجيل دخول)
    // كان يأكد وجود المسألة ويرجّع الـid الداخلي وعدد المحاولات والقبول.
    if (!isAdmin(req.user)) {
      const sealedIds = await loadSealedProblemIds(supabaseAdmin, { userId: req.user?.id ?? null });
      if (problemSealDecision({ problemId: problem.id, sealedIds }).sealed) {
        throw forbidden(SEALED_MESSAGE);
      }
    }

    const [{ count: attempts }, { count: accepted }] = await Promise.all([
      supabaseAdmin.from('submissions').select('id', { count: 'exact', head: true }).eq('problem_id', problem.id),
      supabaseAdmin
        .from('submissions')
        .select('id', { count: 'exact', head: true })
        .eq('problem_id', problem.id)
        .eq('verdict', 'accepted'),
    ]);

    const total = attempts ?? 0;
    res.json({
      problem_id: problem.id,
      attempts: total,
      accepted: accepted ?? 0,
      acceptance_rate: total ? Math.round(((accepted ?? 0) / total) * 100) : null,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/problems/:slug/hints — فتح التلميح اللي بعده.
 *
 * السيرفر هو اللي بيحدد المستوى (مش العميل)، وبيسجّل الفتح في audit_log قبل
 * ما يرجّع النص. عشان كده الخصم مايتخطاش: التسليم بيقرا من السجل ده.
 */
problemsRouter.post('/:slug/hints', requireAuth, submissionLimiter, async (req, res, next) => {
  try {
    const { data: problem, error } = await supabaseAdmin
      .from('problems')
      .select('id, slug, is_published')
      .eq('slug', req.params.slug)
      .maybeSingle();
    if (error) throw error;
    if (!problem || (!problem.is_published && !isAdmin(req.user))) throw notFound('المسألة مش موجودة');

    // مسألة مسابقة لسه مابدأتش: التلميحات زي النص بالظبط — مقفولة لحد
    // البداية (كان أي مسجّل يقدر يفتح تلميحاتها من هنا من غير القفل ده).
    if (!isAdmin(req.user)) {
      const sealedIds = await loadSealedProblemIds(supabaseAdmin, { userId: req.user?.id ?? null });
      if (problemSealDecision({ problemId: problem.id, sealedIds }).sealed) {
        throw forbidden(SEALED_MESSAGE);
      }
    }

    const { data: hints, error: hintsError } = await supabaseAdmin
      .from('problem_hints')
      .select('level, title, text, penalty_pct')
      .eq('problem_id', problem.id)
      .order('level');
    if (hintsError) throw hintsError;

    const openedLevel = await loadOpenedLevel(supabaseAdmin, { userId: req.user.id, problemId: problem.id });
    const level = nextHintLevel({ hints: hints ?? [], openedLevel });
    if (level === null) throw conflict('كل التلميحات مفتوحة خلاص');

    const hint = (hints ?? []).find((row) => Number(row.level) === level);
    if (!hint) throw notFound('التلميح مش موجود');

    const { error: logError } = await supabaseAdmin.from('audit_log').insert({
      user_id: req.user.id,
      action: HINT_ACTION,
      target: problem.id,
      client_ip: clientIp(req),
      meta: { level, problem_id: problem.id, problem_slug: problem.slug },
    });
    if (logError) throw logError;

    log.info('hint.opened', { user_id: req.user.id, problem_id: problem.id, level });

    res.status(201).json({
      level,
      title: hint.title,
      text: hint.text,
      penalty_pct: hint.penalty_pct ?? 0,
      opened_level: level,
      hints_total: (hints ?? []).length,
      penalty_total_pct: hintPenaltyPct(hints ?? [], level),
    });
  } catch (err) {
    next(err);
  }
});

problemsRouter.get('/:slug/solution', requireAuth, async (req, res, next) => {
  try {
    const { data: problem } = await supabaseAdmin
      .from('problems')
      .select('id, is_published')
      .eq('slug', req.params.slug)
      .maybeSingle();
    if (!problem || (!problem.is_published && !isAdmin(req.user))) throw notFound('المسألة مش موجودة');

    // نفس قفل المسابقة: حل مسألة لسه مابدأتش مايظهرش حتى للي حلّها في البنك
    if (!isAdmin(req.user)) {
      const sealedIds = await loadSealedProblemIds(supabaseAdmin, { userId: req.user?.id ?? null });
      if (problemSealDecision({ problemId: problem.id, sealedIds }).sealed) {
        throw forbidden(SEALED_MESSAGE);
      }
    }

    if (!isAdmin(req.user)) {
      const { count } = await supabaseAdmin
        .from('submissions')
        .select('id', { count: 'exact', head: true })
        .eq('problem_id', problem.id)
        .eq('user_id', req.user.id)
        .eq('verdict', 'accepted');
      if (!count) {
        return res.status(403).json({
          error: { code: 'forbidden', message: 'الحل بيظهر بعد ما تحل المسألة' },
        });
      }
    }

    const { data: solutions, error } = await supabaseAdmin
      .from('problem_solutions')
      .select('language, code')
      .eq('problem_id', problem.id)
      .eq('is_published', true);
    if (error) throw error;

    res.json({ solutions: solutions ?? [] });
  } catch (err) {
    next(err);
  }
});
