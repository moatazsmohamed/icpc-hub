/**
 * مسارات لوحة الإدارة — كلها أدمن بس.
 *
 * الحماية على مستوى الراوتر نفسه (`adminRouter.use`)، مش على كل مسار لوحده:
 * أي مسار بيتضاف هنا بعدين بيبقى محمي تلقائيًا، ومستحيل تنسى تحطي الشرط.
 *
 * كل النداءات بتعدي على السيرفر بمفتاح service_role — المتصفح عمره ما بيكلم
 * PostgREST مباشرة، فالـ RLS مش خط الدفاع الوحيد هنا.
 */
import { Router } from 'express';
import { selectAllRows, supabaseAdmin } from '../lib/supabase.js';
import { requireAuth, requireRole } from '../lib/auth.js';
import { badRequest, notFound } from '../lib/errors.js';
import {
  adminContestPatchSchema,
  adminContestProblemsSchema,
  adminContestSchema,
  adminProblemPatchSchema,
  parse,
} from '../lib/validate.js';
import {
  contestListRow,
  contestProblemRows,
  contestWindowOk,
  countByProblem,
  duplicateProblemIds,
  pickProblemPatch,
  problemListRow,
} from '../lib/admin.js';
import { clientIp } from '../lib/sanitize.js';
import { log } from '../lib/logger.js';

export const adminRouter = Router();

// الترتيب مهم: لازم جلسة، وبعدها الدور، وبعد كده أي مسار.
adminRouter.use(requireAuth, requireRole('admin'));

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function checkId(id, label = 'المعرّف') {
  if (!UUID_RE.test(String(id ?? ''))) throw badRequest(`${label} مش صالح`);
  return id;
}

/** سطر في audit_log لكل تعديل إداري. الفشل هنا مايوقفش العملية. */
async function audit(req, action, target) {
  try {
    await supabaseAdmin.from('audit_log').insert({
      user_id: req.user.id,
      action,
      target: target ? String(target).slice(0, 200) : null,
      client_ip: clientIp(req) ?? null,
    });
  } catch (err) {
    log.warn('admin.audit_failed', { action, error: String(err?.message ?? err) });
  }
}

/* ============================ المسائل ============================ */

