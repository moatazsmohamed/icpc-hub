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
import { badRequest, conflict, notFound } from '../lib/errors.js';
import {
  adminContestPatchSchema,
  adminContestProblemsSchema,
  adminContestSchema,
  adminProblemPatchSchema,
  adminUserRoleSchema,
  parse,
} from '../lib/validate.js';
import { roleChangeDecision } from '../lib/roleChange.js';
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
import { buildIntegrityReport } from '../lib/integrity.js';
import { balloonQueue } from '../lib/contestLive.js';

export const adminRouter = Router();

// الترتيب مهم: لازم جلسة، وبعدها الدور، وبعد كده أي مسار.
adminRouter.use(requireAuth, requireRole('admin'));

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function checkId(id, label = 'المعرّف') {
  if (!UUID_RE.test(String(id ?? ''))) throw badRequest(`${label} مش صالح`);
  return id;
}

/** سطر في audit_log لكل تعديل إداري. الفشل هنا مايوقفش العملية. */
async function audit(req, action, target, meta) {
  try {
    await supabaseAdmin.from('audit_log').insert({
      user_id: req.user.id,
      action,
      target: target ? String(target).slice(0, 200) : null,
      client_ip: clientIp(req) ?? null,
      ...(meta ? { meta } : {}),
    });
  } catch (err) {
    log.warn('admin.audit_failed', { action, error: String(err?.message ?? err) });
  }
}

/* ============================ المستخدمون والأدوار ============================ */

/**
 * قائمة المستخدمين لإدارة الأدوار. الإيميلات مش بترجع هنا (الجدول العام
 * مفيهوش إيميل أصلًا — الإيميل في auth.users): name/handle/role/university
 * ولو الحساب طلب دور مدرب قبل كده (coach_requested من audit_log).
 */
