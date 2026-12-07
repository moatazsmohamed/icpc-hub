/**
 * بنك المسائل — قراءة بس.
 * ملاحظة أمنية: الاستعلامات هنا محددة الأعمدة بالاسم، وعمرها ما بترجع
 * problem_tests المخفية ولا problem_solutions غير المنشورة.
 */
import { Router } from 'express';
import { supabaseAdmin } from '../lib/supabase.js';
import { parse, problemFilterSchema } from '../lib/validate.js';
import { notFound } from '../lib/errors.js';
import { optionalAuth, requireAuth, isAdmin } from '../lib/auth.js';

export const problemsRouter = Router();

const LIST_COLUMNS =
  'id, slug, code, title, title_en, topic, difficulty, points, source, tags, time_limit_ms, memory_limit_mb';

problemsRouter.get('/', optionalAuth, async (req, res, next) => {
  try {
    const query = parse(problemFilterSchema, req.query);

    let builder = supabaseAdmin
      .from('problems')
      .select(LIST_COLUMNS, { count: 'exact' })
      .eq('is_published', true)
      .order('code', { ascending: true })
      .range(query.offset, query.offset + query.limit - 1);

    if (query.topic) builder = builder.eq('topic', query.topic);
    if (query.difficulty) builder = builder.eq('difficulty', query.difficulty);
    if (query.q) builder = builder.ilike('title', `%${query.q.replace(/[%_\\]/g, '')}%`);

    const { data, error, count } = await builder;
    if (error) throw error;

    const items = data ?? [];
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
      const { data: submissions } = await supabaseAdmin
        .from('submissions')
        .select('problem_id, verdict')
        .in('problem_id', items.map((p) => p.id));
      for (const row of submissions ?? []) {
        const entry = totals.get(row.problem_id) ?? { attempts: 0, accepted: 0 };
        entry.attempts += 1;
        if (row.verdict === 'accepted') entry.accepted += 1;
        totals.set(row.problem_id, entry);
      }
    }

    let rows = items.map((p) => {
      const entry = totals.get(p.id) ?? { attempts: 0, accepted: 0 };
      return {
        ...p,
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
      .select(`${LIST_COLUMNS}, statement_ar, input_format, output_format, constraints, is_published`)
      .eq('slug', req.params.slug)
      .maybeSingle();
    if (error) throw error;
    if (!problem || (!problem.is_published && !isAdmin(req.user))) throw notFound('المسألة مش موجودة');

    const [{ data: samples }, { data: hints }] = await Promise.all([
      supabaseAdmin
        .from('problem_tests')
        .select('ordinal, input, expected_output')
        .eq('problem_id', problem.id)
        .eq('is_sample', true)
        .order('ordinal'),
      supabaseAdmin
        .from('problem_hints')
        .select('level, title, text, penalty_pct')
        .eq('problem_id', problem.id)
        .order('level'),
    ]);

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
      samples: (samples ?? []).map((s) => ({ input: s.input, output: s.expected_output })),
      hints: hints ?? [],
    });
  } catch (err) {
    next(err);
  }
});

problemsRouter.get('/:slug/stats', async (req, res, next) => {
  try {
    const { data: problem, error } = await supabaseAdmin
      .from('problems')
      .select('id, points')
      .eq('slug', req.params.slug)
      .eq('is_published', true)
      .maybeSingle();
    if (error) throw error;
    if (!problem) throw notFound('المسألة مش موجودة');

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

problemsRouter.get('/:slug/solution', requireAuth, async (req, res, next) => {
  try {
    const { data: problem } = await supabaseAdmin
      .from('problems')
      .select('id')
      .eq('slug', req.params.slug)
      .maybeSingle();
    if (!problem) throw notFound('المسألة مش موجودة');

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