adminRouter.get('/problems', async (_req, res, next) => {
  try {
    // العدّادات بتتحسب من كل الصفوف: problem_tests عدّى 1000 صف، والرد الواحد
    // من PostgREST بيقصّ عند 1000 — من غير الصفحات دي مسائل كتير بتطلع 0.
    const [problems, tests, hints] = await Promise.all([
      selectAllRows(() =>
        supabaseAdmin
          .from('problems')
          .select('id, slug, title, topic, difficulty, points, is_published, created_at, updated_at')
          .order('created_at', { ascending: true })
          .order('id', { ascending: true }),
      ),
      selectAllRows(() =>
        supabaseAdmin.from('problem_tests').select('id, problem_id').order('id', { ascending: true }),
      ),
      selectAllRows(() =>
        supabaseAdmin.from('problem_hints').select('id, problem_id').order('id', { ascending: true }),
      ),
    ]);

    const testCounts = countByProblem(tests);
    const hintCounts = countByProblem(hints);
    const items = problems.map((p) =>
      problemListRow(p, { tests: testCounts.get(p.id) ?? 0, hints: hintCounts.get(p.id) ?? 0 }),
    );

    res.json({
      items,
      totals: {
        problems: items.length,
        published: items.filter((p) => p.is_published).length,
        drafts: items.filter((p) => !p.is_published).length,
        tests: items.reduce((sum, p) => sum + p.tests_total, 0),
      },
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/problems/:id', async (req, res, next) => {
  try {
    const id = checkId(req.params.id, 'معرّف المسألة');
    const [{ data: problem, error }, { data: tests }, { data: hints }] = await Promise.all([
      supabaseAdmin.from('problems').select('*').eq('id', id).maybeSingle(),
      supabaseAdmin
        .from('problem_tests')
        .select('id, ordinal, input, expected_output, is_sample')
        .eq('problem_id', id)
        .order('ordinal', { ascending: true }),
      supabaseAdmin
        .from('problem_hints')
        .select('id, level, text, penalty_pct, is_published')
        .eq('problem_id', id)
        .order('level', { ascending: true }),
    ]);
    if (error) throw error;
    if (!problem) throw notFound('المسألة مش موجودة');

    res.json({ problem, tests: tests ?? [], hints: hints ?? [] });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/problems/:id', async (req, res, next) => {
  try {
    const id = checkId(req.params.id, 'معرّف المسألة');
    const patch = pickProblemPatch(parse(adminProblemPatchSchema, req.body));
    if (Object.keys(patch).length === 0) throw badRequest('مفيش حاجة تتعدّل');
    patch.updated_at = new Date().toISOString();

    const { data: before } = await supabaseAdmin
      .from('problems')
      .select('id, is_published')
      .eq('id', id)
      .maybeSingle();
    if (!before) throw notFound('المسألة مش موجودة');

    const { data, error } = await supabaseAdmin
      .from('problems')
      .update(patch)
      .eq('id', id)
      .select('id, slug, title, topic, difficulty, points, is_published, updated_at')
      .maybeSingle();
    if (error) throw error;
    if (!data) throw notFound('المسألة مش موجودة');

    if (Object.prototype.hasOwnProperty.call(patch, 'is_published') && patch.is_published !== before.is_published) {
      await audit(req, patch.is_published ? 'admin.problem_published' : 'admin.problem_unpublished', id);
    } else {
      await audit(req, 'admin.problem_updated', id);
    }

    res.json({ problem: data });
  } catch (err) {
    next(err);
  }
});

/* ============================ المسابقات ============================ */

async function loadContestRows() {
  const [{ data: contests, error }, { data: links, error: linkError }] = await Promise.all([
    supabaseAdmin
      .from('contests')
      .select('id, slug, name, start_time, end_time, freeze_minutes, is_public, created_at')
      .order('start_time', { ascending: false }),
    supabaseAdmin
      .from('contest_problems')
      .select('contest_id, problem_id, code, ordinal, problem:problems(title, slug)')
      .order('ordinal', { ascending: true }),
  ]);
  if (error) throw error;
  if (linkError) throw linkError;

  const byContest = new Map();
  for (const link of links ?? []) {
    const list = byContest.get(link.contest_id) ?? [];
    list.push({
      problem_id: link.problem_id,
      code: link.code,
      ordinal: link.ordinal,
      title: link.problem?.title ?? null,
      slug: link.problem?.slug ?? null,
    });
    byContest.set(link.contest_id, list);
  }

  return (contests ?? []).map((c) => contestListRow(c, byContest.get(c.id) ?? []));
}

adminRouter.get('/contests', async (_req, res, next) => {
  try {
    const items = await loadContestRows();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/contests', async (req, res, next) => {
  try {
    const body = parse(adminContestSchema, req.body);
    const { data, error } = await supabaseAdmin
      .from('contests')
      .insert({
        slug: body.slug,
        name: body.name,
        start_time: body.start_time,
        end_time: body.end_time,
        freeze_minutes: body.freeze_minutes,
        is_public: body.is_public,
        created_by: req.user.id,
      })
      .select('id, slug, name, start_time, end_time, freeze_minutes, is_public')
      .maybeSingle();
    if (error) {
      // 23505 = الـ slug مستخدم قبل كده
      if (String(error.code) === '23505') throw badRequest('الـ slug ده مستخدم في مسابقة تانية');
      throw error;
    }

    await audit(req, 'admin.contest_created', data?.id);
    res.status(201).json({ contest: contestListRow(data, []) });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/contests/:id', async (req, res, next) => {
  try {
    const id = checkId(req.params.id, 'معرّف المسابقة');
    const patch = parse(adminContestPatchSchema, req.body);

    const { data: existing } = await supabaseAdmin
      .from('contests')
      .select('id, slug, name, start_time, end_time, freeze_minutes, is_public')
      .eq('id', id)
      .maybeSingle();
    if (!existing) throw notFound('المسابقة مش موجودة');

    const merged = { ...existing, ...patch };
    if (!contestWindowOk(merged.start_time, merged.end_time)) {
      throw badRequest('وقت النهاية لازم يكون بعد وقت البداية');
    }

    const { data, error } = await supabaseAdmin
      .from('contests')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('id, slug, name, start_time, end_time, freeze_minutes, is_public')
      .maybeSingle();
    if (error) throw error;

    await audit(req, 'admin.contest_updated', id);
    res.json({ contest: contestListRow(data, []) });
  } catch (err) {
    next(err);
  }
});

adminRouter.put('/contests/:id/problems', async (req, res, next) => {
  try {
    const id = checkId(req.params.id, 'معرّف المسابقة');
    const { problem_ids: problemIds } = parse(adminContestProblemsSchema, req.body);

    const { data: contest } = await supabaseAdmin.from('contests').select('id').eq('id', id).maybeSingle();
    if (!contest) throw notFound('المسابقة مش موجودة');

    const dupes = duplicateProblemIds(problemIds);
    if (dupes.length) throw badRequest('فيه مسألة مكررة في الاختيار');

    if (problemIds.length) {
      const { data: found, error: findError } = await supabaseAdmin
        .from('problems')
        .select('id')
        .in('id', problemIds);
      if (findError) throw findError;
      if ((found ?? []).length !== problemIds.length) throw badRequest('فيه مسألة مش موجودة');
    }

    const { error: clearError } = await supabaseAdmin
      .from('contest_problems')
      .delete()
      .eq('contest_id', id);
    if (clearError) throw clearError;

    const rows = contestProblemRows(problemIds);
    if (rows.length) {
      const { error: insertError } = await supabaseAdmin
        .from('contest_problems')
        .insert(rows.map((row) => ({ ...row, contest_id: id })));
      if (insertError) throw insertError;
    }

    await audit(req, 'admin.contest_problems_set', id);
    const items = await loadContestRows();
    res.json({ contest: items.find((c) => c.id === id) ?? null });
  } catch (err) {
    next(err);
  }
});