adminRouter.get('/users', async (_req, res, next) => {
  try {
    const [{ data: users, error }, { data: requests, error: reqError }] = await Promise.all([
      supabaseAdmin
        .from('users')
        .select('id, handle, name, role, university, faculty, created_at')
        .order('created_at', { ascending: false })
        .limit(200),
      supabaseAdmin
        .from('audit_log')
        .select('user_id')
        .eq('action', 'coach.requested')
        .order('created_at', { ascending: false })
        .limit(1000),
    ]);
    if (error) throw error;
    if (reqError) throw reqError;

    // الإيميل متأكد ولا لأ؟ الحقيقة عند Supabase Auth مش عند جدول users،
    // فبنجيبها من admin API مرة واحدة. لو النداء فشل بنكمل من غير الفلاج
    // بدل ما نكسر صفحة الإدارة.
    const confirmed = new Map();
    try {
      const { data: authUsers } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      for (const u of authUsers?.users ?? []) {
        confirmed.set(u.id, Boolean(u.email_confirmed_at || u.confirmed_at));
      }
    } catch (err) {
      log.warn('admin.users_email_state_unavailable', { reason: String(err?.message ?? err) });
    }

    const requested = new Set((requests ?? []).map((r) => r.user_id));
    const items = (users ?? []).map((u) => ({
      ...u,
      coach_requested: requested.has(u.id),
      // null = مش عارفين (نداء Supabase فشل) — الواجهة مايعرضش زرار التأكيد ساعتها.
      email_confirmed: confirmed.has(u.id) ? confirmed.get(u.id) : null,
    }));
    res.json({
      items,
      pending_coach_requests: items.filter((u) => u.coach_requested && u.role === 'student').length,
      pending_email_verifications: items.filter((u) => u.email_confirmed === false).length,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * تغيير دور مستخدم — أدمن بس (حماية الراوتر)، وممنوع تغيير دور النفس
 * أو تنزيل آخر أدمن (roleChangeDecision). كل تغيير بيتسجل في audit_log
 * بالدورين القديم والجديد.
 */
adminRouter.patch('/users/:id/role', async (req, res, next) => {
  try {
    const id = checkId(req.params.id, 'معرّف المستخدم');
    const { role: nextRole } = parse(adminUserRoleSchema, req.body);

    const { data: target, error } = await supabaseAdmin
      .from('users')
      .select('id, handle, name, role')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    if (!target) throw notFound('المستخدم مش موجود');

    const { count: adminCount } = await supabaseAdmin
      .from('users')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'admin');

    const decision = roleChangeDecision({
      actorId: req.user.id,
      targetId: id,
      targetRole: target.role,
      nextRole,
      adminCount: adminCount ?? 0,
    });
    if (!decision.ok) {
      if (decision.status === 409) throw conflict(decision.message);
      throw badRequest(decision.message);
    }
    if (!decision.changed) {
      return res.json({ user: target, changed: false });
    }

    const { data, error: updateError } = await supabaseAdmin
      .from('users')
      .update({ role: nextRole })
      .eq('id', id)
      .select('id, handle, name, role')
      .maybeSingle();
    if (updateError) throw updateError;

    await audit(req, 'admin.role_changed', id, { from_role: target.role, to_role: nextRole });
    res.json({ user: data, changed: true });
  } catch (err) {
    next(err);
  }
});

/**
 * تأكيد إيميل مستخدم يدويًا — أدمن بس.
 *
 * ليه: مزوّد البريد بيرفض عناوين نطاقها مش موجود (bounce)، فالحساب يفضل
 * غير مؤكد. الأدمن بيأكد الإيميل من هنا بعد ما يتأكد إنه صح، والحساب بيشتغل
 * عادي. كل تأكيد بيتسجل في audit_log باسم الأدمن.
 */
adminRouter.post('/users/:id/verify-email', async (req, res, next) => {
  try {
    const id = checkId(req.params.id, 'معرّف المستخدم');

    const { data: target, error } = await supabaseAdmin
      .from('users')
      .select('id, handle, name, role')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    if (!target) throw notFound('المستخدم مش موجود');

    const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.getUserById(id);
    if (authError) throw authError;
    if (!authUser?.user) throw notFound('حساب الدخول مش موجود');
    if (authUser.user.email_confirmed_at || authUser.user.confirmed_at) {
      return res.json({ user: target, changed: false, email_confirmed: true });
    }

    const { error: confirmError } = await supabaseAdmin.auth.admin.updateUserById(id, {
      email_confirm: true,
    });
    if (confirmError) throw confirmError;

    await audit(req, 'admin.email_verified', id, { handle: target.handle });
    res.json({ user: target, changed: true, email_confirmed: true });
  } catch (err) {
    next(err);
  }
});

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

// ---- تقرير نزاهة المسابقة (كشف الغش) --------------------------------------
// بيرجّع كل الطبقات في تقرير واحد: تشابه الكود، نفس الحل عند أكتر من حساب،
// إشارات سلوكية (زمن/تزامن/IP/معدل)، ودرجة خطورة لكل حالة مرتبة بالأعلى.
// التقرير **مش** بيرجّع كود حد: بيدي معرّفات التسليمين بس، والأدمن يفتحهم من
// صفحة التسليم نفسها. كده مفيش أي مسار بيوصّل كود طالب لحد تاني.
adminRouter.get('/integrity/contests/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id ?? '');
    if (!UUID_RE.test(id)) throw badRequest('معرّف المسابقة مش صالح');

    const { data: contest, error: contestError } = await supabaseAdmin
      .from('contests')
      .select('id, name, slug, start_time, end_time')
      .eq('id', id)
      .maybeSingle();
    if (contestError) throw contestError;
    if (!contest) throw notFound('المسابقة مش موجودة');

    const submissions = await selectAllRows(() =>
      supabaseAdmin
        .from('submissions')
        .select('id, user_id, problem_id, language, code, verdict, created_at, judged_at, client_ip')
        .eq('contest_id', id)
        .order('created_at', { ascending: true }),
    );

    const report = buildIntegrityReport({ contest, submissions });
    log.info(
      { contest_id: id, pairs: report.pairs.length, counts: report.counts },
      'integrity report built',
    );
    res.json(report);
  } catch (err) {
    next(err);
  }
});


// ---- بالونات المسابقة ------------------------------------------------------
// أول قبول لكل فريق/مسألة = بالون مستحق. البالونات مش متخزنة في جدول: بتتحسب
// من التسليمات نفسها، عشان ما يبقاش فيه مصدر تاني للحقيقة يتعارض مع الترتيب.
adminRouter.get('/contests/:id/balloons', async (req, res, next) => {
  try {
    const id = String(req.params.id ?? '');
    if (!UUID_RE.test(id)) throw badRequest('معرّف المسابقة مش صالح');

    const { data: rows, error } = await supabaseAdmin
      .from('contest_problems')
      .select('problem_id, position')
      .eq('contest_id', id)
      .order('position', { ascending: true });
    if (error) throw error;

    const submissions = await selectAllRows(() =>
      supabaseAdmin
        .from('submissions')
        .select('id, user_id, problem_id, verdict, created_at')
        .eq('contest_id', id)
        .eq('verdict', 'accepted')
        .order('created_at', { ascending: true }),
    );

    const queue = balloonQueue(submissions, {
      problemOrder: (rows ?? []).map((r) => r.problem_id),
    });
    res.json({
      contest_id: id,
      pending: queue.filter((b) => b.status === 'pending'),
      delivered: queue.filter((b) => b.status === 'delivered'),
      total: queue.length,
    });
  } catch (err) {
    next(err);
  }
});
